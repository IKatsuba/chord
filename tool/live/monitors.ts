// What holds the commands of monitors in a run, and what is left of them after it: shared by shoot.ts, acp_home.ts, refuse.ts and guard_monitor.ts.
// It is the build that counts and not what a shot says: one with the monitors' tools is named in `monitors` of builds.ts, and each start of it has the refusing shell of commands.ts as SHELL. One that has them and is not named is not started at all.
import { createHash } from "node:crypto";
import { monitors } from "./builds.ts";
import { commands, shell } from "./commands.ts";
/** Words of the tool's description. */
const WORDS = "Run a shell command in the background and hear from it";
export function monitored(dir: string, app: string) {
  const bytes = Deno.readFileSync(`${dir}/bin/${app}`), build = createHash("sha256").update(bytes).digest("hex"), has = new TextDecoder("latin1").decode(bytes).includes(WORDS);
  if (monitors[app]?.includes(build)) { if (!has) throw new Error(`${app} (${build}) is named for monitors, and the words of their tool are not in it: a build that has them would not be known by these words`); return true; }
  if (has) throw new Error(`${app} (${build}) has the monitors' tools and is not named for them in builds.ts; nothing was started`);
  return false;
}
/** The shell of a run. `LESS`, which guard_monitor.ts alone sets, takes a word out of the table. `edits`: the run has an editor of its own. */
export function hold(home: string, tools: string, edits = false) {
  const to = `${home}/run/sh`;
  Deno.writeTextFileSync(to, shell(home, tools, Deno.env.get("LESS"), edits), { mode: 0o755 });
  return to;
}
/** Before the shell of the run is used for anything. */
export const exact = (home: string) => `[ "$SHELL" = '${home}/run/sh' ] && [ -f "$SHELL" ] && [ -x "$SHELL" ] && [ ! -L "$SHELL" ] || { echo "app: SHELL is '$SHELL'" >> '${home}/refused'; exit 9; }`;
/** The last lines before the exec of the app, after every export. */
export const checked = (home: string, tools: string) => `unset ENV BASH_ENV
{ [ "$SHELL" = '${home}/run/sh' ] && [ -x "$SHELL" ] && [ ! -L "$SHELL" ] && [ "$PATH" = '${home}/bin:${tools}' ]; } || { echo "app: SHELL is '$SHELL', PATH is '$PATH'" >> '${home}/refused'; exit 9; }
export SHELL PATH
echo "$$ $SHELL" >> '${home}/shells' || exit 9`;
const rows = (f: string) => { try { return Deno.readTextFileSync(f).split("\n").filter(Boolean); } catch (e) { if (e instanceof Deno.errors.NotFound) return []; throw e; } };
type Is = { pid: number; group: number; dead: boolean; began: number; command: string };
async function all(): Promise<Is[]> {
  const o = await new Deno.Command("/bin/ps", { args: ["-axww", "-o", "pid=,pgid=,state=,lstart=,command="], clearEnv: true, env: { LC_ALL: "C", TZ: "UTC" }, stdout: "piped", stderr: "piped" }).output();
  const is = new TextDecoder().decode(o.stdout).split("\n").filter((l) => l.trim()).map((l) => { const m = l.match(/^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\S+\s+\S+\s+\d+\s+[\d:]+\s+\d{4})\s?(.*)$/); if (!m) throw new Error("ps: a row that cannot be read"); return { pid: +m[1], group: +m[2], dead: m[3].startsWith("Z"), began: Date.parse(m[4] + " UTC"), command: m[5].trim() }; });
  if (!o.success || !is.some((p) => p.pid === Deno.pid)) throw new Error("the processes cannot be read");
  return is;
}
type Mon = { pid: number; word: string; began: number };
const when = (s?: string) => /^\w{3} \w{3} [ \d]\d \d\d:\d\d:\d\d \d{4}$/.test(s ?? "") ? Date.parse(s + " UTC") : NaN;
/** What the shell wrote down: each monitor by its pid, which is its group, its word and its start. A row that cannot be read is a fault, and keeps nobody from waiting for the others. */
function written(home: string) {
  const good: Mon[] = [], bad: string[] = [];
  for (const l of rows(`${home}/monitors`)) { const [, pid, word, began] = l.match(/^(\d+) (\w+) (.*?)\s*$/) ?? []; if (pid && Object.hasOwn(commands, word) && !Number.isNaN(when(began))) good.push({ pid: +pid, word, began: when(began) }); else bad.push(l); }
  return { good, bad };
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), key = (home: string, m: Mon) => `${home} ${m.pid} ${m.began}`;
/** The groups that were seen in this run with their leader, by the pid and the start that it wrote down; and those whose number was seen with another leader, which are the run's no more. */
const seen = new Set<string>(), lost = new Set<string>(), watched = new Map<string, () => Promise<void>>();
/** What lives in the groups of a run's monitors. `own`: seen with the leader, now or earlier in this run. `other`: any other that has such a number. Neither is ever sent a signal. */
export async function living(home: string) {
  // Of two with one number the later counts.
  const last = [...new Map(written(home).good.map((m) => [m.pid, m])).values()], ps = last.length ? (await all()).filter((p) => !p.dead) : [], own: Is[][] = [], other: Is[][] = [];
  for (const m of last) {
    const group = ps.filter((p) => p.group === m.pid), leader = group.find((p) => p.pid === m.pid), is = key(home, m);
    if (!group.length) continue;
    if (leader) (leader.began === m.began ? seen : lost).add(is);
    (seen.has(is) && !lost.has(is) ? own : other).push(group);
  }
  return { own, other, all: [...own, ...other].flat() };
}
/** Looks at the groups all through a run, so that one whose leader ends before the run does was seen with it. `finish` ends the looking. A look that fails sees nothing. */
export function watch(home: string) {
  let on = true, wake = () => {};
  const looks = (async () => { while (on) { await living(home).catch(() => {}); if (on) await new Promise<void>((r) => { const t = setTimeout(r, 250); Deno.unrefTimer(t); wake = () => { clearTimeout(t); r(); }; }); } })();
  // The timer alone keeps nothing running, so the wait for it is ended here and not waited out.
  watched.set(home, async () => { on = false; watched.delete(home); wake(); await looks; });
}
export const counted = async (home: string) => `${(await living(home)).all.length} in their groups`;
/** After chord has gone, in a run that went well and in one that did not: what is left is counted and waited for, and last of all it is judged. NO SIGNAL IS SENT: between a look at a number and a signal to it the number may pass to another. Each command of the table ends by itself, after LONG seconds at most; what lives longer than the wait is named, and is for a person to look at. Gives what was left and what is wrong. */
export async function finish(home: string) {
  await watched.get(home)?.();
  const wrong = written(home).bad.map((l) => `monitors: a row that cannot be read: '${l}'`), others = new Map<number, string>(), left = `${await counted(home)}\n`;
  const now = async () => { const l = await living(home); for (const g of l.other) others.set(g[0].group, g.map((p) => `${p.pid} ${p.command}`).join("; ")); return l; };
  for (const end = Date.now() + 75_000; (await now()).own.length && Date.now() < end;) await sleep(200);
  for (const p of (await now()).own.flat()) wrong.push(`still there: ${p.pid} ${p.command}`);
  for (const [group, who] of others) wrong.push(`the group ${group} has the number of a monitor and was not seen with its leader; not touched: ${who}`);
  return { left, wrong: [...wrong, ...judge(home)] };
}
/** Every start with the shell of the run; every command one that was asked for, checked and written down; nothing refused, no cue missed. */
function judge(home: string) {
  const wrong: string[] = [], pids = (f: string) => rows(`${home}/${f}`).map((l) => l.split(" ")[0]).sort().join(" "), of = (l: string[], w: string) => l.filter((x) => x === w).length;
  for (const f of ["refused", "missed"]) for (const l of rows(`${home}/${f}`)) wrong.push(`${f}: ${l}`);
  if (pids("chords") !== pids("shells")) wrong.push("a chord started without the shell of the run");
  const started = written(home).good.map((m) => m.word), checked = rows(`${home}/guarded`).filter((l) => l === "monitor").length;
  if (checked !== started.length) wrong.push(`${started.length} commands ran and ${checked} were checked`);
  const log = rows(`${home}/log`).map((l) => JSON.parse(l)), asked = log.filter((l) => l.runs).map((l) => l.runs), given = log.filter((l) => l.call === "monitor" && !l.failed && !l.none).map((l) => l.args.run);
  for (const w of new Set([...started, ...asked, ...given])) if (of(started, w) > of(asked, w) || of(started, w) < of(given, w)) wrong.push(`${w}: asked for ${of(asked, w)} times, started ${of(given, w)} times by what chord says, and ${of(started, w)} ran`);
  return wrong;
}
/** What agent.ts is let send for a call of `monitor`, or nothing: a word of the table and never a text, but a blank one, which chord is to refuse. */
export function allowed(tool: string, args: Record<string, unknown>): Record<string, unknown> | undefined {
  if (tool.trim().toLowerCase() !== "monitor") return args;
  if (tool !== "monitor") return;
  if (!Object.hasOwn(args, "run")) return args.command === undefined || typeof args.command === "string" && !args.command.trim() ? args : undefined;
  const { run, ...rest } = args;
  return "command" in rest || typeof run !== "string" || !Object.hasOwn(commands, run) ? undefined : { command: commands[run], ...rest };
}
