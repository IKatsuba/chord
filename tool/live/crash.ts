// The port's window crashes, or is ended from outside, with a team at work and with or without an editor open: §2 and §3 of part A of docs/design/CHD-699.md.   (from the root)
//   KEEP=FOLDER deno run -A --no-remote --no-lock tool/live/crash.ts DIR WAY...
// DIR has bin/ours, a build of fake.main that builds.ts names. Each start is one of ./window.ts, behind the wall.
// In the window are main, a lead and two members, and of each of the three a task and a monitor: seven agents, three groups. `trap` is a crash, a real bounds check that fails in the window: tool/fake/fake.blood has it where CHORD_FAKE_TRAP is 1 and somebody asks for the limits, and here the first member does so, once HOME/go is there, while all go on. `kill` is a death nobody can heed. No signal of a fault is sent: macOS keeps a report of each such death in the person's own folder.
// ONE SIGNAL IS SENT, KILL, to the window alone, by identity.ts: the only child of the process that the bridge gave the terminal, being this very build with `--kept`. The kernel itself compares who it is as it sends it. If it is refused, nothing else is tried.
// Asked is: that no agent, task or monitor is left when chord is over, and with an editor, before that; that the editor is left alone till it ends by itself, or after KILL till chord is over, and that the crash screen comes after its end, which is watched all the while; the screen, its key, the text on stderr and status 1 after a crash; no screen and a death by KILL after KILL; the modes of the terminal; with `shell` in its name, where chord is a job of a shell, which is how people have it, that the shell goes on, and that the terminal's own settings are those from before; and that each record can be read, but for a last line that is cut.
import { among, plain, sleep, warm, Window } from "./window.ts";
import { living } from "./monitors.ts";
import { begin, work } from "./atwork.ts";
import { records, table, temporary } from "./leaving.ts";
import { type Known, lives, signal as sent, who, windowOf } from "./identity.ts";
import { linux } from "./system.ts";
type Way = { signal?: "SIGKILL"; editor?: true; under?: true; small?: true };
export const ways: Record<string, Way> = { trap: {}, trapsmall: { small: true }, trapeditor: { editor: true }, trapshell: { under: true }, kill: { signal: "SIGKILL" }, killeditor: { signal: "SIGKILL", editor: true }, killshell: { signal: "SIGKILL", under: true } };
/** What a team at work is here; with a trap its first member sets that off. */
export function crew(way: Way): Record<string, string> {
  const { files } = work(2, "run 20", "run 20", true), crew = JSON.parse(files["crew.json"]);
  if (!way.signal) crew.tester.when = ["get_budgets", {}];
  return { ...files, "crew.json": JSON.stringify(crew) };
}
/** The first line of what std says of the trap. */
const TOLD = /^blood trap: bounds_check in \S*past_the_end at \S+: index 6 out of bounds for len 0\r?$/m;
const ANYKEY = "any key to quit", EDITS = 9;
/** What of the terminal is still switched on at the end of all that was written: of each mode the last word counts, and so it does of the pen, which the shell writes its prompt with (CHD-749). */
export function modes(text: string): string[] {
  const last = new Map<string, string>();
  // deno-lint-ignore no-control-regex
  for (const [, ns, to] of text.matchAll(/\x1b\[\?([\d;]+)([hl])/g)) for (const n of ns.split(";")) last.set(n, to);
  // deno-lint-ignore no-control-regex
  const keys = [...text.matchAll(/\x1b\[([<>=])[\d;]*u/g)].reduce((n, [, k]) => k === ">" ? n + 1 : k === "<" ? Math.max(0, n - 1) : n, 0);
  // deno-lint-ignore no-control-regex
  const pen = text.match(/\x1b\[[\d;:]*m/g)?.at(-1)?.slice(2, -1);
  return [...(pen === undefined ? ["no colour was ever set or put back"] : /^0*$/.test(pen) ? [] : [`the shell would write in ${pen}`]), ...["1000", "1002", "1003", "1004", "1006", "1049", "2004", "2026", "2048"].filter((n) => last.get(n) === "h").map((n) => `?${n} is still on`), ...(last.get("25") === "l" ? ["the cursor is still hidden"] : []), ...(keys ? [`${keys} of the keyboard's modes are still on`] : [])];
}
/** Two answers of `stty -g` that differ in more than what the kernel of macOS sets there itself, PENDIN and FLUSHO; Linux sets nothing, and names nothing in them. */
export function settings(before: string, after: string): string[] {
  const plain = (s: string) => s.trim().replace(/\blflag=([0-9a-f]+)/, (_, n) => `lflag=${(parseInt(n, 16) & ~0x20800000).toString(16)}`);
  return (linux ? /^[0-9a-f]+(:[0-9a-f]+){10,}$/ : /\blflag=[0-9a-f]+/).test(before.trim()) && plain(before) === plain(after) ? [] : [`the terminal's settings were ${before.trim() || "not read"} and are ${after.trim() || "not read"}`];
}
/** The records without the half line that a write may have left at their ends. */
export const whole = (files: Map<string, string>) => new Map([...files].map(([f, text]) => [f, text.slice(0, text.lastIndexOf("\n") + 1)]));
/** Watches one till it is gone: when it was last seen alive, in ms; undefined if it outlived `ms`. */
export async function follow(k: Known, ms: number): Promise<number | undefined> {
  for (let alive = 0, now = Date.now(), by = now + ms; now < by; now = Date.now()) { if (!lives(k)) return alive; alive = now; await sleep(10); }
}
async function one(w: Window, way: string) {
  const { signal, editor, under } = ways[way], over = () => w.over, bad: string[] = [], check = (ok: boolean, what: string) => { if (!ok) bad.push(what); };
  const { log: was } = await begin(w, work(2, "run 20", "run 20", true)), began = was.filter((l) => l.session).map((l) => l.session!);
  await sleep(1200);
  let edits = 0;
  if (editor) { await w.send("\x07"); await w.until("the editor", async () => (await w.read("editors")) !== ""); edits = Date.now(); await sleep(200); }
  const agents = await w.agents(), groups = (await living(w.home)).own.length;
  if (agents.length !== 7 || groups !== 3) throw new Error(`${agents.length} agents and ${groups} groups of monitors before the signal; its home is ${w.home}`);
  const editors = (await w.read("editors")).split("\n").map(Number).filter((n) => n > 0), before = w.text.length, keeper = w.self(), edited = editor ? who(editors[0] ?? 0) : undefined;
  if (editor && (editors.length !== 1 || !edited)) throw new Error(`${editors.length} editors, and nothing was signalled; its home is ${w.home}`);
  const window = windowOf(await table(), keeper, `${w.dir}/bin/ours`);
  if (typeof window === "string") throw new Error(`${window}; nothing was signalled; its home is ${w.home}`);
  const followed = edited && follow(edited, (EDITS + 6) * 1000);
  w.tell("watch");
  const from = Date.now(), refused = signal ? sent(window, signal) : "";
  if (!signal) await Deno.writeTextFile(`${w.home}/go`, "");
  if (refused) throw new Error(`${refused}; its home is ${w.home}`);
  const left = async () => [...await w.agents(), ...(await living(w.home)).all.map((p) => `a monitor's: ${JSON.stringify(p)}`)];
  let gone = 0, shown = 0;
  if (!signal) {
    // The agents end behind the screen, and behind the editor.
    for (; !gone && Date.now() - from < 12_000; await sleep(50)) if (!(await left()).length) gone = Date.now() - from;
    check(!!gone, `after 12 s there lived still ${(await left()).map((p) => p.slice(0, 200)).join("; ")}`);
    await w.until("the crash screen", () => w.has(ANYKEY, before), 20_000).then(() => shown = Date.now() - from, (e) => bad.push(e.message.split("\n")[0]));
    if (followed) {
      // By the times of the pieces: the screen came no earlier than the editor was last seen alive. How long after that look the editor ended is not known.
      const alive = await followed, came = shown ? await w.drawn(plain(ANYKEY), before) : 0;
      if (alive === undefined) bad.push("the editor did not end");
      else {
        check(alive - edits >= EDITS * 1000 - 500, `the editor was ended after ${alive - edits} ms`);
        check(!!gone && from + gone <= alive, "that the agents ended while the editor was open was not seen");
        check(!!came && came >= alive, `the crash screen came ${came ? `${(alive - came).toFixed(0)} ms before the end of the editor` : "never"}`);
      }
    }
    await sleep(700);
    check(!over(), "chord did not wait for the key");
    if (!over()) await w.send("x");
  }
  await w.until("the end", () => !!over(), 20_000).catch((e) => bad.push(`not over: ${e.message.split("\n")[0]}`));
  const took = Date.now() - from, still = await left(), lives = await w.living(), others = lives.filter((p) => !among(editors, lives).includes(p) && !/^\d+ (\/bin\/)?sleep \d+$/.test(p));
  check(!still.length, `still there as chord was over: ${still.map((p) => p.slice(0, 200)).join("; ")}`);
  check(!others.length, `beside an editor there lived ${others.map((p) => p.slice(0, 200)).join("; ")}`);
  const ends = !signal ? "0 1" : under ? "0 137" : "0 0 CHILDKILLED SIGKILL";
  check(!!over() && (/^0 \d+$/.test(ends) ? over()!.how === ends : over()!.how.startsWith(ends)), `it ended as '${over()?.how}', not '${ends}'`);
  check(!signal || !w.has(ANYKEY, before), "a crash screen after KILL");
  // The keeper does not wait for the editor, which may live on; till chord is over it was to be left alone. What the end of the bridge's terminal does to it after that is not asked.
  if (signal === "SIGKILL" && followed) { const alive = await followed; check(alive !== undefined && !!over() && alive >= over()!.at - 60, `the editor was not seen alive as chord was over, but ${alive && over() ? `${(over()!.at - alive).toFixed(0)} ms before` : "nothing is known of it"}`); }
  // After the last leave of the second screen stands what went to stderr.
  const left2 = w.text.lastIndexOf("\x1b[?1049l"), tail = left2 < before ? "" : w.text.slice(left2);
  // After KILL with an editor open the keeper leaves the terminal as it is: the second screen was left as the editor got it, before the signal. That it is left at all, `modes` asks.
  check(!!tail || signal === "SIGKILL" && !!editor, "the second screen was not left after the signal");
  // deno-lint-ignore no-control-regex
  if (!signal) check(TOLD.test(tail.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "")), `no text of the crash behind the screen: ${JSON.stringify(tail.slice(0, 300))}`);
  bad.push(...modes(w.text));
  if (under) {
    check(tail.includes(`AGAIN ${signal ? 137 : 1}\r`), "the shell did not go on behind the first screen");
    bad.push(...settings(await w.read("run/stty.before"), await w.read("run/stty.after")));
  }
  const log = await w.log(), files = new Map<string, string>(), rest = new Map<string, string | undefined>();
  for (const e of Deno.readDirSync(`${w.home}/state/chord/records`)) files.set(e.name, await w.read(`state/chord/records/${e.name}`));
  check(log.filter((l) => l.session).length === began.length, "a session began after the end");
  const { wrong, told } = records(whole(files), began);
  bad.push(...wrong);
  // The editor has its file till it ends.
  if (editor) for (const by = Date.now() + (EDITS + 3) * 1000; among(editors, await w.living()).length && Date.now() < by;) await sleep(100);
  const look = async (d: string) => { for (const e of Deno.readDirSync(`${w.home}/tmp/${d}`)) { const f = d + e.name; if (!d && e.name.startsWith("deno")) continue; rest.set(f, e.isFile ? await w.read(`tmp/${f}`) : undefined); if (e.isDirectory) await look(`${f}/`); } };
  await look("");
  bad.push(...temporary(rest, !!editor));
  // After KILL the agents are looked at once, as chord is over, and not timed.
  const times = `${signal ? `${still.length} agents and monitors there as chord was over` : `agents gone after ${gone || "-"} ms, the screen after ${shown || "-"} ms`}, ${under ? "the shell " : ""}over after ${took} ms`;
  const keep = Deno.env.get("KEEP");
  if (keep) {
    await Deno.mkdir(`${keep}/${way}/records`, { recursive: true });
    for (const [f, text] of Object.entries({ ended: `${over()?.how}\n${times}\n`, ...(under ? { stty: `before ${await w.read("run/stty.before")}after  ${await w.read("run/stty.after")}` } : {}), written: w.text, drawn: w.text.slice(before), tail, told: told.join("\n") + "\n", faults: bad.join("\n") })) await Deno.writeTextFile(`${keep}/${way}/${f}`, text);
    for (const [f, text] of files) await Deno.writeTextFile(`${keep}/${way}/records/${f}`, text);
  }
  try { await w.leave(bad.length > 0); } catch (e) { bad.push((e as Error).message); }
  console.log(`${way.padEnd(10)} ${times}  ${over()?.how}  ${files.size} records${bad.length ? `\n  NOT SO: ${bad.join("\n  NOT SO: ")}\n  ${w.home}` : ""}`);
  return bad.length;
}
if (import.meta.main) {
  const [given, ...those] = Deno.args;
  if (!those.length) throw new Error(`name the ways: ${Object.keys(ways).join(" ")}`);
  for (const n of those) if (!Object.hasOwn(ways, n)) throw new Error(`no way ${n}`);
  const dir = await Deno.realPath(given);
  await warm(dir);
  let bad = 0;
  for (const way of those) {
    try { bad += await Window.run(dir, "ours", { serves: true, files: crew(ways[way]), ...(ways[way].signal ? {} : { traps: true as const }), ...(ways[way].under ? { under: true as const } : {}), ...(ways[way].small ? { rows: 24, cols: 80 } : {}), editor: ways[way].editor && `sleep ${EDITS}` }, (w) => one(w, way)); } catch (e) { bad++; console.log(`${way}: ${(e as Error).message}`); }
    if (bad || !Window.isClear()) { console.log("after a fault nothing else is started"); break; }
  }
  console.log(bad ? `${bad} faults` : "every end left nothing behind");
  Deno.exit(bad ? 1 : 0);
}
