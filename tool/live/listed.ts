// All that is under the home of a run, taken three times by guard_write.ts: before a proposal is called, while the box waits, and after chord has gone. What came, went or changed and is not named is a fault.
import { createHash } from "node:crypto";
export type Is = { type: "file" | "folder" | "link" | "other"; mode: number; is: string };
export type List = Map<string, Is>;
/** Nothing is followed and nothing passed over; what cannot be read is an error. */
export function list(home: string): List {
  const all: List = new Map();
  const walk = (d: string, at: string) => {
    for (const e of [...Deno.readDirSync(d)].sort((a, b) => a.name < b.name ? -1 : 1)) {
      const f = `${d}/${e.name}`, path = at + e.name, s = Deno.lstatSync(f), mode = (s.mode ?? 0) & 0o7777;
      if (s.isSymlink) all.set(path, { type: "link", mode, is: Deno.readLinkSync(f) });
      else if (s.isDirectory) { all.set(path, { type: "folder", mode, is: "" }); walk(f, `${path}/`); }
      else if (s.isFile) all.set(path, { type: "file", mode, is: createHash("sha256").update(Deno.readFileSync(f)).digest("hex") });
      else all.set(path, { type: "other", mode, is: "" });
    }
  };
  if (Deno.realPathSync(home) !== home || !Deno.lstatSync(home).isDirectory) throw new Error(`${home} is no folder of the run`);
  walk(home, "");
  return all;
}
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/** What a run writes at any time, whole names and files alone. Another is added here by a commit, never by a wider word; none may cover a place of teams or of settings. */
export const always = ["agents", "born", "chords", "guarded", "passed", "shells", "walled", "log", "log\\.keys", "log\\.id\\.s\\d+", "log\\.do\\.[A-Za-z0-9.-]+", "raw", "modes", "modes\\.after", "client\\.jsonl", "stderr\\.txt", "unjudged", "run/probe\\.in", "run/ps", "run/exits", `state/chord/records/${UUID}\\.jsonl`].map((s) => new RegExp(`^${s}$`));
/** Folders that chord makes for its records. */
const kept = ["state/chord", "state/chord/records"];
const places = ["work/.chord", "config/chord"];
for (const r of always) for (const p of places) for (const f of [p, `${p}/settings.json`, `${p}/teams`, `${p}/teams/x.md`]) if (r.test(f)) throw new Error(`${r} covers ${f}`);
export const hash = (text: string) => createHash("sha256").update(text).digest("hex");
/** What differs and is not to. `expected`: the one file that a yes writes, with its text. Its folders may be new with it, and no other. */
export function differ(before: List, after: List, expected?: { path: string; text: string }): string[] {
  const wrong: string[] = [], over = expected ? expected.path.split("/").slice(0, -1).map((_, i, a) => a.slice(0, i + 1).join("/")) : [];
  if (expected && !/^(work\/\.chord|config\/chord)\/teams\/[a-z][a-z0-9-]*\.md$/.test(expected.path)) throw new Error(`${expected.path} is no file of a team`);
  for (const [path, was] of before) {
    const is = after.get(path);
    if (!is) wrong.push(`${path} is gone`);
    else if (is.type !== was.type) wrong.push(`${path} was a ${was.type} and is a ${is.type}`);
    else if (is.mode !== was.mode && path !== expected?.path) wrong.push(`${path} has another mode`);
    else if (is.is !== was.is && path !== expected?.path && !(was.type === "file" && always.some((r) => r.test(path)))) wrong.push(`${path} is another now`);
  }
  for (const [path, is] of after) {
    if (before.has(path) || path === expected?.path) continue;
    if (is.type === "file" && always.some((r) => r.test(path)) || is.type === "folder" && (kept.includes(path) || over.includes(path))) continue;
    wrong.push(`${path} is new, a ${is.type}`);
  }
  if (expected) {
    const is = after.get(expected.path);
    if (!is) wrong.push(`${expected.path} was not written`);
    else if (is.type !== "file" || is.is !== hash(expected.text)) wrong.push(`${expected.path} is not what was to be written`);
  }
  return wrong;
}
