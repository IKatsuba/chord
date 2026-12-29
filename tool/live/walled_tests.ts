// What walled.ts does when something goes wrong. No chord is started.
//   deno test -A tool/live/walled_tests.ts
import { folder, lanes, type Place, run } from "./walled.ts";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), there = (f: string) => { try { Deno.lstatSync(f); return true; } catch { return false; } };
const so = (ok: unknown, what: string) => { if (!ok) throw new Error(what); };
const starts = (p: Place, says: string, ms = 20_000) => p.started(new Deno.Command("/bin/sh", { args: ["-c", p.line(), "/bin/sh", "-c", says], cwd: `${p.at}/work`, env: p.env, clearEnv: true, stdin: "null", stdout: "null", stderr: "null" }).spawn(), ms);
const fault = async (body: () => Promise<unknown>) => { try { await body(); } catch (e) { return (e as Error).message; } throw new Error("no fault"); };
const until = async (is: () => boolean) => { for (const end = Date.now() + 10_000; !is();) { so(Date.now() < end, "never came"); await sleep(20); } };

Deno.test("a fault of the body, a stand-in that ran and a refused command are all told, and the home goes", async () => {
  let root = "";
  const said = await fault(() => folder((r) => run(root = r, async (p) => { await starts(p, 'osascript x; "$SHELL" -c true').status; throw new Error("not what was wanted"); })));
  so(said.startsWith("not what was wanted\n") && said.includes("a stand-in ran: osascript") && said.includes("a command came to the shell"), said);
  so(!there(root), "the folder is there still");
});

Deno.test("what still runs at a fault of the body is over before its home goes", async () => {
  let root = "", child: Deno.ChildProcess | undefined;
  const said = await fault(() => folder((r) => run(root = r, async (p) => { child = starts(p, "echo up > ../up; exec sleep 15"); await until(() => there(`${p.at}/up`)); throw new Error("first"); })));
  so(said === "first", said);
  so((await child!.status).signal === "SIGKILL" && !there(root), "it was not ended, or the folder is there still");
});

Deno.test("a home in which something stays is kept, and it is said", async () => {
  let at = "", root = "";
  const said = await fault(() => folder((r) => run(root = r, async (p) => { at = p.at; starts(p, "sleep 4 & echo up > ../up; wait"); await until(() => there(`${at}/up`)); throw new Error("first"); }, 500)));
  so(/^first\nand: still there: \d+; the home is kept: /.test(said) && there(at), said);
  await sleep(4500);
  await Deno.remove(root, { recursive: true });
});

Deno.test("a program that runs too long is a fault though the body returns, and what it leaves is waited for", async () => {
  let root = "", from = 0;
  const said = await fault(() => folder((r) => run(root = r, async (p) => { const child = starts(p, "sleep 4 & echo up > ../up; wait", 2500); await until(() => there(`${p.at}/up`)); await child.status; from = Date.now(); return "as if all were well"; })));
  so(said === "not over after 2500 ms, and killed", said);
  so(Date.now() - from > 1000 && !there(root), `the home went after ${Date.now() - from} ms, or is there still`);
});

Deno.test("the same, where what it leaves stays: both are told, and the home is kept", async () => {
  let at = "", root = "";
  const said = await fault(() => folder((r) => run(root = r, async (p) => { at = p.at; await starts(p, "sleep 6 & wait", 2000).status; }, 300)));
  so(/^not over after 2000 ms, and killed\nand: still there: \d+; the home is kept: /.test(said) && there(at), said);
  await sleep(5000);
  await Deno.remove(root, { recursive: true });
});

Deno.test("a stand-in that ran is a fault though the body returns, and what still runs is waited for first", async () => {
  let root = "", up = 0;
  const said = await fault(() => folder((r) => run(root = r, async (p) => { await starts(p, "osascript x; (sleep 2; echo late > ../late) & exit 0").status; up = Date.now(); })));
  so(said.startsWith("a stand-in ran: osascript") && Date.now() - up > 1000 && !there(root), said);
});

Deno.test("after a fault no other begins, and one that runs comes to its end in a home that is there", async () => {
  const did: string[] = [];
  const said = await fault(() => folder((root) => lanes(2, ["bad", "long", "never", "nor this"], (what) => run(root, async (p) => {
    did.push(what);
    if (what === "bad") { await until(() => did.includes("long up")); throw new Error("the first fault"); }
    const child = starts(p, "echo up > ../up; sleep 1; echo done > ../done");
    await until(() => there(`${p.at}/up`));
    did.push("long up");
    await child.status;
    so(there(`${p.at}/done`), "its home went away");
    did.push("long done");
  }))));
  so(said === "the first fault" && did.join() === "bad,long,long up,long done", `${said}; ${did}`);
});
