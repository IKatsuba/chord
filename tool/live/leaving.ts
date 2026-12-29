// The twelve ways to leave with a team at work, §23 of docs/design/CHD-696.md.   (from the root)
//   deno run -A tool/live/leaving.ts DIR [WAY[*TIMES],WAY…]
// DIR has bin/ours. Each start is one of ./window.ts, behind the wall and only of a build that is named for it. With KEEP=FOLDER each run leaves in FOLDER/WAY, or WAY.N where a way is done more than once, its log, its records and how it ended.
// In the window are main, which says a word every 20 ms and is in front; a lead and two members, which do so too; and of each of the three a task, which does, and a monitor, which says nothing: seven agents, three groups of monitors.
// After each way no process, no group and no monitor of the run is there; the app ended as it should and in time; nothing is left in the temporary folder but, where chord ends by a signal while the editor is open, the folder with its draft, as docs/design/CHD-690.md has it. What Deno may put there for the agents, `deno…`, is not looked at. Each session that an agent began has one record and there is no other; each ends with its line, each line is JSON, the words in it
// are all those from the first on, and the receipt says of all three that they came up. What the records say, by the kinds of their lines, is the same after every way of one run, but for `same`. A way that fails has its home left. A way is done as often as was said before, and never again to make it pass; one fault among them is a fault. And no record has a line of an end that nobody brought about, see `unasked`: what is there for one start may be missing for the next.
import { among, run, sleep, warm, Window } from "./window.ts";
import { living } from "./monitors.ts";
import { begin, work } from "./atwork.ts";
import { type Signal, signal as sent, windowOf } from "./identity.ts";
import { linux, unblocked, waitsForOne } from "./system.ts";
const TERM = "0 0 CHILDKILLED SIGTERM", INT = "0 0 CHILDKILLED SIGINT", HUP = "0 0 CHILDKILLED SIGHUP", signal = (s: Signal) => (w: Window) => { const at = Date.now(), no = sent(w.self(), s); return no ? Promise.reject(new Error(`${no}; its home is ${w.home}`)) : Promise.resolve(at); };
const edits = async (w: Window) => { await w.send("\x07"); await w.until("the editor", async () => (await w.read("editors")) !== ""); await sleep(200); };
const closes = async (w: Window) => { w.tell("close"); await w.until("the closed terminal", () => !!w.closedAt); return w.closedAt; };
const windowIn = async (w: Window) => { const is = windowOf(await table(), w.self(), `${w.dir}/bin/ours`); if (typeof is === "string") throw new Error(`${w.app}: ${is}; its home is ${w.home}`); return is; };
/** Nobody reads the terminal any more, and chord is held by it. That of macOS takes 1 KB, which chord draws in three seconds; that of Linux up to 19 KB, so there it is made to draw all anew by another size, until its main is seen to wait for the terminal, five times in a row. */
async function mutes(w: Window) {
  w.tell("hold");
  if (!linux) { await sleep(3000); return; }
  const { pid } = await windowIn(w);
  for (let i = 0, held = 0; held < 5; i++) {
    if (i > 100) throw new Error(`chord was not held by a terminal that nobody reads; its home is ${w.home}`);
    if (!held) w.tell(`size 40 ${i % 2 ? 120 : 119}`);
    await sleep(100);
    held = waitsForOne(pid) ? held + 1 : 0;
  }
}
type Way = { does: (w: Window) => Promise<number>; ends: string; within: number; least?: number; line?: true; editor?: string; lent?: true; drafts?: true; watched?: "heedless" };
/** How it is left; what `wait` then says of the app; the most and the least that it may take, in ms. `line`: the way back is said. `lent`: while the editor still has the terminal, all but chord is gone. `drafts`: the folder with the draft stays. `watched`: the monitors heed no TERM, so chord lives two seconds on, until their KILL. */
export const ways: Record<string, Way> = {
  exit: { does: (w) => w.line("/exit"), ends: "0 0", within: 7000, line: true },
  ctrld: { does: (w) => w.send("\x04"), ends: "0 0", within: 7000, line: true },
  // From the second.
  ctrlc: { does: async (w) => { await w.send("\x03"); await sleep(200); return await w.send("\x03"); }, ends: "0 0", within: 7000, line: true },
  TERM: { does: signal("SIGTERM"), ends: TERM, within: 7000 },
  INT: { does: signal("SIGINT"), ends: INT, within: 7000 },
  HUP: { does: signal("SIGHUP"), ends: HUP, within: 7000 },
  // The terminal goes, and nothing else has it.
  lost: { does: closes, ends: HUP, within: 7000 },
  // The first decides, and chord lives when the second comes.
  twice: { does: async (w) => { const at = await signal("SIGTERM")(w); await sleep(100); if (w.over) throw new Error(`chord was gone before INT: ${w.over.how}; its home is ${w.home}`); await signal("SIGINT")(w); return at; }, ends: TERM, within: 7000, least: 1500, watched: "heedless" },
  // The editor has the terminal for four seconds: the agents go at once, chord after it.
  editor: { does: async (w) => { await edits(w); return await signal("SIGTERM")(w); }, ends: TERM, within: 7000, least: 2500, editor: "sleep 4", lent: true, drafts: true },
  // INT while chord still lives, which the editor makes sure of: the first decides here as well. `lent` shows that it lived on after INT.
  editortwice: { does: async (w) => { await edits(w); const at = await signal("SIGTERM")(w); await sleep(100); if (w.over) throw new Error(`chord was gone before INT: ${w.over.how}; its home is ${w.home}`); await signal("SIGINT")(w); return at; }, ends: TERM, within: 7000, least: 2500, editor: "sleep 4", lent: true, drafts: true },
  // As the terminal of bridge.exp closes, this editor, which does not read from it, goes on, and chord waits for it, as it does for one that does not heed HUP.
  lentlost: { does: async (w) => { await edits(w); return await closes(w); }, ends: HUP, within: 7000, least: 2500, editor: "sleep 4", lent: true, drafts: true },
  // Nobody reads the terminal any more. That chord was held by it is shown by the time it took: it is cut off at 15 s.
  stuck: { does: async (w) => { await mutes(w); return await signal("SIGTERM")(w); }, ends: TERM, within: 16_500, least: 14_000 },
};
/** What is wrong with the temporary folder as chord is over. Each entry by its path there: a file with its text, a folder without one. `drafts`: the draft stays, and nothing was written in it. */
export function temporary(is: Map<string, string | undefined>, drafts: boolean): string[] {
  const all = [...is.keys()].sort(), at = all[0] ?? "";
  if (!drafts) return all.length ? [`in the temporary folder ${all}`] : [];
  if (all.length !== 2 || !/^chord-prompt-[A-Za-z0-9]{6}$/.test(at) || is.get(at) !== undefined || all[1] !== `${at}/prompt.md`) return [`in the temporary folder ${all.join() || "nothing"}, and not the draft alone`];
  return is.get(all[1]) === "" ? [] : [`the draft that was left is ${JSON.stringify(is.get(all[1]))}`];
}
type Line = Record<string, unknown> & { type: string };
type Head = Line & { sessionId: string; agent: string; name?: string; team?: string; task?: string; parent?: string };
/** Whose a record is, by the first lines of all. */
export const whose = (h: Head | undefined, all: Head[]): string => !h ? "nobody" : `${h.parent ? `${whose(all.find((p) => p.sessionId === h.parent), all)} > ` : ""}${h.name ?? "main"}${h.team ? ` leads ${h.team}` : ""}${h.task ? " task" : ""} (${h.agent})`;
/** The lines of a record that tell of an end. In these runs each turn goes on until chord leaves, and nobody stops, clears or closes anything, so there are none but the word to the agent above that its task is cancelled; that the person did it with esc is none of it. */
export const unasked = (lines: Line[]): string[] => lines.flatMap((l) => {
  if (!["session", "opened", "state", "prompt", "served", "update"].includes(l.type)) return [l.type];
  const u = l.update as { sessionUpdate?: string; state?: { state?: string }; _meta?: Record<string, unknown> } | undefined, is = u?.state?.state, by = u?._meta?.["chord/stopped"];
  return u?.sessionUpdate !== "subagent_update" ? [] : [...(is === "running" || is === "cancelled" ? [] : [`an agent of its is ${is}`]), ...(by === undefined ? [] : [`an agent of its was stopped by ${by}`])];
});
/** What is wrong with the records of a run, and what they say. `began`: the sessions that the agents began. */
export function records(files: Map<string, string>, began: string[]): { wrong: string[]; told: string[] } {
  const wrong: string[] = [], all: Line[][] = [];
  for (const [f, text] of files) {
    if (!text.endsWith("\n")) wrong.push(`${f} is cut`);
    try { all.push(text.trimEnd().split("\n").map((l) => JSON.parse(l))); } catch { wrong.push(`${f}: a line is no JSON`); }
  }
  const heads = all.map((l) => l[0] as Head), told: string[] = [];
  if (heads.map((h) => h.sessionId).sort().join() !== [...began].sort().join()) wrong.push(`records of ${heads.map((h) => h.sessionId).sort()}, and not of ${[...began].sort()}`);
  for (const [i, lines] of all.entries()) {
    const who = whose(heads[i], heads), kinds = new Map<string, number>();
    for (const l of lines) { const { sessionUpdate: u, state } = (l.update ?? {}) as { sessionUpdate?: string; state?: { state?: string } }, k = l.type + (u ? `:${u}` : "") + (u === "subagent_update" ? `:${state?.state}` : ""); kinds.set(k, (kinds.get(k) ?? 0) + 1); }
    const words = lines.map((l) => { const u = l.update as { sessionUpdate?: string; content?: { text?: string } } | undefined; return u?.sessionUpdate === "agent_message_chunk" ? u.content?.text ?? "" : ""; }).join("").trim().split(" ");
    if (words.length < 10 || !words.every((s, n) => s === `w${n + 1}`)) wrong.push(`${who}: its words are not whole: ${words.length}, the last ${words.at(-1)}`);
    const ends = unasked(lines);
    if (ends.length) wrong.push(`${who}: an end that nobody brought about: ${ends.join(", ")}`);
    // They go on till the end, so how many there are is chance.
    kinds.set("update:agent_message_chunk", 1);
    told.push(`${who}: ${[...kinds].map(([k, n]) => `${k} ${n}`).join(", ")}`);
  }
  const main = all.find((l) => !(l[0] as Head).parent && !(l[0] as Head).name) ?? [], last = main.findLast((l) => l.type === "served" && (l.call as { tool?: string })?.tool === "run_team");
  const roles = (last?.call as { answer?: { receipt?: { roles?: { name: string; state: string }[] } } } | undefined)?.answer?.receipt?.roles ?? [];
  if (roles.map((r) => `${r.name} ${r.state}`).sort().join() !== "lead confirmed,reader confirmed,tester confirmed") wrong.push(`the receipt has ${roles.map((r) => `${r.name} ${r.state}`).join(", ") || "nobody"}`);
  return { wrong, told: told.sort() };
}
const RUNNING = /, update:subagent_update:running 1(?=,|$)/, CANCELLED = /, update:subagent_update:cancelled 1(?=,|$)/;
/** Whether two ways tell the same. The forced cut of `stuck` at 15 s may lose the last words of the records, as docs/design/CHD-696.md has it: there, and there alone, one of the two may lack the word that its task is cancelled in all three records that have a task, where the other has it in each of them and in no more. */
export const same = (way: string, first: string, got: string): boolean => {
  const whole = (told: string) => { const lines = told.split("\n"); return lines.filter((l) => CANCELLED.test(l)).length === 3 && lines.every((l) => CANCELLED.test(l) === RUNNING.test(l)); };
  const cut = (told: string) => told.split("\n").map((l) => l.replace(CANCELLED, "")).join("\n");
  return got === first || way === "stuck" && (whole(first) && got === cut(first) || whole(got) && first === cut(got));
};
export const table = () => run("/bin/ps", "-axwwo", "pid=,ppid=,command=");
async function leave(w: Window, app: string, way: string, nth: string) {
  const { does, ends, within, least = 0, line, lent, watched } = ways[way], bad: string[] = [], check = (ok: boolean, what: string) => { if (!ok) bad.push(what); }, is = work(2, "run 20", "run 20", true, undefined, watched);
  const { log: was } = await begin(w, is), began = was.filter((l) => l.session).map((l) => l.session!);
  await sleep(1200);
  const alive = await w.living(), agents = await w.agents(), groups = (await living(w.home)).own.length;
  if (agents.length !== 7 || !among([w.pid], alive).length || groups !== 3) throw new Error(`${app}: ${agents.length} agents among ${alive.length} processes and ${groups} groups of monitors before it is left; its home is ${w.home}`);
  // The signals go to the process that the terminal was given, the keeper, as the shell's do. It is noted here, before `watch`.
  const inner = await windowIn(w);
  // One that does not block them would die of the signal, and chord with it, before it could tidy up.
  const free = unblocked(inner.pid);
  check(!free.length, `threads of the window that do not block HUP, INT and TERM: ${free.join(" ")}`);
  const before = w.text.length;
  w.tell("watch");
  const from = await does(w);
  if (lent) {
    await sleep(1500);
    const now = await w.living(), still = await w.agents(), left = (await living(w.home)).all.length;
    check(!w.over && !!among([w.pid], now).length, "chord did not wait for the editor");
    check(!still.length && !left, `while the editor was open there lived still: ${still.map((p) => p.slice(0, 200)).join("; ")}, and ${left} of the monitors`);
  }
  await w.until("the end", () => !!w.over, 30_000).catch((e) => bad.push(`not over after 30 s: ${e.message.split("\n")[0]}`));
  const took = (w.over?.at ?? NaN) - from;
  // What lives on the moment that chord is over, before anything has time to end by itself.
  const [there, mons] = await Promise.all([w.living(), living(w.home)]);
  check(!there.length && !mons.all.length, `still there: ${there.map((p) => p.slice(0, 200)).join("; ")}, and ${mons.all.length} of the monitors`);
  check(!!w.over && (ends === "0 0" ? w.over.how === ends : w.over.how.startsWith(ends)), `it ended as '${w.over?.how}'`);
  check(took <= within && took >= least, `it took ${took.toFixed(0)} ms, not ${least} to ${within}`);
  check(w.has("Resume this session with:", before) === !!line, `the way back is ${line ? "not said" : "said"}`);
  const names = (d: string) => [...Deno.readDirSync(`${w.home}/${d}`)].map((e) => e.name), rest = new Map<string, string | undefined>();
  const look = async (d: string) => { for (const e of Deno.readDirSync(`${w.home}/tmp/${d}`)) { const f = d + e.name; if (!d && e.name.startsWith("deno")) continue; rest.set(f, e.isFile ? await w.read(`tmp/${f}`) : e.isDirectory ? undefined : "no file"); if (e.isDirectory) await look(`${f}/`); } };
  await look("");
  bad.push(...temporary(rest, !!ways[way].drafts));
  const log = await w.log(), files = new Map<string, string>();
  for (const f of names("state/chord/records")) files.set(f, await w.read(`state/chord/records/${f}`));
  check(log.filter((l) => l.session).length === began.length, "a session began as it was left");
  check(!w.closedAt || way === "lost" || way === "lentlost", "the terminal was closed");
  const { wrong, told } = records(files, began);
  bad.push(...wrong);
  const keep = Deno.env.get("KEEP");
  if (keep) {
    const to = `${keep}/${way}${nth}`;
    await Deno.mkdir(`${to}/records`, { recursive: true });
    for (const [f, text] of Object.entries({ before: alive.join("\n") + "\n", ended: `${w.over?.how}\nafter ${took.toFixed(0)} ms\n`, log: await w.read("log"), told: told.join("\n") + "\n", faults: bad.join("\n") })) await Deno.writeTextFile(`${to}/${f}`, text);
    for (const [f, text] of files) await Deno.writeTextFile(`${to}/records/${f}`, text);
  }
  try { await w.leave(bad.length > 0); } catch (e) { bad.push((e as Error).message); }
  console.log(`${way.padEnd(11)} ${took.toFixed(0).padStart(5)} ms  ${w.over?.how}  ${files.size} records${bad.length ? `\n  NOT SO: ${bad.join("\n  NOT SO: ")}\n  ${w.home}` : ""}`);
  return { bad: bad.length, told: told.join("\n") };
}
if (import.meta.main) {
  const [given, some = "", ...rest] = Deno.args, app = "ours", dir = await Deno.realPath(given), those = (some ? some.split(",") : Object.keys(ways)).map((s) => { const [, n, times = "1"] = s.match(/^([A-Za-z]+)(?:\*([1-9]))?$/) ?? []; if (!Object.hasOwn(ways, n ?? "")) throw new Error(`no way ${s}`); return { way: n!, times: +times }; });
  if (rest.length) throw new Error("DIR and the ways, nothing else");
  await warm(dir);
  let bad = 0, first: string | undefined;
  for (const { way, nth } of those.flatMap(({ way, times }) => Array.from({ length: times }, (_, i) => ({ way, nth: times > 1 ? `.${i + 1}` : "" })))) {
    try {
      const got = await Window.run(dir, app, { serves: true, files: work(2, "run 20", "run 20", true, undefined, ways[way].watched).files, editor: ways[way].editor }, (w) => leave(w, app, way, nth));
      bad += got.bad;
      if (first === undefined) console.log(`  ${(first = got.told).replaceAll("\n", "\n  ")}`);
      else if (!same(way, first, got.told)) { bad++; console.log(`  NOT SO: other records than after the first way\n  ${got.told.replaceAll("\n", "\n  ")}`); }
    } catch (e) {
      bad++;
      console.log(`${way}: ${(e as Error).message}`);
    }
    if (!Window.isClear()) { console.log("after such a fault nothing else is started"); Deno.exit(1); }
  }
  console.log(bad ? `${bad} faults` : "every way left nothing behind, and all records are whole");
  Deno.exit(bad ? 1 : 0);
}
