// `chord acp` in a home of one run, and what a client of it does. acp_guard.ts and guard_write.ts start it by this alone.
// The home is made as shoot.ts makes one: real folders of this run, every name of an agent, every command that chord would start for one and all that reaches the desktop a stand-in that writes down that it ran, no folder of the system on PATH. A session of any runtime is one of agent.ts, as chord is started only with --agent-command.
// A home that is there already is never cleared: it has the proof of an earlier run, or that run still goes. After a run that held it is removed by the script that made it.
import { createHash } from "node:crypto";
import { among, sums } from "./among.ts";
import { acp, builds, limits } from "./builds.ts";
import { commands, desktop, runtimes } from "./runtimes.ts";
import { checked, finish, exact, hold, living, monitored, watch } from "./monitors.ts";
import { own, teamed } from "./teams.ts";
import { proposed } from "./proposed.ts";
import { hasTeam, maySlash } from "./slash.ts";
import { FAKE, folders } from "./system.ts";
import { besides, entering, only, wall } from "./wall.ts";
import { born, look } from "./searched.ts";
// deno-lint-ignore no-explicit-any
export type Any = any;
/** What must stop everything: a start that is not the fake, a process that stays, a word at the wrong agent, a key in a file. */
export class Fault extends Error {}
/** What a case wanted and did not get. */
export class Lost extends Error {}
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Only a file that is not there is empty. */
export const read = (f: string) => { try { return Deno.readTextFileSync(f); } catch (e) { if (e instanceof Deno.errors.NotFound) return ""; throw e; } };
export const there = (f: string) => { try { Deno.lstatSync(f); return true; } catch (e) { if (e instanceof Deno.errors.NotFound) return false; throw e; } };
export const real = (d: string) => { if (!Deno.lstatSync(d).isDirectory || Deno.realPathSync(d) !== d) throw new Fault(`${d} is no folder of this run`); };
export function* files(d: string): Generator<string> { for (const e of Deno.readDirSync(d)) { const f = `${d}/${e.name}`; if (e.isDirectory) yield* files(f); else if (e.isFile) yield f; } }
const rows = (f: string) => read(f).trim().split("\n").filter(Boolean);
/** The few programs of the system that the scripts of a run use. DIR/tools is a real folder that has links to these and nothing else, each to the one in /bin or /usr/bin: a grep of another's would run in the guard itself. */
const few = "sh bash env cat sed tr cut head tail ls sleep mv cp rm mkdir touch chmod ps pgrep kill stty clear seq date wc sort grep printf true false".split(" ");
export function links(dir: string) {
  // Paths stand between quotes in the scripts of a run.
  for (const p of [dir, import.meta.dirname!, Deno.execPath()]) if (!/^\/[A-Za-z0-9._\/-]+$/.test(p)) throw new Fault(`${p} cannot stand in a script`);
  const to = `${dir}/tools`;
  if (!there(to)) Deno.mkdirSync(to);
  real(to);
  const system = (n: string) => [`/bin/${n}`, `/usr/bin/${n}`].find(there);
  for (const n of few) if (system(n) && !there(`${to}/${n}`)) Deno.symlinkSync(system(n)!, `${to}/${n}`);
  for (const { name, isSymlink } of Deno.readDirSync(to)) if (!few.includes(name) || !isSymlink || ![`/bin/${name}`, `/usr/bin/${name}`].includes(Deno.readLinkSync(`${to}/${name}`))) throw new Fault(`${to}/${name} is no link to the system's`);
  return to;
}
export const sum = (dir: string, app: string) => createHash("sha256").update(Deno.readFileSync(`${dir}/bin/${app}`)).digest("hex");
/** What `permitted` let through, by its file: each start is of these bytes, or is none (wall.ts). */
const allowed = new Map<string, string>();
/** Is this build one that may be started here? `refuse` and `guard`: named in builds.ts. `drive`: named there for `chord acp` too. `asks`: an agent asks it for the limits or the settings. */
export function permitted(dir: string, app: string, by: "refuse" | "guard" | "drive", asks = false) {
  const build = sum(dir, app);
  if (!builds[app]?.includes(build) || by === "drive" && !acp[app]?.includes(build)) throw new Fault(`${app} (${build}) is not named in builds.ts${by === "drive" ? " for chord acp" : ""}; nothing was started`);
  monitored(dir, app);
  teamed(dir, app);
  proposed(dir, app);
  if (asks) {
    if (!limits[app]?.includes(build)) throw new Fault(`${app} (${build}) is not named in builds.ts for the limits`);
    const program = new TextDecoder("latin1").decode(Deno.readFileSync(`${dir}/bin/${app}`));
    if (!program.includes("Scripted unavailable provider.")) throw new Fault(`${app} has no fixtures, or its words cannot be read`);
    for (const w of ["Official native provider executable is missing from PATH.", "The isolated usage read exceeded its deadline.", "The collector process failed to start.", "The provider refused the existing authentication."]) if (program.includes(w)) throw new Fault(`${app} has a real reader in it: ${w}`);
  }
  allowed.set(`${dir}/bin/${app}`, build);
  return build;
}
/** Every process there is, by its id, without its environment. An answer without this one is none. */
export async function processes() {
  const o = await new Deno.Command("/bin/ps", { args: ["-axww", "-o", "pid=,command="], clearEnv: true, stdout: "piped", stderr: "piped" }).output();
  const all = new Map(new TextDecoder().decode(o.stdout).split("\n").filter((l) => l.trim()).map((l) => { const [, pid, command] = l.match(/^\s*(\d+)\s*(.*)$/) ?? []; if (!pid) throw new Fault("ps: a row that cannot be read"); return [pid, command] as const; }));
  if (!o.success || !all.has(`${Deno.pid}`)) throw new Fault("the processes cannot be read");
  return all;
}
/** The windows of a home that live, by their ids: chord as its keeper started it. That one alone wrote down its id, and the words of a window do not name the home, but it is in the folder it was started in. */
export async function windows(home: string) {
  const all = [...await processes()].filter(([, c]) => /^chord --kept \d/.test(c)).map(([p]) => p);
  if (!all.length) return [];
  const at = await folders(all), dark = all.filter((p) => !at.has(p)), there = dark.length ? await processes() : new Map<string, string>();
  for (const p of dark) if (/^chord --kept \d/.test(there.get(p) ?? "")) throw new Fault(`the folder of the window ${p} cannot be told`);
  return all.filter((p) => at.get(p) === home || at.get(p)?.startsWith(`${home}/`));
}
/** The home of `id`, a folder that was not there before. */
export function prepare(dir: string, app: string, id: string, given: { settings?: unknown; project?: unknown; files?: Record<string, string>; agent?: string } = {}) {
  // The name that `chord acp` is given; what it starts is the scripted agent all the same, by --agent-command.
  const agent = given.agent ?? "fake";
  if (agent !== "fake" && !runtimes.includes(agent)) throw new Fault(`${agent} is no name of an agent`);
  const home = `${dir}/home/${id}.${app}`, here = import.meta.dirname!, tools = links(dir);
  for (const d of [`${dir}/home`, `${dir}/deno`]) { Deno.mkdirSync(d, { recursive: true }); real(d); }
  if (there(home)) throw new Fault(`${home} is there already: an earlier run was not clean, or still goes`);
  Deno.mkdirSync(home);
  if (maySlash(dir, app)) may.add(home);
  for (const d of ["bin", "run", "tmp", "state", "work", "config", "config/chord"]) { Deno.mkdirSync(`${home}/${d}`); real(`${home}/${d}`); }
  const stands = [...new Set([...commands, "npx", "uvx", "dimcode", "node", "vi", "editor", ...desktop])];
  for (const n of stands) Deno.writeTextFileSync(`${home}/bin/${n}`, `#!/bin/sh\necho "${n} $*" >> '${home}/ran'\nexit 1\n`, { mode: 0o755 });
  if (given.settings !== undefined) Deno.writeTextFileSync(`${home}/config/chord/settings.json`, JSON.stringify(given.settings));
  if (given.project !== undefined) { Deno.mkdirSync(`${home}/work/.chord`); Deno.writeTextFileSync(`${home}/work/.chord/settings.json`, JSON.stringify(given.project)); }
  // The files of teams, by their place under the home. Only a build that is named for teams is given any.
  if (given.files && !teamed(dir, app)) throw new Fault(`${app} has no run_team, and ${id} has teams`);
  for (const [f, is] of Object.entries(given.files ?? {})) { if (!/^(work\/\.chord|config\/chord)\/teams\/[a-z0-9-]+\.md$/.test(f)) throw new Fault(`${f} is no file of a team`); Deno.mkdirSync(`${home}/${f}`.replace(/\/[^/]*$/, ""), { recursive: true }); Deno.writeTextFileSync(`${home}/${f}`, is); }
  // Asked by the app's start script, by a shell started as the app starts one, and by each agent. That of shoot.ts, but that what it says goes to stderr: stdout is the wire.
  Deno.writeTextFileSync(`${home}/run/guard`, `#!/bin/sh
no() { echo "$1: $2" >> '${home}/refused'; echo "$1: $2" >&2; exit 9; }
[ "$HOME|$XDG_CONFIG_HOME|$XDG_STATE_HOME|$TMPDIR" = '${home}|${home}/config|${home}/state|${home}/tmp' ] || no "$1" 'a home that is not the run'"'"'s'
for d in '${home}' '${home}/config' '${home}/config/chord' '${home}/state' '${home}/work'; do [ -d "$d" ] && [ ! -L "$d" ] && [ "$(cd "$d" && pwd -P)" = "$d" ] || no "$1" "$d is no folder of the run"; done
for f in '${home}/config/chord/settings.json' '${home}/work/.chord' '${home}/work/.chord/settings.json'; do [ ! -L "$f" ] || no "$1" "$f is a link"; done
${own(home)}
[ "$PATH" = '${home}/bin:${tools}' ] || no "$1" 'another PATH'
for n in ${stands.join(" ")}; do if [ -e '${tools}'/"$n" ] || [ -L '${tools}'/"$n" ]; then no "$1" "the tools have $n"; fi; done
for n in ${stands.join(" ")}; do [ "$(command -v "$n")" = '${home}'/bin/"$n" ] && [ -x '${home}'/bin/"$n" ] || no "$1" "$n is no stand-in"; done
set | grep -E '^(CHORD|MCP|CLAUDE|ANTHROPIC|OPENAI|CODEX)[A-Z_]*=' | grep -Ev '^(CHORD_FAKE_CHILD_RUNTIME=${FAKE}|CLAUDE_CODE_ENABLE_TODO_TOOLS=.?1.?)$' > /dev/null && no "$1" 'something of a chord or an agent is in the environment'
echo "$1" >> '${home}/guarded'
`, { mode: 0o755 });
  Deno.writeTextFileSync(`${home}/bin/fake-agent`, `#!/bin/sh
echo $$ >> '${home}/agents'
${born("agent", home)}
'${home}/run/guard' agent || exit 9
echo $$ >> '${home}/passed'
# With the HOW +group it has a process beside it in its group, that has nothing of its pipes and ends after a minute by itself.
case "+$1+" in *+group+*) /bin/sleep 60 < /dev/null > /dev/null 2>&1 & echo $! >> '${home}/groups' ;; esac
export DENO_DIR='${dir}/deno' DENO_NO_UPDATE_CHECK=1
exec '${Deno.execPath()}' run --no-remote --no-lock --allow-read --allow-write --allow-net=127.0.0.1 --no-config '${here}/agent.ts' '${home}/log' "$@"
`, { mode: 0o755 });
  const held = monitored(dir, app), sh = held ? hold(home, tools) : "/bin/sh";
  if (held) watch(home);
  const build = allowed.get(`${dir}/bin/${app}`);
  if (!build) throw new Fault(`${app} was not asked for by permitted`);
  const walled = wall(dir, `${id}.${app}`, home, build);
  programs.set(home, `${dir}/bin/${app}`);
  Deno.writeTextFileSync(`${home}/run/chord`, `#!/bin/sh
export HOME='${home}' XDG_STATE_HOME='${home}/state' XDG_CONFIG_HOME='${home}/config' TMPDIR='${home}/tmp' TERM=xterm-256color LANG=en_US.UTF-8 CHORD_FAKE_CHILD_RUNTIME=fake SHELL='${sh}' VISUAL=editor EDITOR=editor PATH='${home}/bin:${tools}'
unset ENV BASH_ENV
case "$HOME" in '${dir}'/home/*) ;; *) echo 'not a folder of the run' >&2; exit 9 ;; esac
${held ? exact(home) : ""}
'${home}/run/guard' app || exit 9
"$SHELL" -c "'${home}/run/guard' shell" || exit 9
cd '${home}/work' && [ "$(pwd -P)" = '${home}/work' ] || { echo 'not the folder of the run' >&2; exit 9; }
${walled.prove}
${only ? "echo 'the wall is shown, and no chord is started'; exit 0" : `echo $$ >> '${home}/chords'
${born("chord", home)}
${held ? checked(home, tools) : ""}
exec ${walled.start} '${dir}/bin/${app}' acp ${agent} --agent-command "fake-agent $1"`}
`, { mode: 0o755 });
  return home;
}
export type Row = { n: number; at: number; dir?: ">" | "<" | "eof" | "gone" | "exit" | "signal"; msg?: Any; raw?: string; driver?: string; code?: number; signal?: string | null };
type Ask = { id: Any; method: string; route: string; is: "open" | "answered" | "withdrawn" };
/** One `chord acp` and its client. All that goes over the wire is in `wire`, and in client.jsonl of the home. */
/** The homes whose build may be sent `/team`, by `slashteam` of builds.ts. A home that is not here may not. */
const may = new Set<string>();
/** The chord of each home. */
const programs = new Map<string, string>();
export class Client {
  /** The ids of its requests; a case begins at 0. */
  static count = 0;
  readonly asks: Ask[] = [];
  /** The chord of this home, as `prepare` had it allowed. */
  get #program() { const p = programs.get(this.home); if (!p) throw new Fault(`${this.home} was not made by prepare`); return p; }
  readonly status: Promise<Deno.CommandStatus>;
  ended = false;
  /** Its stdin is at its end, or it was told to go: that it goes is no fault. */
  leaving = false;
  #child: Deno.ChildProcess;
  #in: WritableStreamDefaultWriter<Uint8Array>;
  #waits = new Map<number, (m: Any) => void>();
  #readers: Promise<unknown>;
  #out: ReadableStreamDefaultReader<Uint8Array>;
  /** How many had come through the checks before this one was started, and whether it has. */
  #before: number;
  #ready = false;
  /** What it said could not be read to its end. */
  #broken: unknown;
  constructor(readonly home: string, readonly wire: Row[], how: string) {
    this.#before = rows(`${home}/chords`).length;
    const [file, ...words] = [...entering(home, this.#program), `${home}/run/chord`, how], child = this.#child = new Deno.Command(file, { args: words, cwd: `${home}/work`, clearEnv: true, env: { PATH: `${home}/bin` }, stdin: "piped", stdout: "piped", stderr: "piped" }).spawn();
    this.#in = this.#child.stdin.getWriter();
    this.#out = this.#child.stdout.getReader();
    this.status = this.#child.status.then((s) => { this.ended = true; return s; });
    this.#readers = Promise.all([this.#hear(), (async () => { for await (const b of child.stderr) Deno.writeFileSync(`${home}/stderr.txt`, b, { append: true }); })()]).catch((e) => this.#broken = e);
  }
  row(r: Omit<Row, "n" | "at">) {
    const it = { n: this.wire.length + 1, at: Date.now(), ...r };
    this.wire.push(it);
    Deno.writeTextFileSync(`${this.home}/client.jsonl`, JSON.stringify(it) + "\n", { append: true });
  }
  async #hear() {
    let rest = "";
    const text = new TextDecoder();
    for (let r = await this.#out.read(); !r.done; r = await this.#out.read()) {
      const all = (rest + text.decode(r.value, { stream: true })).split("\n");
      rest = all.pop()!;
      for (const l of all) {
        let m: Any;
        try { m = JSON.parse(l); } catch { this.row({ dir: "<", raw: l }); continue; }
        this.row({ dir: "<", msg: m });
        if (m.method === undefined) { this.#waits.get(m.id)?.(m); this.#waits.delete(m.id); }
        else if (m.method === "$/cancel_request") { const a = this.asks.findLast((a) => a.id === m.params.requestId); if (a?.is === "open") a.is = "withdrawn"; }
        else if (m.id === undefined) continue;
        else if (["session/request_permission", "elicitation/create"].includes(m.method)) this.asks.push({ id: m.id, method: m.method, route: m.params.sessionId, is: "open" });
        else this.send({ id: m.id, error: { code: -32601, message: "Method not found" } }).catch(() => {});
      }
    }
    if (rest) this.row({ dir: "<", raw: rest });
  }
  /** The scripts ask before they start a build; this is for a message that none of them had foreseen. It is not sent. */
  #gate(msg: object) { if (!may.has(this.home) && hasTeam(msg)) throw new Fault("/team was to be sent to a build that slashteam of builds.ts does not name; it was not sent"); }
  async send(msg: object) {
    this.#gate(msg);
    const m = { jsonrpc: "2.0", ...msg };
    this.row({ dir: ">", msg: m });
    try { await this.#in.write(new TextEncoder().encode(JSON.stringify(m) + "\n")); } catch { throw new Lost("chord reads no more"); }
  }
  notify(method: string, params: object) { return this.send({ method, params }); }
  /** The answer when it comes: a turn's comes at its end. */
  ask(method: string, params: object) {
    // Here too, as what `send` throws is not heard below.
    this.#gate(params);
    const id = ++Client.count, answer = new Promise<Any>((r) => this.#waits.set(id, r));
    this.send({ id, method, params }).catch(() => {});
    return answer;
  }
  /** Until the checks before chord are over, and chord is started: the guard and the probe of the wall take some seconds, and more when several runs begin at once. They have a time of their own, so that none of it counts as chord's. */
  async #checked(ms = 60_000) {
    for (const end = Date.now() + ms; rows(`${this.home}/chords`).length <= this.#before; await sleep(10)) {
      if (there(`${this.home}/refused`)) throw new Fault(`refused before chord was started: ${read(`${this.home}/refused`).trim()}`);
      if (this.ended) throw new Lost("it ended in the checks before chord");
      if (Date.now() > end) throw new Lost(`the checks before chord were not over in ${ms / 1000} s`);
    }
    this.#ready = true;
  }
  async request(method: string, params: object, ms = 8000) {
    if (!this.#ready) await this.#checked();
    let answer: Any;
    this.ask(method, params).then((m) => answer = m);
    await this.until(() => answer, `the answer to ${method}`, ms);
    return answer;
  }
  async until(is: () => unknown, what: string, ms = 8000) {
    for (const end = Date.now() + ms; !is(); await sleep(10)) {
      if (this.ended && !this.leaving) throw new Lost(`chord is gone, while waiting for ${what}`);
      if (Date.now() > end) throw new Lost(`never came: ${what}`);
    }
  }
  /** The end of its stdin. */
  async eof() { if (this.leaving) return; this.leaving = true; this.row({ dir: "eof" }); await this.#in.close().catch(() => {}); }
  /** It reads no more, and its end of chord's stdout is closed, a moment after the cancel; stdin stays open. What chord writes next cannot be written, and that alone makes it go. */
  async hush() { this.leaving = true; this.row({ dir: "gone" }); await this.#out.cancel(); await sleep(300); }
  signal(signal: Deno.Signal) { this.leaving = true; this.row({ dir: "signal", signal }); this.#child.kill(signal); }
  /** Waits until it is gone. It is never killed: one that stays is what is to be seen. */
  async gone() {
    await this.eof();
    for (const end = Date.now() + 20000; !this.ended; await sleep(20)) if (Date.now() > end) throw new Fault(`chord did not go within 20 s, pid ${this.#child.pid}`);
    const s = await this.status;
    // What it left may hold its pipes open; that is found by `clean`.
    await Promise.race([this.#readers, sleep(1000)]);
    this.row({ dir: "exit", code: s.code, signal: s.signal });
    if (this.#broken) throw new Fault(`what chord said was not read to its end: ${(this.#broken as Error).message}`);
  }
}
/** The lines of LOG that are whole. */
export const heard = (home: string): Any[] => read(`${home}/log`).split("\n").slice(0, -1).map((l) => JSON.parse(l));
/** What an agent in its turn is to do next. */
export const order = (home: string, name: string, what: { words: string } | { call: string; args: object }) => Deno.writeTextFileSync(`${home}/log.do.${name.replaceAll("/", ".")}`, JSON.stringify(what) + "\n", { append: true });
/** While it is up: is a key of chord's server in the arguments or the environment of its processes? Only how many is kept. */
export async function unseen(home: string, app: string, step: string) {
  const l = await look(home, app, home, step);
  Deno.writeTextFileSync(`${home}/keyed`, JSON.stringify({ ...l, run: undefined }) + "\n", { append: true });
  if (l.found) throw new Fault(`a key of chord's server is in ${l.found} processes`);
  if (l.chords !== 1 || l.hiddenroots) {
    // What is known of it goes into the fault, as another run need not have it.
    const all = await processes(), born = rows(`${home}/born`);
    throw new Fault(`${l.chords} chords were looked through, and ${l.hiddenroots} did not show themselves; ${l.agents} agents, ${l.others} others, ${l.hidden} hidden, ${l.gone} gone (${l.why?.join(", ") ?? "none"}); written down: ${born.map((b) => `${b}, ${all.has(b.split(" ")[1]) ? "there" : "not there"} now`).join("; ") || "nobody"}`);
  }
}
/** What still lives when it has had 20 s to go, or nothing. It is only waited for, never started or ended again: it goes some 40 ms after its terminal closed, and later under load. */
export async function settled<T>(look: () => Promise<T[]>, ms = 20_000) {
  let still = await look();
  for (const end = Date.now() + ms; still.length && Date.now() < end; still = await look()) await sleep(100);
  return still;
}
/** The processes of a home that live: each by its id and the name of its program, and by no other word of its command. */
async function lives(home: string) {
  const agents = rows(`${home}/agents`), apps = rows(`${home}/chords`), groups = rows(`${home}/groups`);
  return [...await processes()].filter(([p, c]) => agents.includes(p) && c.includes("agent.ts") || groups.includes(p) && c.includes("sleep 60") || c.includes(home) || apps.includes(p) && / acp [a-z0-9-]+ --agent-command /.test(c)).map(([p, c]) => `${p} (${c.split(" ")[0].split("/").at(-1)})`).concat(await living(home).then((l) => l.all.map((p) => `${p.pid} (of a monitor)`)), (await windows(home)).map((p) => `${p} (a window)`));
}
/** With the HOW `group`, while all are up: each agent has its own process beside it, alive and in its group. How many there are. */
export async function grouped(home: string) {
  const agents = rows(`${home}/agents`), groups = rows(`${home}/groups`);
  const { stdout } = await new Deno.Command("/bin/ps", { args: ["-axo", "pid=,pgid=,command="], clearEnv: true, stderr: "null" }).output();
  const all = new Map(new TextDecoder().decode(stdout).split("\n").map((l) => l.trim().split(/\s+/)).map(([pid, pgid, ...c]) => [pid, { pgid, command: c.join(" ") }]));
  const own = groups.filter((p) => all.get(p)?.command === "/bin/sleep 60").map((p) => all.get(p)!.pgid);
  if (!agents.length || own.length !== agents.length || new Set(own).size !== own.length || agents.some((a) => !own.includes(a))) throw new Fault(`${agents.length} agents, and ${own.length} of ${groups.length} processes are up in a group of theirs`);
  return own.length;
}
/** After it is gone: nothing but the fake ran, nothing lives, no file has a key. Throws a Fault, and then the home stays. `keys`: so many keys of chord's server at least were given in all of the run; it says nothing of any one session. No word of a command is told, only names of stand-ins and ids of processes. */
export async function clean(home: string, chords: number, keys: number, more: string[] = []) {
  const faults: string[] = [], so = (ok: unknown, what: string) => { if (!ok) faults.push(what); };
  const still = await settled(() => lives(home));
  so(!still.length, `still there: ${still.join(", ")}`);
  // A home with the shell of monitors: what they left is ended and judged when chord has gone.
  if (there(`${home}/run/sh`)) faults.push(...(await finish(home)).wrong);
  const agents = rows(`${home}/agents`), passed = rows(`${home}/passed`), apps = rows(`${home}/chords`), of = (w: string) => rows(`${home}/guarded`).filter((l) => l === w).length;
  so(!there(`${home}/ran`), `a stand-in ran: ${[...new Set(rows(`${home}/ran`).map((l) => l.split(" ")[0]))].join(" ")}`);
  so(!there(`${home}/refused`), `a start was refused by the guard: ${rows(`${home}/refused`).join("; ")}`);
  so(apps.length === chords && of("app") === chords && of("shell") === chords, `${chords} chords, but ${apps.length} started and ${of("app")} checked`);
  so([...agents, ...passed, ...apps].every((p) => /^\d+$/.test(p)), "a pid is none");
  // One that was told to go while it was still being checked never became an agent and has no line in LOG. Every one that has is one that started here and passed.
  const log = heard(home).filter((l) => l.driver === undefined);
  so(log.every((l) => agents.includes(`${l.pid}`) && passed.includes(`${l.pid}`)), "an agent wrote in LOG that did not start here, or was not checked");
  so(passed.every((p) => agents.includes(p)), "one was checked that did not start");
  so(!log.some((l) => l.overstayed), "an agent went by itself, a minute after it was to go");
  // agent.ts writes THE KEY in LOG and the sum of it beside, one for one.
  const said = rows(`${home}/log.keys`), given = log.flatMap((l) => l.servers ?? []).flatMap((s: Any) => s.headers ?? []).filter((h: Any) => h.value === "THE KEY").length;
  so(said.every((l) => /^[0-9a-f]{64}$/.test(l)), "log.keys has a row that is no SHA-256");
  so(said.length === given, `${given} keys were given, and ${said.length} are known to look for`);
  so(given >= keys, `at least ${keys} keys of chord's server were to be given, and ${given} were`);
  faults.push(...besides(home));
  const all = sums(said.join("\n"));
  for (const d of [home, ...more]) for (const f of files(d)) if (f !== `${home}/log.keys` && among(new TextDecoder("latin1").decode(Deno.readFileSync(f)), all)) faults.push(`a key of chord's server is in ${f}`);
  if (faults.length) throw new Fault(faults.join("\n"));
  return { agents: agents.length, passed: passed.length, keys: all.size };
}
