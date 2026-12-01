// Builds CHD-642 palette mocks over real tmux captures and renders PNG pairs.
import puppeteer from "npm:puppeteer-core@23";

type Cell = { ch: string; fg?: string; bg?: string; bold?: boolean; dim?: boolean; inv?: boolean };
type Grid = Cell[][];
const FOCUS = "rgb(177,185,249)";
const P256: Record<number, string> = { 244: "#808080" };

function parse(text: string, W: number, H: number): Grid {
  const g: Grid = Array.from({ length: H }, () => Array.from({ length: W }, () => ({ ch: " " })));
  const lines = text.replace(/\n$/, "").split("\n");
  let st: Omit<Cell, "ch"> = {};
  for (let y = 0; y < Math.min(H, lines.length); y++) {
    let x = 0;
    const s = lines[y];
    for (let i = 0; i < s.length; ) {
      if (s[i] === "\x1b" && s[i + 1] === "[") {
        const m = /^\x1b\[([0-9;:]*)m/.exec(s.slice(i));
        if (m) {
          const c = m[1] === "" ? [0] : m[1].split(/[;:]/).map(Number);
          for (let k = 0; k < c.length; k++) {
            const n = c[k];
            if (n === 0) st = {};
            else if (n === 1) st = { ...st, bold: true };
            else if (n === 2) st = { ...st, dim: true };
            else if (n === 22) st = { ...st, bold: false, dim: false };
            else if (n === 7) st = { ...st, inv: true };
            else if (n === 27) st = { ...st, inv: false };
            else if (n === 39) st = { ...st, fg: undefined };
            else if (n === 49) st = { ...st, bg: undefined };
            else if (n === 38 || n === 48) {
              let col: string;
              if (c[k + 1] === 5) { col = P256[c[k + 2]] ?? "#aaa"; k += 2; }
              else { col = `rgb(${c[k + 2]},${c[k + 3]},${c[k + 4]})`; k += 4; }
              st = n === 38 ? { ...st, fg: col } : { ...st, bg: col };
            } else if (n >= 30 && n <= 37) st = { ...st, fg: ["#000","#e06c75","#98c379","#e5c07b","#61afef","#c678dd","#56b6c2","#ddd"][n-30] };
            else if (n >= 90 && n <= 97) st = { ...st, fg: ["#777","#f08080","#a6e3a1","#f9e2af","#89b4fa","#f5c2e7","#94e2d5","#fff"][n-90] };
          }
          i += m[0].length;
          continue;
        }
      }
      const cp = s.codePointAt(i)!;
      const ch = String.fromCodePoint(cp);
      i += ch.length;
      if (x < W) g[y][x++] = { ch, ...st };
    }
  }
  return g;
}

function put(g: Grid, x: number, y: number, text: string, st: Omit<Cell, "ch"> = {}) {
  for (const ch of text) {
    if (y >= 0 && y < g.length && x >= 0 && x < g[0].length) g[y][x] = { ch, ...st };
    x++;
  }
}
const len = (s: string) => [...s].length;
const cut = (s: string, n: number) => (len(s) <= n ? s : [...s].slice(0, Math.max(0, n - 1)).join("") + "…");

type Row =
  | { kind: "group"; text: string }
  | { kind: "item"; title: string; key: string; lit?: boolean; marks?: number[] }
  | { kind: "blank" }
  | { kind: "note"; text: string }
  | { kind: "more"; text: string };

function palette(g: Grid, opts: { query: string; rows: Row[]; width?: number; top?: number }) {
  const H = g.length, W = g[0].length;
  const pw = opts.width ?? Math.min(76, W - 8);
  const left = Math.floor((W - pw) / 2);
  const top = opts.top ?? Math.max(1, Math.floor(H * 0.12));
  const maxList = H - top - 4 - 4; // frame, field, blank; prompt and status stay
  const list = opts.rows.slice(0, maxList);
  const ph = 2 + 2 + list.length;
  const inner = pw - 2;
  for (let y = top; y < top + ph; y++) for (let x = left; x < left + pw; x++) g[y][x] = { ch: " " };
  const f = { fg: FOCUS };
  put(g, left, top, "╭" + "─".repeat(inner) + "╮", f);
  put(g, left, top + ph - 1, "╰" + "─".repeat(inner) + "╯", f);
  for (let y = top + 1; y < top + ph - 1; y++) { put(g, left, y, "│", f); put(g, left + pw - 1, y, "│", f); }
  const x0 = left + 2, room = inner - 2;
  put(g, x0 + room - 3, top + 1, "esc", { dim: true });
  const fy = top + 1;
  put(g, x0, fy, "›", f);
  if (opts.query) {
    put(g, x0 + 2, fy, opts.query);
    put(g, x0 + 2 + len(opts.query), fy, " ", { inv: true });
  } else {
    put(g, x0 + 2, fy, "S", { inv: true });
    put(g, x0 + 3, fy, "earch commands", { dim: true });
  }
  list.forEach((r, i) => {
    const y = top + 3 + i;
    if (r.kind === "group") put(g, x0, y, r.text, { bold: true, dim: true });
    else if (r.kind === "note") put(g, x0 + 2, y, r.text, { dim: true });
    else if (r.kind === "more") put(g, x0, y, r.text + " " + "─".repeat(Math.max(0, room - len(r.text) - 1)), { dim: true });
    else if (r.kind === "item") {
      const keyW = len(r.key);
      const title = cut(r.title, room - 2 - keyW - 2);
      if (r.lit) put(g, x0 - 1, y, "▌", f);
      [...title].forEach((ch, j) => {
        const marked = r.marks?.includes(j);
        put(g, x0 + 1 + j, y, ch, r.lit ? { fg: FOCUS, bold: true } : marked ? { bold: true } : {});
      });
      put(g, x0 + room - keyW, y, r.key, r.lit ? { fg: FOCUS } : { dim: true });
    }
  });
  return { left, top, ph };
}

function statusHint(g: Grid, hint: string) {
  // The last status row: replace its left hint, keep the right facts.
  const y = g.length - 1;
  const row = g[y];
  let end = 2;
  while (end < row.length && !(row[end].ch === " " && row[end + 1]?.ch === " ")) end++;
  for (let x = 2; x < end; x++) row[x] = { ch: " " };
  put(g, 2, y, hint, { dim: true });
}

function draft(g: Grid, text: string) {
  for (let y = g.length - 1; y >= 0; y--) {
    const i = g[y].findIndex((c) => c.ch === "›");
    if (i >= 0 && g[y][0].ch === "│") { put(g, i + 2, y, text); return; }
  }
}

function esc(s: string) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
const BG = "#14151c", FG = "#d8d8de";
function mix(c: string | undefined, a = 0.55) {
  const col = c ?? FG;
  return `color-mix(in srgb, ${col} ${a * 100}%, ${BG})`;
}
function html(g: Grid): string {
  return g.map((row) => {
    let out = "";
    for (const c of row) {
      let fg = c.fg ?? FG, bg = c.bg ?? "transparent";
      if (c.dim) fg = mix(c.fg);
      if (c.inv) { const t = fg; fg = c.bg ?? BG; bg = t; }
      const cp = c.ch.codePointAt(0)!;
      const wide = (cp >= 0x2000 && cp <= 0x24ff) || (cp >= 0x25a0 && cp <= 0x2bff);
      const style = `color:${fg};background:${bg};${c.bold ? "font-weight:bold;" : ""}${wide ? "display:inline-block;width:1ch;overflow:hidden;vertical-align:top;" : ""}`;
      out += `<span style="${style}">${esc(c.ch)}</span>`;
    }
    return `<div class=r>${out}</div>`;
  }).join("");
}

function page(panels: { label: string; g: Grid }[]): string {
  return `<html><head><style>body{margin:0;background:#0b0b0f;font-family:Menlo,monospace;font-size:13px;color:#ccc;display:flex;gap:24px;padding:16px;width:max-content}
  .t{background:${BG};padding:8px;border-radius:6px}.r{white-space:pre;line-height:16px;height:16px}.l{font:600 13px -apple-system,sans-serif;margin:0 0 8px 2px;color:#aab}</style></head><body>
  ${panels.map((p) => `<div><div class=l>${esc(p.label)}</div><div class=t>${html(p.g)}</div></div>`).join("")}</body></html>`;
}

export { parse, palette, statusHint, draft, page, put };
export type { Grid, Row };

export async function shoot(pages: { file: string; html: string }[]) {
  const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
  const p = await browser.newPage();
  await p.setViewport({ width: 800, height: 400, deviceScaleFactor: 2 });
  for (const { file, html } of pages) {
    await p.setContent(html);
    await p.screenshot({ path: file, fullPage: true });
  }
  await browser.close();
}
