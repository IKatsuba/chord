// Is a key of chord's server in what a run left, or in the arguments or the environment of its processes? What shoot.ts (`look`), keys.found.ts (`judge`) and keys.control.ts, the control of both, share.
// OWNERSHIP COMES FIRST. A process is a run's own if it wrote down its pid and when it began before it became chord or an agent (`born`), and a plain ps, without environments, still says the same time and the command that it became; or if its parent is one so shown, and it began no earlier. The environment is asked of such a pid alone, and never of all processes.
// WHAT ps SAYS IS IN NO FILE, NO OUTPUT AND NO ERROR: only how many processes were looked through and in how many a key stands. The key itself is known to nobody here either, see among.ts.
import { linux } from "./system.ts";
import { among, ids as uuids, sums } from "./among.ts";
const env = { LC_ALL: "C", TZ: "UTC" };
/** A line of a start script, before its exec: which process this is and when it began. */
export const born = (what: "chord" | "agent", home: string) => `echo "${what} $$ $(LC_ALL=C TZ=UTC /bin/ps -o lstart= -p $$)" >> '${home}/born'`;
/** What was said, or nothing where there is no such process: status 1 and not a word. Anything else, any word on stderr too, is a fault, named without what was said. */
export function answer(cmd: string, o: { code: number; stdout: Uint8Array; stderr: Uint8Array }) {
  const text = new TextDecoder().decode(o.stdout), none = !text.trim();
  if (o.stderr.length) throw new Error(`${cmd} ended with ${o.code} and complained`);
  if (o.code === 1 && none) return "";
  if (o.code !== 0 || none) throw new Error(`${cmd} ended with ${o.code}`);
  return text;
}
async function ask(cmd: "/bin/ps" | "/usr/bin/pgrep", ...args: string[]) {
  return answer(cmd, await new Deno.Command(cmd, { args, clearEnv: true, env, stdout: "piped", stderr: "piped" }).output());
}
type Is = { pid: string; parent: string; began: string; command: string };
/** Without the environment. `user`: who the run's own are. */
async function plain(pid: string, user: number): Promise<Is | undefined> {
  const s = await ask("/bin/ps", "-ww", "-o", "ppid=,uid=,lstart=,command=", "-p", pid);
  if (!s) return;
  const m = s.match(/^\s*(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\d+\s+[\d:]+\s+\d{4})\s+([^]*)$/);
  if (!m) throw new Error("/bin/ps: a row that cannot be read");
  return +m[2] === user ? { pid, parent: m[1], began: m[3].replace(/\s+/g, " "), command: m[4] } : undefined;
}
const same = (a: Is, b?: Is) => !!b && a.began === b.began && a.parent === b.parent && a.command === b.command;
/** `read`: chords, agents and what they started, looked through with their environment. `hidden`: own, but the system does not show their environment, as for its own programs; of these only the arguments were looked through. `gone`: wrote themselves down, and are no more or are another's by now: nothing more was asked of these. `why`: for each of them what the system said instead, by its kind and its pid, and no word of a command. */
export type Looked = { run: string; step: string; keys: number; chords: number; agents: number; others: number; hidden: number; hiddenroots: number; gone: number; found: number; why?: string[] };
export async function look(home: string, app: string, run: string, step: string): Promise<Looked> {
  const keys = sums(await Deno.readTextFile(`${home}/log.keys`).catch((e) => { if (e instanceof Deno.errors.NotFound) return ""; throw e; }));
  const is: Looked = { run, step, keys: keys.size, chords: 0, agents: 0, others: 0, hidden: 0, hiddenroots: 0, gone: 0, found: 0 };
  const user = linux ? Deno.statSync(home).uid! : Deno.uid()!;
  const own: { is: Is; what: "chords" | "agents" | "others" }[] = [];
  for (const l of (await Deno.readTextFile(`${home}/born`)).trim().split("\n")) {
    const [, what, pid, began] = l.match(/^(chord|agent) (\d+) (\S.*?)\s*$/) ?? [];
    if (!pid) throw new Error("born: a row that cannot be read");
    const p = await plain(pid, user);
    if (p && p.began === began.replace(/\s+/g, " ") && p.command.includes(what === "chord" ? app : `${home}/log`)) { if (!own.some((o) => o.is.pid === pid)) own.push({ is: p, what: what === "chord" ? "chords" : "agents" }); }
    else {
      is.gone++;
      (is.why ??= []).push(`${what} ${pid}: ${!p ? "no such process of ours" : p.began !== began.replace(/\s+/g, " ") ? `one that began ${p.began}, not ${began}` : "another command"}`);
    }
  }
  // What they started, and what that started: `own` grows as it is walked.
  for (let i = 0; i < own.length; i++) {
    const parent = own[i].is, there = (await ask("/usr/bin/pgrep", "-P", parent.pid)).split("\n").filter(Boolean), children: Is[] = [];
    for (const pid of there) { const p = await plain(pid, user); if (p && p.parent === parent.pid && Date.parse(p.began + " UTC") >= Date.parse(parent.began + " UTC")) children.push(p); }
    // The parent is still the one that was shown to be the run's.
    if (same(parent, await plain(parent.pid, user))) for (const p of children) if (!own.some((o) => o.is.pid === p.pid)) own.push({ is: p, what: "others" });
  }
  for (const { is: p, what } of own) {
    // Again, right before it is asked, and after: between the two it was nobody else's.
    const other = async (when: string) => { const now = await plain(p.pid, user); if (same(p, now)) return false; is.gone++; (is.why ??= []).push(`${what.slice(0, -1)} ${p.pid}: ${now ? "another" : "no such process"} ${when} its environment was asked`); return true; };
    if (await other("before")) continue;
    const text = await ask("/bin/ps", "eww", "-o", "command=", "-p", p.pid);
    if (await other("after")) continue;
    if (among(text, keys)) is.found++;
    if (text.includes(` HOME=${home}`)) is[what]++;
    else { is.hidden++; if (what !== "others") is.hiddenroots++; }
  }
  return is;
}
/** `gone` is to find nobody of those that wrote themselves down. All others are to find chord, and `up`, which every run must have, an agent too. */
const after = (step: string) => step === "gone";
function* files(d: string): Generator<string> { for (const e of Deno.readDirSync(d)) { const f = `${d}/${e.name}`; if (e.isDirectory) yield* files(f); else if (e.isFile) yield f; } }
/** What is wrong with a run: none if it was searched and has no key. `steps`: those at which its processes were to be looked through. */
export async function judge(dir: string, app: string, name: string, size: string, steps: string[]) {
  const home = `${dir}/home/${name}.${app}.${size}`, wrong: string[] = [], seen = { keys: 0, files: 0, uuids: 0, processes: 0 }, short = (f: string) => f.replace(home, "HOME").replace(dir, "DIR");
  const read = async (f: string) => { try { return await Deno.readTextFile(f); } catch { wrong.push(`${short(f)} is missing or cannot be read`); return ""; } };
  const run = (await read(`${home}/run/id`)).trim(), said = await read(`${home}/log.keys`), keys = sums(said);
  seen.keys = keys.size;
  if (!keys.size) wrong.push("no key is known to look for");
  if (said.trim().split("\n").some((l) => !/^[0-9a-f]{64}$/.test(l))) wrong.push("log.keys has a row that is no SHA-256");
  // Written last of all, so that all beside it is of this run and whole.
  if (!run || (await read(`${dir}/${app}/${name}.${size}.run`)).trim() !== run) wrong.push("what was shot is not of this run, or the run did not come to its end");
  let live = 0;
  if (!steps.includes("up")) wrong.push("the shot looks through no process while it is up");
  for (const step of steps) {
    const at = `${name}-${step}.${size}.keyed`, text = await read(`${dir}/${app}/${at}`);
    if (wrong.at(-1)?.startsWith(short(`${dir}/${app}/${at}`))) continue;
    let l: Looked;
    try { l = JSON.parse(text); } catch { wrong.push(`${at} cannot be read`); continue; }
    if (![l.keys, l.chords, l.agents, l.others, l.hidden, l.hiddenroots, l.gone, l.found].every((n) => Number.isInteger(n) && n >= 0)) { wrong.push(`${at} cannot be read`); continue; }
    if (l.run !== run || l.step !== step) wrong.push(`${at} is of another run`);
    if (l.found) wrong.push(`${at}: FOUND in ${l.found} processes`);
    if (after(step)) { if (l.chords + l.agents + l.others + l.hidden) wrong.push(`${at}: something still lives`); continue; }
    if (l.chords !== 1 || step === "up" && !l.agents) wrong.push(`${at}: ${l.chords} chords and ${l.agents} agents were looked through`);
    if (l.hiddenroots) wrong.push(`${at}: the environment of ${l.hiddenroots} chords or agents was not shown`);
    if (!l.keys) wrong.push(`${at}: no key was known then`);
    live = Math.max(live, l.keys); seen.processes += l.chords + l.agents + l.others + l.hidden;
  }
  if (live < keys.size) wrong.push(`${keys.size - live} keys came after the processes were last looked through`);
  const shots = [...Deno.readDirSync(`${dir}/${app}`)].filter((e) => e.isFile && e.name.split(/[.-]/)[0] === name && e.name.split(".").some((p) => p === size || p.endsWith(`-of-${size}`))).map((e) => `${dir}/${app}/${e.name}`);
  for (const f of ["raw", "log", "records"].map((e) => `${dir}/${app}/${name}.${size}.${e}`)) if (!shots.includes(f)) wrong.push(`${short(f)} is missing`);
  let mine: string[] = [];
  try { mine = [...files(home)]; } catch { wrong.push("a folder of HOME cannot be read"); }
  for (const f of [...mine, ...shots]) {
    // As it is, without the terminal's codes, and with nothing between the letters, where a row was wrapped.
    const s = await read(f), bare = s.replace(/\x1b\[[0-9;:?]*[A-Za-z]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "");
    seen.files++;
    let is = false;
    for (const text of [s, bare, bare.replace(/[\s│]+/g, "")]) { if (f !== `${home}/log.keys`) seen.uuids += uuids(text).length; is ||= among(text, keys); }
    if (is) wrong.push(`FOUND in ${short(f)}`);
  }
  // A run has UUIDs of its own, of sessions and records: one that shows none was not read. A SHA-256 looks like two, so log.keys does not count.
  if (!seen.uuids) wrong.push("no UUID at all was read");
  return { wrong, seen };
}
