// What starts chord for acp_tests.ts and print_tests.ts, each start behind the wall of wall.ts. Their agents are scripted, speak ACP alone and call no tool of chord's.
// Only a build that all lists of ./builds.ts name is started. It is asked at every start.
import { createHash } from "node:crypto";
import { acp, builds, monitors, proposes, slashteam, teams, typed } from "./builds.ts";
import { commands, desktop } from "./runtimes.ts";
import { takes } from "./selected.ts";
import { folders, linux, owner, running } from "./system.ts";
import { only, remove, wall } from "./wall.ts";
/** The sum of the build that `file` is, if it may be started; else an error. */
export function approved(file: string, app: "ours") {
  const sum = createHash("sha256").update(Deno.readFileSync(file)).digest("hex");
  for (const [list, of] of Object.entries({ builds, monitors, teams, proposes, slashteam, acp, typed })) if (!of[app]?.includes(sum)) throw new Error(`${file} (${sum}) is not named for ${app} in ${list} of builds.ts: nothing was started`);
  // One that takes a selection has a list more to be on.
  takes(file, app);
  return sum;
}
export function named(file: string, app: "ours") { approved(file, app); return file; }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** All that went wrong in one fault, the first of it first. */
const all = (faults: unknown[]) => faults.length === 1 ? faults[0] : new Error(faults.map((e) => (e as Error).message).join("\nand: "), { cause: faults });
/** A folder for runs, which goes when `body` is over, but for one in which a home was kept. */
export async function folder<T>(body: (root: string) => Promise<T>): Promise<T> {
  const root = Deno.realPathSync(Deno.makeTempDirSync({ prefix: "chord-walled-" }));
  try { return await body(root); } finally { if (![...Deno.readDirSync(root)].some((e) => e.name.startsWith("p"))) Deno.removeSync(root, { recursive: true }); }
}
/** Each of `items` by `does`, `n` at once. After a fault none begins, and those that run come to their end before it is thrown. */
export async function lanes<T>(n: number, items: T[], does: (item: T) => Promise<void>) {
  const faults: unknown[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (!faults.length && next < items.length) try { await does(items[next++]); } catch (e) { faults.push(e); } }));
  if (faults.length) throw all(faults);
}
/** One home in `root`. However `body` ends, before the home goes all that was started there is over, and it is asked who ran too long and what the wall and the stand-ins tell; each is a fault. What does not end in `ms` is one too, and keeps the home. */
export async function run<T>(root: string, body: (p: Place) => Promise<T>, ms = 35_000): Promise<T> {
  const p = place(root), faults: unknown[] = [];
  let out: T | undefined;
  try { out = await body(p); } catch (e) { faults.push(e); }
  const still = await p.end(ms);
  faults.push(...p.late);
  try { p.held(); } catch (e) { faults.push(e); }
  if (still.length) faults.push(new Error(`still there: ${still.join(" ")}; the home is kept: ${p.at}`));
  else await remove(p.at);
  if (faults.length) throw all(faults);
  return out as T;
}
export type Place = ReturnType<typeof place>;
const never = [...new Set([...commands, "npx", "uvx", "dimcode", "node", "vi", "editor", ...desktop])];
const text = (f: string) => { try { return Deno.readTextFileSync(f); } catch (e) { if (e instanceof Deno.errors.NotFound) return ""; throw e; } };
/** A home of its own in `root`, for one run or for some that follow each other. All that is behind the wall writes in `at` alone. */
function place(root: string) {
  const at = Deno.makeTempDirSync({ dir: root, prefix: "p" }), walls: (() => string[])[] = [], children: { child: Deno.ChildProcess; over: boolean }[] = [], late: Error[] = [];
  // Only links to what the runs use, behind the stand-ins; without the folder or one of these nothing starts.
  const links = Deno.realPathSync(new URL("../links", import.meta.url));
  for (const n of ["sh", "cat", "sleep", "mkfifo"]) Deno.statSync(`${links}/${n}`);
  for (const d of ["home", "config", "state", "work", "bin", "run", "tmp"]) Deno.mkdirSync(`${at}/${d}`);
  for (const n of never) Deno.writeTextFileSync(`${at}/bin/${n}`, `#!/bin/sh\necho '${n}' >> '${at}/ran'\nexit 1\n`, { mode: 0o755 });
  // A shell that carries out nothing: no agent here asks for a monitor.
  Deno.writeTextFileSync(`${at}/run/sh`, `#!/bin/sh\necho 'a command came to the shell' >> '${at}/refused'\nexit 9\n`, { mode: 0o755 });
  const env: Record<string, string> = { PATH: `${at}/bin:${links}`, HOME: `${at}/home`, XDG_CONFIG_HOME: `${at}/config`, XDG_STATE_HOME: `${at}/state`, TMPDIR: `${at}/tmp`, DENO_DIR: `${at}/deno`, SHELL: `${at}/run/sh`, CHORD_FAKE_CHILD_RUNTIME: "fake" };
  return {
    at, env, late,
    /** A line of sh for one start: it has the wall shown, does `before`, and is then the program of its first word, with the others for it and `closing` behind them. The process stays the same. `build` is the sum of the chord that it may be; without it that program is no chord. */
    line(before = "", closing = "", build = "") {
      const w = wall(root, "run", at, build);
      walls.push(w.beside);
      const all = `${w.prove}\n${only ? "echo 'the wall is shown, and no chord is started' >&2; exit 0" : `${before} exec ${w.start} "$0" "$@" ${closing}`}`;
      // On Linux all of it is the home's user's to do, also what comes before.
      return linux ? `exec '${w.enter()[0]}' ${build ? '"$0"' : "''"} /bin/sh -c '${all.replaceAll("'", `'\\''`)}' "$0" "$@"` : all;
    },
    /** A program that was started here. If it is not over after `ms` it is killed, and that is a fault, whatever the caller makes of it. */
    started(child: Deno.ChildProcess, ms: number) {
      const it = { child, over: false }, limit = setTimeout(() => { late.push(new Error(`not over after ${ms} ms, and killed`)); child.kill("SIGKILL"); }, ms);
      children.push(it);
      child.status.then(() => { it.over = true; clearTimeout(limit); });
      return child;
    },
    /** After the body: what was started and still runs is killed, and what that had started has `ms` to end by itself. Those that did not, known by the folder they are in or by their words. */
    async end(ms: number) {
      for (const { child, over } of children) if (!over) { try { child.kill("SIGKILL"); } catch { /* it has just gone */ } await child.status; }
      const said = async (cmd: string, args: string[]) => new TextDecoder().decode((await new Deno.Command(cmd, { args, clearEnv: true, stderr: "null" }).output()).stdout).split("\n");
      for (const until = Date.now() + ms;; await sleep(200)) {
        const pids = new Set((await said("/bin/ps", ["-axww", "-o", "pid=,command="])).filter((l) => l.includes(at)).map((l) => l.trim().split(" ")[0]));
        for (const [pid, f] of await folders()) if (f.startsWith(at)) pids.add(pid);
        if (linux) for (const pid of running(owner(at))) pids.add(pid);
        if (!pids.size || Date.now() > until) return [...pids];
      }
    },
    /** After the runs, and before the home is removed: each was behind a wall that was shown, and nothing came out or ran that was not to. */
    held() {
      const wrong = walls.flatMap((beside) => beside()), shown = text(`${at}/walled`).split("\n").filter(Boolean).length;
      if (shown !== walls.length) wrong.push(`${walls.length} starts, and the wall was shown ${shown} times`);
      for (const [f, what] of [["refused", "refused"], ["ran", "a stand-in ran"]]) if (text(`${at}/${f}`)) wrong.push(`${what}: ${text(`${at}/${f}`).trim().replaceAll("\n", "; ")}`);
      if (wrong.length) throw new Error(wrong.join("\n"));
    },
  };
}
