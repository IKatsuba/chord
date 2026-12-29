// What a recording is made of, for tool/recordings.ts: its frames as tmux gives them, what two runs may differ in, and what no file may hold.
/** The sizes that the site plays: a desktop, a small window, a phone. */
export const SIZES = [[120, 36], [80, 20], [48, 32]] as const;
/** Any text as a terminal may be given it: its line ends stay, and every other control character is told by its number. */
// deno-lint-ignore no-control-regex
export const told = (text: string) => text.replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/g, (c) => `\\u{${c.charCodeAt(0).toString(16)}}`);
export type Frame = { at: number; rows: string[]; label: string | null };
export type Recording = { version: 1; cols: number; rows: number; frames: Frame[] };
export const fileOf = (name: string, cols: number, rows: number) => `${name}.${cols}x${rows}.rec.json`;

/** A row without its colours. */
// deno-lint-ignore no-control-regex
export const plain = (row: string) => row.replace(/\x1b\[[0-9;:]*m/g, "");

/** What each colour and attribute is under, in an escape of one part or, for a colour of three or of the palette, of several. */
const kind = (n: number) => n === 38 || n >= 30 && n <= 37 || n >= 90 && n <= 97 ? "fg" : n === 48 || n >= 40 && n <= 47 || n >= 100 && n <= 107 ? "bg" : n === 58 ? "line" : `${n}`;
const OFF: Record<number, string[]> = { 22: ["1", "2"], 23: ["3"], 24: ["4", "line"], 25: ["5"], 27: ["7"], 28: ["8"], 29: ["9"], 39: ["fg"], 49: ["bg"], 59: ["line"] };
/** What is on after one more escape, each kind with the words that turn it on. */
function turn(on: Map<string, string>, codes: string) {
  const parts = codes.split(";");
  for (let i = 0; i < parts.length; i++) {
    const n = +parts[i].split(":")[0], long = /^(38|48|58)$/.test(parts[i]) ? parts[i + 1] === "2" ? 5 : 3 : 1;
    if (n === 0) on.clear(); else if (OFF[n]) for (const k of OFF[n]) on.delete(k); else on.set(kind(n), parts.slice(i, i + long).join(";"));
    i += long - 1;
  }
}
/** The rows so that each can be drawn alone, as the site's player does: tmux lets a row go on with the colours of the one above, so what is still on is said again at its head, and nothing is left on at its end. */
export function alone(rows: string[]): string[] {
  const on = new Map<string, string>();
  return rows.map((row) => {
    const head = on.size ? `\x1b[${[...on.values()].join(";")}m` : "";
    for (const [, codes] of row.matchAll(/\x1b\[([0-9;:]*)m/g)) turn(on, codes);
    return row && head + row + (on.size ? "\x1b[0m" : "");
  });
}

/** The rows of `capture-pane -p -e`, each to be drawn alone: as many as the pane has, none wider than it. A tab, an escape that is no colour, or another count is a fault. */
export function rowsOf(pane: string, cols: number, rows: number): string[] {
  const all = pane.replace(/\n$/, "").split("\n");
  if (all.length !== rows) throw new Error(`the screen has ${all.length} rows, not ${rows}`);
  for (const row of all) {
    // deno-lint-ignore no-control-regex
    if (/[\x00-\x1f\x7f]/.test(plain(row))) throw new Error(`a row has more in it than text and colours: ${JSON.stringify(row)}`);
    // Every character that the recordings have is one cell wide.
    if ([...plain(row)].length > cols) throw new Error(`a row is wider than ${cols} cells: ${plain(row)}`);
  }
  return alone(all);
}

/** The rows as they look, each change of colours said in one way, between two characters that no row has. Each row is looked at alone, as the player draws it. A blank keeps whatever was drawn there last: only its ground can be seen, or a line through it. */
export function looks(rows: string[]): string[] {
  const on = new Map<string, string>();
  const style = () => [...on].sort().map(([k, v]) => `${k}=${v}`).join(" "), seen = () => ["bg", "4", "7", "9"].map((k) => on.get(k) ?? "").join();
  return rows.map((row) => {
    on.clear();
    let out = "", now = "", ground = ",,,", blanks = "";
    for (const [, codes, char] of row.matchAll(/\x1b\[([0-9;:]*)m|([^])/gu)) {
      if (char === undefined) turn(on, codes);
      else if (char === " " && seen() === ground) blanks += " ";
      else {
        const is = style();
        // A blank tells its ground alone, so that the next letter tells the rest.
        out += blanks + (is === now ? "" : `\x02${char === " " ? seen() : is}\x03`) + char;
        blanks = "";
        now = char === " " ? "a blank" : is;
        ground = seen();
      }
    }
    // Blanks at the end that nothing can be seen of are as good as none, also where a line under the last word ends with them.
    return ground === ",,," ? out.replace(/\x02,,,\x03 $/, "") : out + blanks;
  });
}

const TIME = String.raw`\d+(?:s|m|h)(?: \d+(?:s|m))?`, STYLE = "(?:\\x02[^\\x03]*\\x03)?", MARK = `${STYLE}›`;
// The three marks at the head of the line that says what goes on: which of them is lit goes by the time.
const MARKS = new RegExp(`^ ${MARK}${MARK}${MARK}( ${STYLE}(?:Working|Waiting)[^(]*\\()${TIME}(?=[ )])`);
// The mark of what runs, which is lit for half a second and then dim for as long (app/ui/draw.blood, BEAT_MS). What has not begun is dim too, and stays so: only a group that says that it runs, or a call with that in the row below, has a beat.
const BEAT = /^ \x02(?:2=2|fg=38;2;71;231;165)\x03⏺(?= \x02)/, GROUP_RUNS = /⏺ \x02\x03Running \d+ agents…/, CALL_RUNS = /^   \x022=2\x03⎿  Running…$/;
// How long an agent of the list, or the one that a team on a narrow screen is told by, has done what it does, and the blanks up to what is new of it.
const STATE = new RegExp(`((?:✻ (?:[\\w-]+: )?working|◦ idle|● (?:[\\w-]+: )?permission) )(${TIME})( *)`);
const FORKED = new RegExp(`( · forked from main )${TIME} ago$`), FORKED_AT = /(── forked from main · )\d\d:\d\d(?= ──)/;
/** The rows as they look, without what the time alone changes: the clocks, the lit mark, the beat of what runs, when a fork was made. Nothing else may differ between two runs. */
export function timeless(rows: string[]): string[] {
  const all = looks(rows);
  // The column is as wide as the longest of all, which a clock may make longer: what follows it is told by how far it stands from that one.
  const longest = Math.max(0, ...all.map((row) => { const m = row.match(STATE); return m ? m[1].length + m[2].length : 0; }));
  return all.map((row, y) => (GROUP_RUNS.test(row) || CALL_RUNS.test(all[y + 1] ?? "") ? row.replace(BEAT, " BEAT⏺") : row).replace(MARKS, " ›››$1TIME").replace(STATE, (_, state, time, blanks) => `${state}TIME${blanks && ` and ${state.length + time.length + blanks.length - longest} blanks`}`).replace(FORKED, "$1TIME ago").replace(FORKED_AT, "$1HH:MM"));
}
export const isSame = (a: string[], b: string[]) => timeless(a).join("\n") === timeless(b).join("\n");

/** In what a new recording differs from the one that is shipped, but for the time; nothing where that one can stay as it is. */
export function difference(was: Recording, is: Recording): string | undefined {
  const head = (r: Recording) => `${r.version} ${r.cols}x${r.rows}, ${r.frames.length} frames`;
  if (head(was) !== head(is)) return `${head(was)} before, now ${head(is)}`;
  for (const [i, frame] of is.frames.entries()) {
    const old = was.frames[i];
    if (old.at !== frame.at || old.label !== frame.label) return `frame ${i} was at ${old.at} (${old.label}) and is at ${frame.at} (${frame.label})`;
    const before = timeless(old.rows), y = timeless(frame.rows).findIndex((row, y) => row !== before[y]);
    if (y >= 0) return `frame ${i}, row ${y}: ${plain(old.rows[y]).trimEnd() || "blank"} -> ${plain(frame.rows[y]).trimEnd() || "blank"}${plain(old.rows[y]) === plain(frame.rows[y]) ? " (its colours)" : ""}`;
  }
}

/** How the site says a length, once every labelled frame has been held as long as its player holds it (site/recording.blood). */
export function lengthOf(r: Recording): string {
  let shift = 0;
  for (const [i, { at, label }] of r.frames.entries()) if (label !== null && i + 1 < r.frames.length) shift += Math.max(at + 1500 - r.frames[i + 1].at, 0);
  const s = Math.floor((r.frames.at(-1)!.at + shift) / 1000);
  return r.frames.length === 1 ? "STILL" : `${Math.floor(s / 60)}:${`${s % 60}`.padStart(2, "0")}`;
}

// Folders that a machine's own files are in, an address, a key, an id or a sum. `~/…` is what a recording has instead.
const PRIVATE: [string, RegExp][] = [
  ["a folder of a machine", /\/(?:Users|home|root|private|var|tmp|Volumes|opt|Library)\//],
  ["an address of a person", /[\w.+-]+@[\w-]+\.[a-z]{2,}/i],
  ["an address of a machine", /\b(?:localhost|\d{1,3}(?:\.\d{1,3}){3})\b/],
  ["a key", /\bBearer\b|\b(?:sk|gh[pousr]|xox[bp]|AKIA)[-_]?[A-Za-z0-9]{12,}/],
  ["an id or a sum", /\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{8,}\b|\b\d{10,}\b/i],
];
/** What one row has within its frame, the lines of a tree and the blanks around it. */
const inner = (row: string) => row.replace(/^[\s│├└─⎿╭╰]+|[\s│╮╯─]+$/g, "");
/** Each row, and each few that follow one another without a blank one, as if they were one that a narrow screen has broken. Where a word begins and ends there is known only by its row, so all runs of them are given. */
function* unbroken(rows: string[]): Generator<string> {
  const all = rows.map(inner);
  for (const from of all.keys()) for (let to = from, run = ""; to < all.length && to < from + 6 && all[to]; to++) yield run += all[to];
}
/** What a recording says that is not for anybody to read. `own` are words of this machine and this run. Both are looked for over the ends of rows too. */
export function secrets(r: Recording, own: Record<string, string> = {}): string[] {
  const wrong = new Set<string>();
  for (const { rows, label } of r.frames) {
    const text = [...rows.map(plain), label ?? ""], whole = text.map((row) => row.replace(/[\s│╭╮╰╯─]+/g, "")).join("").toLowerCase();
    for (const [what, is] of PRIVATE) if (text.some((row) => is.test(row)) || unbroken(text.slice(0, -1)).some((run) => is.test(run))) wrong.add(what);
    for (const [what, word] of Object.entries(own)) if (word && whole.includes(word.replace(/[\s│╭╮╰╯─]+/g, "").toLowerCase())) wrong.add(what);
  }
  return [...wrong];
}
