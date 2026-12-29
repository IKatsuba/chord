// May a build be started that takes a selection, and may a run hold one? Asked by `teamed` of teams.ts at every start of every script, by walled.ts, and by shoot.ts for what a scene has.
// A SELECTION PICKS THE RUNTIME BY AN AGENT'S WORD, where before a file had to name it. IT IS THE BUILD THAT COUNTS, as with teams: one that takes a selection is named in `selects` of builds.ts; one that takes it and is not named is not started at all, also where every call is to be refused.
import { createHash } from "node:crypto";
import { selects } from "./builds.ts";
/** Words that a build has only if it takes a selection. The first is of run_team's text, the second of its schema. */
const TEXT = "Omit selection to run saved composition", SCHEMA = "Overrides for the saved lead in this run only.";
/** Whether `file`, a build of `app`, takes a selection. Throws where the list and the program do not say the same. */
export function takes(file: string, app: string) {
  const bytes = Deno.readFileSync(file), build = createHash("sha256").update(bytes).digest("hex"), words = new TextDecoder("latin1").decode(bytes), text = words.includes(TEXT), schema = words.includes(SCHEMA);
  if (selects[app]?.includes(build)) { if (!text || !schema) throw new Error(`${app} (${build}) is named for a selection, and its words are not all in it: a build that takes one would not be known by them`); return true; }
  if (text || schema) throw new Error(`${app} (${build}) takes a selection and is not named in selects of builds.ts; nothing was started`);
  return false;
}
export const selecting = (dir: string, app: string) => takes(`${dir}/bin/${app}`, app);
/** Is there a run with a selection in it: a key of that name or `chosen`, or the words of agent.ts for a call, with the key as it is, with `:` or with `*`, in whatever call they stand and however often they are written as an address is? */
export const hasSelection = (x: unknown): boolean => {
  if (x && typeof x === "object") return Object.entries(x).some(([k, v]) => k === "selection" || k === "chosen" || hasSelection(v));
  if (typeof x !== "string") return false;
  for (let s = x;;) {
    if (/[?&]selection[:*]?(?:=|&|\s|$)/i.test(s)) return true;
    const next = s.replace(/(?:%[0-9a-f]{2})+/gi, (m) => { try { return decodeURIComponent(m); } catch { return m; } });
    if (next === s) return false;
    s = next;
  }
};
/** Throws unless this build is on the list, where any of these has a selection. */
export function gateSelection(dir: string, app: string, has: string[]) {
  if (has.length && !selecting(dir, app)) throw new Error(`${app} takes no selection, or is not named for one, and these have one: ${has.join(" ")}; nothing was started`);
}
