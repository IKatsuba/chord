// The control of identity.ts, with harmless programs of the system that this script starts itself, and signals to them alone. It starts no chord.   (from the root)
//   deno run --no-remote --no-lock --allow-ffi --allow-run=/bin/bash,/bin/ps,/bin/sleep,/usr/bin/expect tool/live/identity_check.ts
import { childOf, idOf, type Known, lives, path, signal, who, windowOf } from "./identity.ts";
import { linux } from "./system.ts";
/** By the names that the kernel has for them: on Linux /bin is a link. */
const SLEEP = linux ? "/usr/bin/sleep" : "/bin/sleep", TCLSH = linux ? "/usr/bin/tclsh8.6" : "/System/Library/Frameworks/Tcl.framework/Versions/8.5/tclsh8.5";
let bad = 0;
const so = (what: string, is: unknown, want: unknown = true) => { const ok = is === want; if (!ok) bad++; console.log(`${ok ? "so" : "NOT SO"}: ${what}${ok ? "" : `: ${String(is)}`}`); };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Nothing of the person's: no variable, no folder on PATH but the system's, and expect reads no file of theirs. */
const env = { PATH: "/usr/bin:/bin" }, bare = { clearEnv: true, env };
const table = async () => new TextDecoder().decode((await new Deno.Command("/bin/ps", { args: ["-axwwo", "pid=,ppid=,command="], ...bare }).output()).stdout);
const me = who(Deno.pid)!;
const start = (cmd: string, ...args: string[]) => new Deno.Command(cmd, { args, ...bare, stdin: "null", stdout: "piped", stderr: "null" }).spawn();
const one = start("/bin/sleep", "20"), k = childOf(me, one.pid)!;
so("a child is known by who started it", !!k && lives(k));
so("it is no child of another", childOf(k, one.pid) === undefined);
so("its file is told", path(k), SLEEP);
so("one with another id is not signalled", signal({ pid: k.pid, id: k.id + 1n }, "SIGKILL"), `${k.pid} is another now, and SIGKILL was not sent`);
so("and lives", lives(k));
so("the right one is", signal(k, "SIGTERM"), "");
so("by that signal", (await one.status).signal, "SIGTERM");
so("a second one finds nobody", signal(k, "SIGTERM"), `${k.pid} is gone, and SIGTERM was not sent`);
// An exec: another version, the same id.
const two = start("/bin/bash", "-c", "sleep 0.4; exec /bin/sleep 20"), l = childOf(me, two.pid)!, before = who(l.pid)!.version;
for (let i = 0; i < 40 && path(l) !== SLEEP; i++) await wait(50);
so("an exec keeps the id and changes the version, where there is one", lives(l) && (linux || who(l.pid)!.version !== before));
so("and it is reached all the same", signal(l, "SIGKILL"), "");
so("by KILL", (await two.status).signal, "SIGKILL");
// A stand-in for the keeper and its window: a tclsh that waits for a script from a pipe into which nothing is written, and minds no words of its own.
const three = new Deno.Command("/bin/bash", { args: ["-c", `(exec -a chord ${TCLSH} --kept 5,6) <&0 & wait`], ...bare, stdin: "piped", stdout: "null", stderr: "null" }).spawn(), keeper = childOf(me, three.pid)!;
await wait(400);
const window = windowOf(await table(), keeper, TCLSH);
so("the window is found below its keeper, by its words and its file", typeof window === "string" ? window : true);
if (typeof window === "string") { signal(keeper, "SIGKILL"); Deno.exit(1); }
so("not with another file", String(windowOf(await table(), keeper, "/usr/bin/true")).endsWith(`runs ${TCLSH}`));
so("not with one number, as without a terminal", String(windowOf((await table()).replaceAll("--kept 5,6", "--kept 5"), keeper, TCLSH)).includes("not its window alone"));
so("but there with one alone", typeof windowOf((await table()).replaceAll("--kept 5,6", "--kept 5"), keeper, TCLSH, false) !== "string");
so("where two are none", String(windowOf(await table(), keeper, TCLSH, false)).includes("not its window alone"));
so("not below another", String(windowOf(await table(), me, TCLSH)).includes("not its window alone"));
// No SEGV here: macOS would write a crash report into the person's own folder, wherever HOME points.
so("TERM reaches it", signal(window as Known, "SIGTERM"), "");
for (let i = 0; i < 40 && lives(window as Known); i++) await wait(50);
so("and it is gone", lives(window as Known), false);
await three.stdin.close();
await three.status;
// As window.ts knows what bridge.exp gave the terminal: a shell there that becomes another program.
const four = new Deno.Command("/usr/bin/expect", { args: ["-N", "-n", "-c", "log_user 0; spawn -noecho /bin/sh -c {exec /bin/sleep 20}; puts [exp_pid]; flush stdout; wait"], ...bare, stdin: "null", stdout: "piped", stderr: "null" }).spawn(), bridge = childOf(me, four.pid)!;
const app = childOf(bridge, Number(new TextDecoder().decode((await four.stdout.getReader().read()).value)));
await wait(200);
so("what expect gave its terminal is its child", !!app && path(app) === SLEEP);
so("and is reached", app ? signal(app, "SIGHUP") : "nobody", "");
so("and expect, which waited for it, ends", (await four.status).success);
so("then nobody is", app ? signal(app, "SIGHUP").endsWith("is gone, and SIGHUP was not sent") : false);
// One whose parent is gone still tells who started it.
const five = start("/bin/bash", "-c", "/bin/sleep 3 >/dev/null & echo $!; sleep 0.5"), mid = childOf(me, five.pid)!, kid = Number(new TextDecoder().decode((await five.stdout.getReader().read()).value)), orphan = childOf(mid, kid);
await five.status;
so("an orphan keeps its own id and, on macOS, that of who started it", !!orphan && lives(orphan) && (who(kid)?.parent === mid.id) === !linux && !lives(mid));
so("and is reached", orphan ? signal(orphan, "SIGKILL") : "nobody", "");
so("an id past 2^53 keeps its last digit", `${idOf("2160000001", 4194303)} ${idOf("2160000001", 4194302)}`, "9059696648388607 9059696648388606");
console.log(bad ? `${bad} NOT SO` : "all so");
Deno.exit(bad ? 1 : 0);
