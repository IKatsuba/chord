// Makes the recordings that the site shows, site/recordings/*.rec.json: each session of recordings/scenes.ts, played by chord at three sizes.   (from the root)
//   deno run -A --no-remote --no-lock tool/recordings.ts [--build=FILE] [--out=DIR] [NAME...]
// It builds `fake.main`, or takes FILE, and starts it only if tool/live/builds.ts has its SHA-256: else it says which line is missing and starts nothing.
// EVERY AGENT IS tool/live/agent.ts, by --agent-command; `start` is given no agent, so none can start. Each run has a home of its own behind the wall
// of tool/live/walled.ts, an empty environment, stand-ins for whatever could reach an agent or the desktop, and a tmux server on a socket of its own.
// The agents go on only when a cue lets them, and a frame is taken once the screen has what it is waited for and stands still, so every run gives the
// same frames but for the clocks on them. A file that differs in those alone is left as it is. One that says anything of this machine is never written.
import { createHash } from "node:crypto";
import { builds } from "./live/builds.ts";
import { closed } from "./live/apart.ts";
import { commands, desktop } from "./live/runtimes.ts";
import { approved, folder, lanes, type Place, run } from "./live/walled.ts";
import { difference, fileOf, type Frame, isSame, lengthOf, plain, type Recording, rowsOf, secrets, SIZES, told } from "./recordings/frames.ts";
import { options, type Scene, scenes, settings } from "./recordings/scenes.ts";

const blood = new URL("..", import.meta.url).pathname, shipped = `${blood}site/recordings`;
const read = (f: string) => { try { return Deno.readTextFileSync(f); } catch (e) { if (e instanceof Deno.errors.NotFound) return ""; throw e; } };
/** Once it is cut off, every wait ends with a fault, and so every run clears away what it has started. */
const cut = new AbortController();
const sleep = (ms: number) => { cut.signal.throwIfAborted(); return new Promise<void>((done) => setTimeout(done, ms)); };

/** The first of the PATH that is there. */
function program(name: string): string {
  for (const d of (Deno.env.get("PATH") ?? "").split(":")) try { if (d.startsWith("/") && Deno.statSync(`${d}/${name}`).isFile) return `${d}/${name}`; } catch { /* not in this one */ }
  throw new Error(`there is no ${name} on PATH`);
}

/** Where in the run chord has its settings: in its home, or a screen would show another folder. */
const CONFIG = "home/.config", PROJECT = "home/src/app";

/** A chord in a terminal of its own, until `does` is over. */
class Pane {
  private constructor(private p: Place, private scene: Scene, private ours: string, private build: string, private tmux: string, private socket: string, private cols: number, private rows: number) {}
  static async open<T>(root: string, scene: Scene, ours: string, cols: number, rows: number, does: (pane: Pane, p: Place) => Promise<T>): Promise<T> {
    const build = approved(ours, "ours");
    return await run(root, async (p) => {
      const pane = new Pane(p, scene, ours, build, program("tmux"), `${root}/t${p.at.slice(-8)}`, cols, rows);
      pane.fill();
      try {
        await pane.command(...closed, "set", "-g", "status", "off", ";", "set", "-g", "remain-on-exit", "on", ";", "set", "-g", "remain-on-exit-format", "", ";", "new-session", "-d", "-s", "s", "-x", `${cols}`, "-y", `${rows}`, "-c", `${p.at}/${PROJECT}`, ...pane.start(scene.args));
        return await does(pane, p);
      } finally {
        // Chord hears that its terminal is gone, and ends its agents and itself; `run` waits for that.
        await pane.command("kill-server").catch(() => {});
      }
    });
  }
  /** The files of the run. */
  private fill() {
    const { at, env } = this.p;
    for (const d of [`${CONFIG}/chord`, PROJECT]) Deno.mkdirSync(`${at}/${d}`, { recursive: true });
    Deno.writeTextFileSync(`${at}/${CONFIG}/chord/settings.json`, JSON.stringify(settings));
    Deno.writeTextFileSync(`${at}/log.script`, JSON.stringify({ options, replies: this.scene.replies }));
    for (const [file, text] of Object.entries(this.scene.files ?? {})) {
      Deno.mkdirSync(`${at}/${PROJECT}/${file}`.replace(/\/[^/]*$/, ""), { recursive: true });
      Deno.writeTextFileSync(`${at}/${PROJECT}/${file}`, text);
    }
    // By a name on the PATH, so that no path of the machine is in what chord is told.
    Deno.writeTextFileSync(`${at}/bin/fake-agent`, `#!/bin/sh\nexec '${Deno.execPath()}' run --no-config --no-remote --no-lock --allow-read --allow-write --allow-net=127.0.0.1 '${blood}tool/live/agent.ts' '${at}/log' load+forks+scripted\n`, { mode: 0o755 });
    Object.assign(env, { XDG_CONFIG_HOME: `${at}/${CONFIG}`, LANG: "en_US.UTF-8", DENO_NO_UPDATE_CHECK: "1" });
    // Which agents the start page has goes by the programs there are: not even the stand-ins are, so it has the same on every machine.
    if (!this.scene.args.length) env.PATH = env.PATH.replace(`${at}/bin:`, "");
  }
  /** The words that start chord in the pane, behind the wall. Whatever could start an agent is looked for once more first: it is a stand-in or is not there. */
  start(args: string[]): string[] {
    const { at } = this.p;
    const before = `export TERM=xterm-256color COLORTERM=truecolor
for n in ${commands.join(" ")} ${desktop.join(" ")} vi editor; do case "$(command -v $n)" in ''|'${at}'/bin/$n) ;; *) echo "$n is no stand-in" >> '${at}/refused'; exit 9 ;; esac; done
cd '${at}/${PROJECT}' || exit 9
`;
    return ["/bin/sh", "-c", this.p.line(before, "", this.build), this.ours, ...args, ...(args.length ? ["--agent-command", "fake-agent"] : [])];
  }
  async command(...args: string[]): Promise<string> {
    const { success, stdout, stderr } = await new Deno.Command(this.tmux, { args: ["-S", this.socket, "-f", "/dev/null", ...args], cwd: this.p.at, clearEnv: true, env: this.p.env }).output();
    if (!success) throw new Error(`tmux ${args[0]}: ${new TextDecoder().decode(stderr).trim()}`);
    return new TextDecoder().decode(stdout);
  }
  async screen(): Promise<string[]> {
    const size = (await this.command("display", "-p", "-t", "s", "#{pane_width}x#{pane_height}")).trim();
    if (size !== `${this.cols}x${this.rows}`) throw new Error(`the terminal is ${size}, not ${this.cols}x${this.rows}`);
    return rowsOf(await this.command("capture-pane", "-p", "-e", "-t", "s"), this.cols, this.rows);
  }
  private async isOver() { return (await this.command("display", "-p", "-t", "s", "#{pane_dead}")).trim() === "1"; }
  /** Words that are of this machine, of whom it is of, or of this run. */
  own(): Record<string, string> {
    const dir = `${this.p.at}/state/chord/records`;
    let records: string[] = [];
    try { records = [...Deno.readDirSync(dir)].map((e) => e.name.split(".")[0]); } catch (e) { if (!(e instanceof Deno.errors.NotFound)) throw e; }
    return { "the home of this machine": Deno.env.get("HOME") ?? "", "who runs this": Deno.env.get("USER") ?? "", "the name of this machine": Deno.hostname().replace(/\.local$/, ""), "the folder of the run": this.p.at.replace(/\/[^/]*$/, ""), "the build": this.build, ...Object.fromEntries(records.map((id, i) => [`the id of session ${i + 1}`, id])) };
  }
  /** The end of a fault: these rows, or why they are not to be read by anybody. */
  shown(rows: string[]): string {
    const wrong = secrets({ version: 1, cols: this.cols, rows: rows.length, frames: [{ at: 0, rows, label: null }] }, this.own());
    return wrong.length ? `; what there was is not shown, as it has ${wrong.join(", ")}` : `:\n${rows.map(plain).join("\n").trimEnd()}`;
  }
  /** The next chord in this pane, once the last has left. */
  async again(args: string[], hours: number[]) {
    if (!await this.isOver()) throw new Error("chord has not left");
    const dir = `${this.p.at}/state/chord/records`;
    const kept = [...Deno.readDirSync(dir)].map(({ name }) => ({ file: `${dir}/${name}`, text: Deno.readTextFileSync(`${dir}/${name}`) })).filter(({ text }) => /"type":"prompt"/.test(text));
    const last = (text: string) => Math.max(...[...text.matchAll(/"type":"prompt".*?"at":(\d+)/g)].map(([, at]) => +at));
    if (kept.length !== hours.length) throw new Error(`${kept.length} sessions are on record, not ${hours.length}`);
    for (const [i, { file, text }] of kept.sort((a, b) => last(b.text) - last(a.text)).entries()) Deno.writeTextFileSync(file, text.replace(/"at":(\d{13})\b/g, (_, at) => `"at":${+at - hours[i] * 3_600_000}`));
    await this.command("respawn-pane", "-t", "s", "-c", `${this.p.at}/${PROJECT}`, ...this.start(args));
  }
  /** The screen once it is settled; with `leaves` once chord is gone too. */
  async still(what: string, is: (rows: string[], text: string) => boolean, { leaves = false, limit = 20_000, isReady = (): boolean => true } = {}): Promise<string[]> {
    return await settled(() => this.screen(), {
      isReady,
      is: async (now) => {
        const over = await this.isOver();
        if (over && !leaves) throw new Error(`chord is gone, and ${what} never came${this.shown(now)}`);
        // As one text, so that a sentence is found where a narrow screen breaks it too.
        return over === leaves && is(now, now.map((row) => plain(row).trim()).join(" "));
      },
      late: (now) => new Error(`${what} never came${this.shown(now)}`),
      limit,
    });
  }
}

/** A screen that is as it is to be and was the same three times on end. They count only from when `isReady`: one taken before is of what was, however still it stood. */
export async function settled(screen: () => Promise<string[]>, { isReady, is, late, limit, pause = 70 }: { isReady: () => boolean; is: (rows: string[]) => Promise<boolean>; late: (rows: string[]) => Error; limit: number; pause?: number }): Promise<string[]> {
  let last: string[] = [], same = 0;
  for (const end = Date.now() + limit;; await sleep(pause)) {
    const ready = isReady(), now = await screen();
    same = !ready ? 0 : same && isSame(last, now) ? same + 1 : 1;
    last = now;
    if (await is(now) && same >= 3) return now;
    if (Date.now() > end) throw late(now);
  }
}

/** Plays a scene at one size, and gives what is to be written. */
async function record(root: string, ours: string, name: string, cols: number, rows: number): Promise<Recording> {
  const scene = scenes[name];
  return await Pane.open(root, scene, ours, cols, rows, async (pane, p) => {
    // The wall is tried before each start, and the agent's program is read anew in each home.
    let shown = await pane.still(`${scene.first}`, (_, text) => scene.first.test(text), { limit: 60_000 });
    const frames: Frame[] = [{ at: 0, rows: shown, label: null }];
    let at = 0, from = Date.now();
    for (const { ms, types, key, cue, leaves, again, shows, logs, label } of scene.beats) {
      at += ms;
      // One that came late moves those after it, so that what a clock on the screen says goes with `at`.
      from = Math.max(from + ms, Date.now());
      while (Date.now() < from) await sleep(Math.min(from - Date.now(), 100));
      if (types !== undefined) await pane.command("send-keys", "-t", "s", "-l", "--", types);
      if (key !== undefined) await pane.command("send-keys", "-t", "s", key);
      if (cue !== undefined) Deno.writeTextFileSync(`${p.at}/log.cue.${cue}`, "");
      if (again) await pane.again(again.args, again.hours);
      const before = shown, acts = types ?? key ?? cue ?? again?.args.join(" ");
      shown = await pane.still(shows ? `${shows}` : `what follows ${acts}`, (rows, text) => shows ? shows.test(text) : logs !== undefined || acts === undefined || !isSame(before, rows), { leaves, limit: again ? 60_000 : undefined, isReady: () => (logs ?? []).every((l) => l.test(read(`${p.at}/log`))) });
      frames.push({ at, rows: shown, label: label ?? null });
    }
    const log = read(`${p.at}/log`).split("\n").filter(Boolean).map((l) => JSON.parse(l)), lost = log.filter((l) => l.unscripted !== undefined || l.failed || l.none);
    if (lost.length) throw new Error(`an agent was told what scenes.ts has no answer for, or a call failed${pane.shown(lost.map((l) => JSON.stringify(l)))}`);
    const made: Recording = { version: 1, cols, rows, frames };
    const wrong = secrets(made, pane.own());
    if (wrong.length) throw new Error(`it shows ${wrong.join(", ")}, and is not written`);
    return made;
  });
}

/** The build that is started: made now, or the one that is given. Not one that builds.ts does not name. */
async function built(given: string | undefined): Promise<string> {
  const file = given ?? `${blood}build/chord-fake`;
  if (!given) {
    const { success } = await new Deno.Command("blood", { args: ["build", "fake.main", "-o", "build/chord-fake"], cwd: blood, stdout: "inherit", stderr: "inherit" }).output();
    if (!success) throw new Error("fake.main was not built");
  }
  const sum = createHash("sha256").update(Deno.readFileSync(file)).digest("hex");
  if (!builds.ours.includes(sum)) throw new Error(`this build is not named in tool/live/builds.ts, and nothing was started. If it is to be, commit this line in BUILDS there:\n  "${sum}",`);
  return file;
}

/** Writes a file whole or not at all: first as a new one of its own beside it, which nobody else can have put there. */
export function put(to: string, text: string) {
  const own = Deno.makeTempFileSync({ dir: to.replace(/\/[^/]*$/, ""), prefix: ".recording-" });
  try {
    Deno.writeTextFileSync(own, text);
    Deno.chmodSync(own, 0o644);
    Deno.renameSync(own, to);
  } catch (e) { Deno.removeSync(own); throw e; }
}

async function main(args: string[]) {
  const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3), names = args.filter((a) => !a.startsWith("--")), wrong = [...args.filter((a) => a.startsWith("--") && !/^--(build|out)=./.test(a)), ...names.filter((n) => !Object.hasOwn(scenes, n))];
  if (wrong.length) throw new Error(`what is ${wrong.join(" ")}? The recordings are ${Object.keys(scenes).join(" ")}`);
  const file = await built(flag("build")), out = flag("out") ?? shipped, flows = read(`${blood}site/flows.blood`);
  Deno.mkdirSync(out, { recursive: true });
  for (const s of ["SIGINT", "SIGTERM", "SIGHUP"] as const) Deno.addSignalListener(s, () => cut.abort(new Error(`cut off by ${s}`)));
  await folder(async (root) => {
    Deno.mkdirSync(`${root}/bin`);
    const ours = `${root}/bin/ours`;
    Deno.copyFileSync(file, ours);
    let changed = 0;
    await lanes(3, Object.keys(scenes).filter((n) => !names.length || names.includes(n)).flatMap((name) => SIZES.map((size) => [name, ...size] as const)), async ([name, cols, rows]) => {
      const to = `${out}/${fileOf(name, cols, rows)}`, old = read(to);
      let made: Recording;
      try { made = await record(root, ours, name, cols, rows); } catch (e) { throw new Error(`${fileOf(name, cols, rows)}: ${(e as Error).message}`); }
      const how = old ? difference(JSON.parse(old), made) : "it was not there";
      if (how) { put(to, JSON.stringify(made)); changed++; }
      console.log(told(`${fileOf(name, cols, rows)}: ${how ? `written, ${how}` : "as it was"}`));
      if (cols === SIZES[0][0] && !new RegExp(`\\("${name}", .*, "${lengthOf(made)}"\\)`).test(flows)) console.log(`site/flows.blood has another length for ${name}: it plays ${lengthOf(made)}`);
    });
    console.log(changed ? `${changed} written` : "nothing has changed");
  });
}

if (import.meta.main) try { await main(Deno.args); Deno.exit(0); } catch (e) { console.error(told((e as Error).message)); Deno.exit(1); }
