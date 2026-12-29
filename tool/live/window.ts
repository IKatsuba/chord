// One window of `fake.main` in a terminal of its own, driven from outside, for leaving.ts and crash.ts.
// Chord and all that it starts stand behind the wall of wall.ts, and the build must be named in all lists of builds.ts. That is asked here, at each start.
// NO REAL AGENT IS EVER STARTED. Every agent of a run is agent.ts, by --agent-command; DIR/bin/ours is `blood build fake.main`, never `chord.main`. On PATH are two folders of the run's own: stand-ins for every name of an agent and every command that would start one, for what
// reaches the desktop and for the editors, each of which writes down that it ran; and links to a few tools, each to the system's own, or nothing starts. That is looked at before the app starts, by the script that starts it, in a shell as the
// app starts one, and before each agent. A run in which a stand-in ran has failed. One that fails or is cut off by a signal has its app ended and what is left of it killed, by the kernel's own ids, before anything else
// starts, by `Window.run` and `clear`, and its home stays, with all that it drew in `drawn`. What only names the home, as somebody's `tail` of its log, is never killed; but nothing goes on while it is there. HOME, config, state and TMPDIR are new for each run, and nothing of the environment of the caller goes to it.
// A build with the tools of monitors runs only if builds.ts names it for them, and has the refusing shell of ./commands.ts as SHELL in every start: an agent's command is one of its
// table or is not run, and what monitors left is counted, ended by their groups and judged as chord has gone.
import { createHash } from "node:crypto";
import { standins } from "./apart.ts";
import { links } from "./acp_home.ts";
import { limits } from "./builds.ts";
import { commands, desktop } from "./runtimes.ts";
import { checked, exact, finish, hold, monitored, watch } from "./monitors.ts";
import { own as ownTeams } from "./teams.ts";
import { FAKE, quoted } from "./system.ts";
import { besides, entering, only, remove, wall } from "./wall.ts";
import { takes } from "./selected.ts";
import { approved } from "./walled.ts";
import { childOf, type Known, lives, path, signal, who } from "./identity.ts";
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const here = import.meta.dirname!, NEVER = desktop, AGENT = "run --no-config --no-remote --no-lock --allow-read --allow-write --allow-net=127.0.0.1 --allow-run=/bin/sh", STANDINS = [...NEVER, "vi", "editor", "dimcode", "node", ...commands];
/** Is this a build for a start behind the wall: named in all lists that part 2 needs, and one that takes a selection, whatever the start is for? Else an error. */
export function passed(file: string, app: string): string {
  const build = approved(file, "ours");
  if (!takes(file, app)) throw new Error(`${file} takes no selection and is not named in selects of builds.ts: nothing was started`);
  return build;
}
/** Does each of these, whatever becomes of the others, one after another: all that they found wrong, an exception of one too. */
export async function gather(steps: [string, () => string[] | Promise<string[]>][]): Promise<string[]> {
  const wrong: string[] = [];
  for (const [what, does] of steps) try { wrong.push(...await does()); } catch (e) { wrong.push(`${what}: ${(e as Error).message}`); }
  return wrong;
}
/** Does `body` and then `end`, whatever became of it. The faults of both are told, that of `body` first. */
export async function ending<T>(body: () => Promise<T>, end: () => Promise<void>): Promise<T> {
  const faults: string[] = [];
  let out: T | undefined;
  for (const does of [async () => { out = await body(); }, end]) try { await does(); } catch (e) { faults.push((e as Error).message); }
  if (faults.length) throw new Error(faults.join("\nand: "));
  return out as T;
}
const text_of = (f: string) => { try { return Deno.readTextFileSync(f); } catch (e) { if (e instanceof Deno.errors.NotFound) return ""; throw e; } };
/** What is wrong once chord has gone, by all that a run leaves: first `finish`, which waits for the groups of the monitors to end, then `survivors`, then the wall, and what a stand-in or a check wrote down. Each is asked though one before it failed. */
export const judged = (home: string, finish: () => Promise<string[]>, survivors: () => Promise<string[]>) => gather([
  ["the monitors", finish], ["the processes", async () => (await survivors()).map((p) => `still there: ${p.slice(0, 300)}`)],
  ["the wall", () => besides(home)], ["the wall", () => text_of(`${home}/walled`) !== "shown\n" ? ["the wall was not shown once"] : []],
  ["the stand-ins", () => text_of(`${home}/ran`) ? [`stand-ins ran: ${text_of(`${home}/ran`)}`] : []], ["the checks", () => text_of(`${home}/refused`) ? [`refused: ${text_of(`${home}/refused`)}`] : []],
]);
/** Which of these processes, by their pids, are among those that live, each a line that begins with its own. */
export const among = (pids: Iterable<number>, living: string[]) => { const of = new Set(pids); return living.filter((l) => of.has(+l.split(" ")[0])); };
/** What a program of the system says; one that fails or says nothing is an error, never an empty answer. */
export async function run(cmd: string, ...args: string[]) {
  const { code, stdout, stderr } = await new Deno.Command(cmd, { args, clearEnv: true, stdout: "piped", stderr: "piped" }).output(), said = new TextDecoder().decode(stdout);
  if (code || !said.trim()) throw new Error(`${cmd} ${args.join(" ")}: status ${code}, ${said.length} characters; ${new TextDecoder().decode(stderr).trim()}`);
  return said;
}
type Living = { pid: number; group: number; is: string };
/** All processes that live. Without this one among them the answer is no good. */
async function processes(): Promise<Living[]> {
  const all = (await run("/bin/ps", "-axwwo", "pid=,pgid=,stat=,lstart=,command=")).split("\n").filter(Boolean).map((l) => {
    const m = l.match(/^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\S+\s+\S+\s+\d+\s+[\d:]+\s+\d+)\s(.*)$/);
    if (!m || Number.isNaN(Date.parse(m[4]))) throw new Error(`ps: what is '${l}'?`);
    return { pid: +m[1], group: +m[2], is: m[5].trim(), stat: m[3] };
  });
  if (!all.some((p) => p.pid === Deno.pid)) throw new Error(`ps does not know this process among ${all.length}`);
  return all.filter((p) => !p.stat.startsWith("Z"));
}
export type Noted = { pid: number; at: number; started?: true; slow?: boolean; closed?: true; spoke?: true; words?: number; asked?: true; answered?: string; said?: number; term?: true; child?: number; session?: string; of?: string; prompt?: string; in?: string; exact?: number; flowing?: true; flowed?: true; called?: string; count?: number; middle?: number; most?: number; first?: number; size?: number; failed?: string; from?: number; till?: number; sent?: number[]; method?: string; came?: number; done?: number; drift?: number };
export type Ending = { at: number; how: string };
/** Output without its escapes and blanks. */
// deno-lint-ignore no-control-regex
export const plain = (s: string) => s.replace(/\x1b(?:\[[0-?]*[ -/]*[@-~]|[\]P_^X][^\x07\x1b]*(?:\x07|\x1b\\)|[ -/]*[0-~])|[\x00-\x20]/g, "");

export class Window {
  pid = 0;
  /** All that came, as text, and of each piece when, in ms, and how much there was with it. */
  text = "";
  pieces: [number, number][] = [];
  sentAt = 0;
  closedAt = 0;
  over?: Ending;
  private answered = 0;
  /** The bridge is over, and nothing more comes. */
  private isGone = false;
  /** What `finish` found of the monitors, once; undefined for a build without them. */
  private isHeld = false;
  private judged?: Promise<{ left: string; wrong: string[] }>;
  /** Those of which something may be there still. */
  private static open_ = new Set<Window>();
  private constructor(readonly dir: string, readonly home: string, readonly app: string, private bridge: Deno.ChildProcess, private to: WritableStreamDefaultWriter<Uint8Array>) { Window.open_.add(this); }

  /** Does something with a window. Whatever comes of it, nothing of the window is left when this is over: `does` has left it, or it is cleared away and the error goes on. */
  static async run<T>(dir: string, app: string, more: Parameters<typeof Window.open>[2], does: (w: Window) => Promise<T>): Promise<T> {
    const w = await Window.open(dir, app, more);
    return await ending(() => does(w), async () => { if (Window.open_.has(w)) await w.clear(); });
  }
  /** Something of a run was still there, came out of the wall, ran or was refused: `open` starts nothing any more. */
  private static isUnsafe = false;
  /** Whether nothing of any window is there, and none has had a fault after which nothing else may start. */
  static isClear() { return !Window.open_.size && !Window.isUnsafe; }
  /** Those that are surely the run's own, by the ids that the kernel never gives out twice: what the bridge gave the terminal, noted as the bridge named it, and all that came of one that is noted. */
  private readonly owned = new Map<bigint, Known>();
  private known?: Known;
  private bridgeIs?: Known;
  /** Under a shell, chord below it. */
  private inner?: Known;
  /** The process of chord that was started, of the port the keeper: what the terminal was given or, with `under`, the shell's child. */
  self(): Known {
    if (this.inner) return this.inner;
    if (!this.known) throw new Error(`${this.app}: ${this.pid} was not known as the child of the bridge; its home is ${this.home}`);
    return this.known;
  }
  /** Notes what has come of those that are noted. An id is nobody else's, ever, so this proof is as good later as at the start; one whose parent went before it was noted is not found, and so never signalled. */
  private note(all: Living[]) {
    const now = all.flatMap((p) => p.pid > 1 ? who(p.pid) ?? [] : []);
    for (let n = -1; n !== this.owned.size;) { n = this.owned.size; for (const { pid, id, parent } of now) if (this.owned.has(parent)) this.owned.set(id, { pid, id }); }
  }
  /** Clears away all windows that are open: for a script that is cut off. */
  static async clearAll() { for (const w of [...Window.open_]) await w.clear().catch((e) => console.error(e.message)); }

  /** `records` are files of the state folder by their names, `@WORK@` in them the folder of the session; `editor` is what the editor does, a script; `serves`: the agents take chord's own server. `files` are written under the home before the start, by their places there: teams, and what the agents do. `traps`, for crash.ts alone: the first question for the limits crashes this build of `fake.main`, by CHORD_FAKE_TRAP; it must be named for the limits, and only this run may have the variable. `under`: chord is not what leads the terminal, but a job of the shell there, in a group of its own, as a person has it; after it the shell writes AGAIN and chord's status, and ends with that; the terminal's own settings before and after are in run/stty.before and run/stty.after. */
  private static async open(dir: string, app: string, more: { args?: string[]; records?: Record<string, string>; editor?: string; rows?: number; cols?: number; serves?: boolean; files?: Record<string, string>; traps?: true; under?: true } = {}) {
    if (Window.isUnsafe) throw new Error("something went wrong that no other start may follow: nothing was started");
    // All that the clean-up needs of the system is there, or nothing starts.
    const me = who(Deno.pid);
    if (!me) throw new Error("the kernel does not tell who this script is: nothing was started");
    const build = passed(`${dir}/bin/${app}`, app);
    if (more.traps && !(limits.ours.includes(createHash("sha256").update(Deno.readFileSync(`${dir}/bin/ours`)).digest("hex")))) throw new Error("a trap is for a build of ours that is named for the limits in builds.ts: nothing was started");
    if (only) throw new Error("WALL_ONLY is for the launchers that can start no chord: nothing was started");
    // Before any shell of the run: a tool that is no link to the system's own would run in the guard itself.
    const few = links(dir), held = monitored(dir, app);
    await Deno.mkdir(`${dir}/home`, { recursive: true });
    const home = await Deno.makeTempDir({ dir: `${dir}/home`, prefix: "crew." }), kept = `${home}/state/chord/records`;
    for (const d of ["config/chord", "state/chord/records", "work", "tmp", "run"]) await Deno.mkdir(`${home}/${d}`, { recursive: true });
    await standins(home);
    for (const n of STANDINS) await Deno.writeTextFile(`${home}/bin/${n}`, `#!/bin/sh\necho "${n} $*" >> '${home}/ran'\nexit 1\n`, { mode: 0o755 });
    if (more.editor) await Deno.writeTextFile(`${home}/bin/editor`, `#!/bin/sh\necho $$ >> '${home}/editors'\n${more.editor}\n`, { mode: 0o755 });
    for (const [name, text] of Object.entries(more.records ?? {})) await Deno.writeTextFile(`${kept}/${name}.jsonl`, text.replaceAll("@WORK@", `${home}/work`));
    for (const [f, text] of Object.entries(more.files ?? {})) { if (!/^(work\/\.chord\/teams\/[a-z]+\.md|crew\.json)$/.test(f)) throw new Error(`${f} is no file of a run`); await Deno.mkdir(`${home}/${f}`.replace(/\/[^/]*$/, ""), { recursive: true }); await Deno.writeTextFile(`${home}/${f}`, text); }
    const walled = wall(dir, "crew", home, build);
    await Deno.writeTextFile(`${home}/run/guard`, `#!/bin/sh
no() { echo "$1: $2" >> '${home}/refused'; echo "$1: $2"; exit 9; }
[ "$PATH" = '${home}/bin:${few}' ] || no "$1" 'another PATH'
for n in ${NEVER.join(" ")}; do { [ -e '${few}'/$n ] || [ -L '${few}'/$n ]; } && no "$1" "$n is among the tools"; done
for n in ${STANDINS.join(" ")}; do [ "$(command -v $n)" = '${home}'/bin/$n ] || no "$1" "$n is no stand-in"; done
case "$HOME|$XDG_STATE_HOME|$XDG_CONFIG_HOME|$TMPDIR" in '${home}|${home}/state|${home}/config|${home}/tmp') ;; *) no "$1" 'not the folders of the run' ;; esac
set | grep -E '^(CHORD|MCP|CLAUDE|ANTHROPIC|OPENAI|CODEX)[A-Z_]*=' | grep -Ev '^(CHORD_FAKE_CHILD_RUNTIME=${FAKE}|CLAUDE_CODE_ENABLE_TODO_TOOLS=.?1.?${more.traps ? `|CHORD_FAKE_TRAP=${quoted("1")}` : ""})$' && no "$1" 'something of a chord or an agent is in the environment'
${ownTeams(home)}
echo "$1" >> '${home}/guarded'
`, { mode: 0o755 });
    await Deno.writeTextFile(`${home}/bin/fake-agent`, `#!/bin/sh\necho $$ >> '${home}/begun'\n'${home}/run/guard' agent || exit 9\nexport DENO_DIR='${dir}/deno' DENO_NO_UPDATE_CHECK=1\nexec '${Deno.execPath()}' ${AGENT} '${here}/window_agent.ts' '${home}'\n`, { mode: 0o755 });
    await Deno.writeTextFile(`${home}/run/app`, `#!/bin/sh\n${held ? `${exact(home)}\n` : ""}'${home}/run/guard' app && "$SHELL" -c "'${home}/run/guard' shell" || exit 9\ncd '${home}/work' || exit 9\necho $$ >> '${home}/chords'\n${held ? `${checked(home, few)}\n` : ""}${walled.prove}\n${more.under ? `/bin/stty -g > '${home}/run/stty.before'\nset -m\n` : "exec "}${walled.start} '${dir}/bin/${app}' "$@" --agent-command fake-agent\n${more.under ? `code=$?\n/bin/stty -g > '${home}/run/stty.after'\nprintf '\\r\\nAGAIN %s\\r\\n' "$code"\nexit "$code"\n` : ""}`, { mode: 0o755 });
    await Deno.writeTextFile(`${home}/made-by-window`, "");
    if (more.serves) await Deno.writeTextFile(`${home}/serves`, "");
    const env = { CREW: `${home}/made-by-window`, HOME: home, XDG_CONFIG_HOME: `${home}/config`, XDG_STATE_HOME: `${home}/state`, TMPDIR: `${home}/tmp`, TERM: "xterm-256color", COLORTERM: "truecolor", LANG: "en_US.UTF-8", SHELL: held ? hold(home, few, !!more.editor) : "/bin/sh", VISUAL: "editor", EDITOR: "editor", CHORD_FAKE_CHILD_RUNTIME: "fake", ...(more.traps ? { CHORD_FAKE_TRAP: "1" } : {}), PATH: `${home}/bin:${few}` };
    if (held) watch(home);
    const bridge = new Deno.Command("/usr/bin/expect", { args: ["-N", "-n", `${here}/bridge.exp`, `${more.rows ?? 40}`, `${more.cols ?? 120}`, ...entering(home, `${dir}/bin/${app}`), `${home}/run/app`, "claude", ...(more.args ?? [])], cwd: `${home}/work`, clearEnv: true, env, stdin: "piped", stdout: "piped", stderr: "inherit" }).spawn();
    const w = new Window(dir, home, app, bridge, bridge.stdin.getWriter());
    w.isHeld = held;
    w.hear().catch((e) => console.error(`${app}: ${e.message}`)).finally(() => w.isGone = true);
    try {
      // In the same turn as `hear` begins, so before the first line of the bridge is taken.
      w.bridgeIs = childOf(me, bridge.pid);
      if (!w.bridgeIs) throw new Error(`${app}: the bridge ${bridge.pid} is not known as the child of this script`);
      await w.until("the prompt", () => w.has("? for shortcuts"));
      if (more.under) {
        // By the kernel's id of who started it, and by its file: the one child of the shell.
        const its = (await processes()).flatMap((p) => p.pid > 1 ? who(p.pid) ?? [] : []).filter((p) => p.parent === w.known?.id);
        if (its.length !== 1 || path(its[0]) !== `${dir}/bin/${app}`) throw new Error(`${app}: the shell has ${its.length} children, and not chord alone; its home is ${home}`);
        // And a job of its own that has the terminal: its group is its own, not the shell's, and is the terminal's in front.
        const [group, front] = (await run("/bin/ps", "-o", "pgid=,tpgid=", "-p", `${its[0].pid}`)).trim().split(/\s+/).map(Number);
        if (group !== its[0].pid || group === w.pid || front !== group || !lives(its[0])) throw new Error(`${app}: chord ${its[0].pid} is no job in front of the shell ${w.pid}: its group is ${group}, in front is ${front}; its home is ${home}`);
        w.inner = { pid: its[0].pid, id: its[0].id };
      }
      if ((await w.read("guarded")).split("\n").slice(0, 2).join() !== "app,shell") throw new Error(`${w.app}: not guarded`);
    } catch (e) { return await ending(() => Promise.reject(e), () => w.clear()); }
    return w;
  }

  private async hear() {
    const dec = new TextDecoder(), bytes = (hex: string) => Uint8Array.from({ length: hex.length / 2 }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16));
    let rest = "";
    for await (const piece of this.bridge.stdout.pipeThrough(new TextDecoderStream())) {
      const all = (rest + piece).split("\n");
      rest = all.pop()!;
      for (const line of all) {
        const [kind, at, ...more] = line.split(" "), ms = +at / 1000;
        if (kind === "p") { this.pid = +at; this.known = this.bridgeIs && childOf(this.bridgeIs, this.pid); if (this.known) this.owned.set(this.known.id, this.known); }
        else if (kind === "s") this.sentAt = ms;
        else if (kind === "c") this.closedAt = ms;
        else if (kind === "x") this.over = { at: ms, how: more.join(" ") };
        else {
          this.text += dec.decode(bytes(more[0] ?? ""), { stream: true });
          this.pieces.push([ms, this.text.length]);
          // What a terminal answers when it is asked for its background, whether it knows the marks around a frame, and what it is: that last, as an app takes what is not answered by then for a no.
          for (const [i, [asks, is]] of [["\x1b]11;?", "\x1b]11;rgb:0000/0000/0000\x1b\\"], ["\x1b[?2026$p", "\x1b[?2026;2$y"], ["\x1b[c", "\x1b[?1;2c"]].entries()) if (!(this.answered & 1 << i) && this.text.includes(asks)) { this.answered |= 1 << i; this.tell(`send ${hex(is)}`); }
        }
      }
    }
  }
  tell(line: string) { return this.to.write(new TextEncoder().encode(line + "\n")).catch(() => {}); }
  /** Sends keys: when, in ms. */
  async send(keys: string) {
    this.sentAt = 0;
    this.tell(`send ${hex(keys)}`);
    for (const by = Date.now() + 10_000; !this.sentAt;) {
      if (this.isGone || this.over || this.closedAt || Date.now() > by) throw new Error(`${this.app}: keys were not sent: ${this.over ? "the app is over" : this.closedAt ? "the terminal is closed" : this.isGone ? "the bridge is gone" : "no answer in 10 s"}; its home is ${this.home}`);
      await sleep(0);
    }
    return this.sentAt;
  }
  /** The line typed, and Enter once it is drawn. */
  async line(text: string) { await this.send(text); await sleep(150); return await this.send("\r"); }
  read(file: string) { return Deno.readTextFile(`${this.home}/${file}`).catch(() => ""); }
  async log() { return (await this.read("log")).split("\n").filter(Boolean).map((l) => JSON.parse(l) as Noted); }
  has(text: string, from = 0) { return plain(this.text.slice(from)).includes(text.replaceAll(" ", "")); }
  async until(what: string, is: () => boolean | Promise<boolean>, ms = 20_000) {
    for (const by = Date.now() + ms; !await is();) {
      if (Date.now() > by || this.isGone || this.over && !what.startsWith("the end")) throw new Error(`${this.app}: ${what} never came${this.over ? `, the app is over: ${this.over.how}` : ""}; its home is ${this.home}\n${plain(this.text).slice(-600)}`);
      await sleep(5);
    }
  }
  /** Until a prompt of this text has come to an agent. */
  async asked(text: string) { await this.until(`the prompt '${text}'`, async () => (await this.log()).some((n) => n.prompt === text)); }
  /** Sends a prompt and waits till the agent has it. */
  async prompt(text: string) { await this.line(text); await this.asked(text); await sleep(150); }
  /** When the piece came that completes a text, in what came behind `from`. */
  async drawn(text: string, from: number, ms = 20_000) {
    let i = this.pieces.findIndex(([, n]) => n > from);
    for (const by = Date.now() + ms;;) {
      if (i < 0) i = this.pieces.findIndex(([, n]) => n > from);
      for (; i >= 0 && i < this.pieces.length; i++) if (plain(this.text.slice(from, this.pieces[i][1])).includes(text)) return this.pieces[i][0];
      if (Date.now() > by) throw new Error(`${this.app}: '${text}' was never drawn, but ${plain(this.text.slice(from)).slice(0, 800)}; its home is ${this.home}`);
      await sleep(1);
    }
  }
  /** Waits till nothing was drawn for so long. */
  async quiet(ms: number) { while (Date.now() - (this.pieces.at(-1)?.[0] ?? 0) < ms) await sleep(5); }
  /** How often sessions began. */
  async sessions() { return (await this.log()).filter((n) => n.session).length; }
  /** Opens an agent beside main and waits till it has a session. */
  async beside(line: string) { const n = await this.sessions(); await this.line(line); await this.until(line, async () => await this.sessions() > n); await sleep(400); }
  /** The processes of the run that live: the app, the agents, what they and the person's commands started. Named by the pid each wrote down and its group, by its home, or known as the run's own. */
  private async there(): Promise<(Living & { isOwn: boolean })[]> {
    const own = new Set([this.pid, ...(await this.log()).flatMap((n) => [n.pid, n.child ?? 0]), ...(await this.read("shells") + await this.read("editors")).split("\n").map(Number)].filter((n) => n > 0)), all = await processes();
    this.note(all);
    const known = new Set([...this.owned.values()].filter(lives).map((k) => k.pid));
    return all.filter((p) => (known.has(p.pid) || own.has(p.pid) || own.has(p.group) || p.is.includes(this.home)) && !p.is.includes("bridge.exp")).map((p) => ({ ...p, isOwn: known.has(p.pid) }));
  }
  /** Each with its whole command: a line is cut only where it is shown. */
  async living() { return (await this.there()).map((p) => `${p.pid} ${p.is}`); }
  /** Of its agents those that live, by the pids that they wrote down. */
  async agents() { return among((await this.log()).filter((n) => n.started).map((n) => n.pid), await this.living()); }
  /** Whether the bridge ends in time: it gives the app 25 s, and then kills it, its own child that it has not waited for. */
  private async ends() {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<boolean>((r) => timer = setTimeout(() => r(false), 30_000)), is = await Promise.race([this.bridge.status.then(() => true), late]);
    clearTimeout(timer);
    return is;
  }
  /** What was drawn, and in `pieces` when: of each piece the time and how long the text was with it. */
  private async keep() { await Deno.writeTextFile(`${this.home}/drawn`, this.text); await Deno.writeTextFile(`${this.home}/pieces`, JSON.stringify(this.pieces)); }
  /** Ends the app by closing its terminal, and kills what is left of the run a while after, also what hears no TERM: those that are noted as its own, each once, by its id. One that the kernel refuses is not tried again. What is not noted is waited for and told of. Its home stays. Fails if anything was wrong, and then nothing else may start. */
  async clear() {
    await this.to.close().catch(() => {});
    const early = await gather([["the bridge", async () => { if (await this.ends()) return []; const no = this.bridgeIs ? signal(this.bridgeIs, "SIGKILL") : "it is not known as ours, and was left alone"; return no ? [no] : (await this.bridge.status, []); }], ["what was drawn", async () => { await this.keep(); return []; }]]);
    // The groups of the monitors go first, by the numbers that their shell wrote down.
    const wrong = [...early, ...await judged(this.home, () => this.monitors(), async () => {
      let left = await this.there();
      const tried = new Set<bigint>(), refused: string[] = [];
      // Those that are not noted have time to end by themselves.
      for (const from = Date.now(); left.length && Date.now() - from < 13_000;) {
        if (Date.now() - from >= 500) for (const k of this.owned.values()) if (!tried.has(k.id) && lives(k)) { tried.add(k.id); const no = signal(k, "SIGKILL"); if (no) refused.push(no); }
        await sleep(100);
        left = await this.there();
      }
      if (!left.length) Window.open_.delete(this);
      else if (refused.length) console.error(`${this.app}: ${refused.join("; ")}`);
      return left.map((p) => `END IT BY HAND: ${p.pid} ${p.isOwn ? "" : "(not noted as the run's own, so left alone) "}${p.is}`);
    })];
    this.told(wrong);
  }
  /** Nothing may start after a fault like these. */
  private told(wrong: string[]) {
    if (!wrong.length) return;
    Window.isUnsafe = true;
    throw new Error(`${this.app}: ${wrong.join("\n")}\nits home is ${this.home}`);
  }
  /** What is wrong with the monitors of a run that is over, and nothing without them: what was left of them, though it is ended by now, too. */
  private async monitors() {
    if (!this.isHeld) return [];
    const { left, wrong } = await (this.judged ??= finish(this.home));
    return [...left.trim() === "0 in their groups" ? [] : [`left as chord had gone: ${left.trim()}`], ...wrong];
  }
  /** The app is asked to go, as a person does, unless it is over. After that nothing of the run is there: else its home stays and the run has failed. */
  async leave(keep = false) {
    if (!this.over) {
      this.tell("watch");
      for (let i = 0; i < 4 && !this.over; i++) { await this.send("\x03").catch(() => {}); await sleep(300); }
      for (const by = Date.now() + 20_000; !this.over && Date.now() < by;) await sleep(20);
    }
    await this.to.close().catch(() => {});
    if (!await this.ends()) throw new Error(`${this.app}: the bridge does not end; its home is ${this.home}`);
    this.told(await judged(this.home, () => this.monitors(), async () => {
      let left = await this.living();
      for (let i = 0; left.length && i < 20; i++) { await sleep(100); left = await this.living(); }
      return left;
    }));
    Window.open_.delete(this);
    if (keep) await this.keep(); else await remove(this.home);
  }
}
/** Puts the agent's program into the store of the runs, which no agent behind the wall can write. */
export async function warm(dir: string) {
  const { success, stderr } = await new Deno.Command(Deno.execPath(), { args: ["cache", "--no-config", "--no-remote", "--no-lock", `${here}/window_agent.ts`], clearEnv: true, env: { DENO_DIR: `${dir}/deno`, DENO_NO_UPDATE_CHECK: "1", HOME: dir }, stdout: "null", stderr: "piped" }).output();
  if (!success) throw new Error(`the agent's program: ${new TextDecoder().decode(stderr).trim()}`);
}
// Cut off, a script clears away first what it has started; a second signal changes nothing.
let isCut = false;
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"] as const) Deno.addSignalListener(s, () => { if (isCut) return; isCut = true; Window.clearAll().finally(() => Deno.exit(130)); });
const hex = (s: string) => Array.from(new TextEncoder().encode(s), (b) => b.toString(16).padStart(2, "0")).join("");
