import { draft, page, palette, parse, shoot, statusHint, type Grid, type Row } from "./mock.ts";

const src = Deno.args[0], out = Deno.args[1];
const sizes = [[120, 40], [80, 24]] as const;
const load = (name: string, W: number, H: number): Grid =>
  parse(Deno.readTextFileSync(`${src}/main-${name}-${W}x${H}.ans`), W, H);

const it = (title: string, key: string, extra: Partial<Row & { kind: "item" }> = {}): Row => ({ kind: "item", title, key, ...extra });
const suggested: Row[] = [
  { kind: "group", text: "Suggested" },
  it("Switch model", "/model", { lit: true }),
  it("New agent", "/new"),
  it("Resume a session", "/resume"),
  it("Settings", "/config"),
  it("Answer what waits on you", "ctrl+x a"),
];
const chordCommands: Row[] = [
  { kind: "group", text: "Commands" },
  it("Clear the session", "/clear"),
  it("Context window", "/context"),
  it("Cost", "/cost"),
  it("Effort", "/effort"),
  it("Fast mode", "/fast"),
  it("Fork the conversation", "/fork"),
  it("MCP servers", "/mcp"),
  it("Quit chord", "/exit"),
  it("Rename the session", "/rename"),
  it("Shortcuts", "?"),
  it("Status", "/status"),
  it("Teams", "/team"),
  it("Theme", "/theme"),
  it("Vim mode", "/vim"),
];
const agentCommands: Row[] = [
  { kind: "group", text: "fake's commands" },
  it("Repeat what follows the command", "/echo"),
  it("Say hello from the fake agent", "/greet"),
];
const keyRows: Row[] = [
  { kind: "group", text: "Keys" },
  it("Pick a code block", "ctrl+x b"),
  it("Search prompts", "ctrl+r"),
  it("Edit the prompt in $EDITOR", "ctrl+g"),
  it("Paste an image", "ctrl+v"),
  it("Toggle transcript details", "ctrl+o"),
  it("Cycle permission mode", "shift+tab"),
  it("Enter bash mode", "!"),
  it("Scroll to the top", "home"),
  it("Scroll to the bottom", "end"),
];
const all: Row[] = [...suggested, { kind: "blank" }, ...chordCommands, { kind: "blank" }, ...agentCommands, { kind: "blank" }, ...keyRows];
const total = all.filter((r) => r.kind === "item").length;

function window(H: number, rows: Row[], start = 0): Row[] {
  // As the palette shows them: rules for what is above and below.
  const top = 0;
  const room = H - Math.max(1, Math.floor(H * 0.12)) - 8 - top;
  if (rows.length <= room) return rows;
  const items = (rs: Row[]) => rs.filter((r) => r.kind === "item").length;
  const sticky = start > 0 ? rows.slice(0, start).filter((r) => r.kind === "group").at(-1) : undefined;
  const view = rows.slice(start, start + room - (start > 0 ? 2 : 1) - (sticky ? 1 : 0));
  const above = items(rows.slice(0, start)), below = items(rows.slice(start + view.length));
  return [
    ...(start > 0 ? [{ kind: "more", text: `── ↑ ${above} more` } as Row] : []),
    ...(sticky ? [sticky] : []),
    ...view,
    ...(below > 0 ? [{ kind: "more", text: `── ↓ ${below} more · pgdn` } as Row] : []),
  ];
}
const unlit = (rs: Row[]) => rs.map((r) => (r.kind === "item" ? { ...r, lit: false } : r));

const filtered: Row[] = [
  it("Switch model", "/model", { lit: true, marks: [7, 8, 9] }),
  it("Cycle permission mode", "shift+tab", { marks: [17, 18, 19] }),
  it("Fast mode", "/fast", { marks: [5, 6, 7] }),
  it("Vim mode", "/vim", { marks: [4, 5, 6] }),
];

const hint120 = "ctrl+p for commands · ? for shortcuts";
const hint80 = "ctrl+p for commands";
const shots: { file: string; html: string }[] = [];
for (const [W, H] of sizes) {
  const size = `${W}x${H}`;
  const hint = W >= 100 ? hint120 : hint80;
  const base = () => { const g = load("window", W, H); statusHint(g, hint); return g; };
  const today = (n = "window") => ({ label: `origin/main today · ${size}`, g: load(n, W, H) });
  const mock = (label: string, g: Grid) => ({ label: `CHD-642 mock · ${label} · ${size}`, g });

  // The status line's hint, nothing open.
  shots.push({ file: `${out}/status-hint-${size}.png`, html: page([today(), mock("status line hint", base())]) });

  // Empty query: Suggested, then the groups, folded under ↓ N more.
  let g = base(); palette(g, { query: "", rows: window(H, all) });
  shots.push({ file: `${out}/empty-${size}.png`, html: page([today(), mock("ctrl+p, empty query", g)]) });

  // Filtered: one ranked list, no groups.
  g = base(); palette(g, { query: "mod", rows: filtered });
  shots.push({ file: `${out}/filtered-${size}.png`, html: page([today(), mock('typed "mod"', g)]) });

  // No match.
  g = base(); palette(g, { query: "deploy", rows: [{ kind: "note", text: "No command matches" }] });
  shots.push({ file: `${out}/no-match-${size}.png`, html: page([today(), mock('typed "deploy", no match', g)]) });

  // Long list scrolled: the highlight in the middle, rules above and below.
  const scrolled = unlit(all);
  const at = W >= 100 ? 22 : 16;
  (scrolled[at] as Row & { kind: "item" }).lit = true;
  const start = W >= 100 ? 9 : 10;
  g = base(); palette(g, { query: "", rows: window(H, scrolled, start) });
  shots.push({ file: `${out}/scrolled-${size}.png`, html: page([today(), mock("pgdn, long list scrolled", g)]) });

  // Opened over a draft: the draft stays in the prompt, untouched.
  g = base(); draft(g, "fix the failing test in the parser"); palette(g, { query: "", rows: window(H, all) });
  shots.push({ file: `${out}/over-draft-${size}.png`, html: page([today(), mock("ctrl+p with a draft in the prompt", g)]) });

  // Alternative placement: docked above the prompt as /model's picker.
  g = base();
  const dockN = Math.max(3, Math.floor(H / 2) - 5);
  const dockRows: Row[] = [...all.slice(0, dockN), { kind: "more", text: `── ↓ ${all.slice(dockN).filter((r) => r.kind === "item").length} more · pgdn` }];
  palette(g, { query: "", rows: dockRows, width: W, top: H - 5 - (dockRows.length + 4) + 1 });
  shots.push({ file: `${out}/alt-docked-${size}.png`, html: page([today("model"), mock("alternative: docked above the prompt", g)]) });

  // Today's two neighbours, for reference: ? panel and / completion.
  shots.push({ file: `${out}/today-help-slash-${size}.png`, html: page([{ label: `origin/main · ? shortcuts panel · ${size}`, g: load("help", W, H) }, { label: `origin/main · / completion · ${size}`, g: load("slash", W, H) }]) });
}
console.log(total, "items");
await shoot(shots);
for (const s of shots) console.log(s.file);
