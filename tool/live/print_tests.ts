// The built `chord -p` as a shell starts it: without a stdin, a stdout or a stderr, whose place nothing of chord's may take, with
// signals ignored, and into a named pipe that is left.
//   deno test -A tool/live/print_tests.ts -- DIR
// DIR/bin/ours is a `fake.main` that builds.ts names; each start is behind the wall, by walled.ts (AGENTS.md).
// Its agent is a line of sh that logs what it is sent and says FLOOD in the turn; with WAITS it says there that it is ready and waits for a word of the test, which sends a signal meanwhile, and with HOLD it stays until a SIGTERM, which it logs. All of it is in a folder of the test's own.
import { approved, folder, named, run as inHome } from "./walled.ts";
import { rosettaKeepsHandlers } from "./system.ts";
import { childOf, type Known, path, type Signal, signal as sent, who, windowOf } from "./identity.ts";
const chord = () => named(`${Deno.args[0]}/bin/ours`, "ours"), build = () => approved(`${Deno.args[0]}/bin/ours`, "ours");
const LIMIT_MS = 10_000;

const agent = String.raw`#!/bin/sh
hears() { read -r line && printf '%s\n' "$line" >> "$LOG"; }
hears; echo '{"jsonrpc":"2.0","id":0,"result":{"protocolVersion":1}}'
hears; echo '{"jsonrpc":"2.0","id":1,"result":{"sessionId":"s"}}'
hears; echo '{"jsonrpc":"2.0","id":7,"method":"session/request_permission","params":{"sessionId":"s","toolCall":{"toolCallId":"c","title":"Run"},"options":[{"optionId":"y","name":"Y","kind":"allow_once"},{"optionId":"n","name":"N","kind":"reject_once"}]}}'
# sh says on stderr that its sleep was ended too. The window that read that is dead, and it would die of SIGPIPE ahead of its trap.
[ -z "$HOLD" ] || exec 2> /dev/null
[ -z "$HOLD" ] || trap 'echo termed >> "$LOG"; exit 0' TERM
# It waits no longer than the test does, and so ends by itself in any case.
[ -z "$WAITS" ] || { echo ready > "$LOG.ready"; n=0; while [ ! -e "$LOG.go" ] && [ $n -lt 100 ]; do n=$((n + 1)); sleep 0.1; done; }
[ -z "$FLOOD" ] || cat "$FLOOD"
hears; echo '{"jsonrpc":"2.0","method":"session/update","params":{"sessionId":"s","update":{"sessionUpdate":"agent_message_chunk","content":{"type":"text","text":"One"}}}}'
echo '{"jsonrpc":"2.0","id":2,"result":{"stopReason":"end_turn"}}'
hears; echo end >> "$LOG"
`;

const said = (text: string) => JSON.stringify({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s", update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } } } }) + "\n";

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** Sends it to the keeper, which this process started, or to its window, once the agent is ready: both are known by who started them and by the build they run. Anything else is a fault, and nothing is sent. */
async function kick(child: Deno.ChildProcess, keeper: Known | undefined, at: string, to: "keeper" | "window", signal: Signal) {
  let over = false;
  child.status.then(() => over = true);
  for (const end = Date.now() + 8000; (await Deno.readTextFile(`${at}/log.ready`).catch(() => "")) !== "ready\n"; await sleep(20)) if (over || Date.now() > end) throw new Error(`the agent was never ready, ${signal} was not sent`);
  const build = await Deno.realPath(chord());
  if (!keeper || path(keeper) !== build) throw new Error(`no keeper of this build was started, ${signal} was not sent`);
  const table = await new Deno.Command("/bin/ps", { args: ["-axww", "-o", "pid=,ppid=,command="], clearEnv: true }).output();
  if (!table.success) throw new Error("the processes cannot be read");
  const window = windowOf(new TextDecoder().decode(table.stdout), keeper, build, false);
  if (typeof window === "string") throw new Error(window);
  const no = sent(to === "keeper" ? keeper : window, signal);
  if (no) throw new Error(no);
}

type Kick = { to: "keeper" | "window"; signal: Signal; stays?: true };
/** What `chord -p` wrote and left with, and what its agent heard, with `closing` on its line of sh and `before` ahead of it. */
const run = (closing: string, before = "", more: { FLOOD?: string } = {}, kicked?: Kick) => folder((root) => inHome(root, async (p) => {
    const at = p.at;
    await Deno.writeTextFile(`${at}/agent`, agent, { mode: 0o755 });
    await Deno.writeTextFile(`${at}/log`, "");
    const env: Record<string, string> = { ...p.env, LOG: `${at}/log`, ...more, ...kicked ? { WAITS: "1" } : {}, ...kicked?.stays ? { HOLD: "1" } : {} };
    if (more.FLOOD) await Deno.writeTextFile(`${at}/work/${more.FLOOD}`, said("x".repeat(1000)).repeat(300));
    const child = p.started(new Deno.Command("/bin/sh", { args: ["-c", p.line(before, closing, build()), chord(), "mine", "--agent-command", `${at}/agent`, "-p", "go"], cwd: `${at}/work`, env, clearEnv: true, stdin: "null", stdout: "piped", stderr: "piped" }).spawn(), LIMIT_MS);
    // The line's shell becomes chord, which is the keeper: the process stays the same.
    const keeper = childOf(who(Deno.pid)!, child.pid), whole = child.output();
    let from = 0;
    if (kicked) {
      await kick(child, keeper, at, kicked.to, kicked.signal);
      from = Date.now();
      // One that stays is to be ended by the keeper alone.
      if (!kicked.stays) { await sleep(300); await Deno.writeTextFile(`${at}/log.go`, ""); }
    }
    const { code, signal, stdout, stderr } = await whole;
    // An agent has 2 s after the end of its stdin before its TERM, and logs that at once.
    if (kicked?.stays) console.log(`the agent logged last ${(await Deno.stat(`${at}/log`)).mtime!.getTime() - from} ms after ${kicked.signal}, and chord was over after ${Date.now() - from} ms`);
    const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
    return { status: signal ?? code, out: text(stdout), err: text(stderr), heard: (await Deno.readTextFile(`${at}/log`)).replaceAll(at, "AT") };
}));

const same = (a: unknown, b: unknown, of: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${of}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`); };

const REFUSED = "chord: refused Run: -p cannot ask for permission.\n";

for (const [what, closing, out, err] of [["stdin", "<&-", "One\n", REFUSED], ["stdout", ">&-", "", REFUSED], ["stderr", "2>&-", "One\n", ""], ["all three", "<&- >&- 2>&-", "", ""]]) {
  Deno.test(`-p without ${what} goes as with it`, async () => {
    const [usual, its] = await Promise.all([run(""), run(closing)]);
    same([usual.status, usual.out, usual.err], [0, "One\n", REFUSED], "the usual run");
    same([usual.heard.includes('"text":"go"'), usual.heard.includes('"optionId":"n"'), usual.heard.endsWith("end\n")], [true, true, true], "what its agent heard");
    same([its.status, its.out, its.err], [0, out, err], "the run");
    same(its.heard, usual.heard, "what the agent heard");
  });
}

for (const signal of ["HUP", "INT", "TERM"] as const) for (const to of ["window", "keeper"] as const) {
  Deno.test(`-p started with SIG${signal} ignored goes on, and dies of it otherwise, sent to the ${to}`, async () => {
    const kicked: Kick = { to, signal: `SIG${signal}` };
    const [ignored, all, heeded] = await Promise.all([run("", `trap "" ${signal};`, {}, kicked), run("", `trap "" HUP INT TERM;`, {}, kicked), run("", "", {}, kicked)]);
    same([ignored.status, ignored.out], [0, "One\n"], "ignored");
    same([all.status, all.out], [0, "One\n"], "all three ignored");
    same([heeded.status, heeded.out], [`SIG${signal}`, ""], "heeded");
  });
}

// That nothing of it is left is seen by walled.ts, which waits for all that is in its folder.
for (const signal of ["SIGKILL", "SIGUSR1"] as const) {
  Deno.test(`-p whose keeper dies of ${signal} says nothing more, and its agent ends with it`, async () => {
    const its = await run("", "", {}, { to: "keeper", signal });
    same([its.status, its.out], [signal, ""], "the run");
  });
}

// A crash is 1, whichever way Blood ends by it, and its text is on stderr; a KILL is a KILL. Under Rosetta a SEGV is no death by it (system.ts), so there is no crash to be asked about there; it is left out by its name.
const no = rosettaKeepsHandlers();
for (const [signal, status] of [["SIGKILL", "SIGKILL"], ["SIGSEGV", 1]] as const) {
  const not = no && signal === "SIGSEGV";
  Deno.test({ name: `-p whose window dies of ${signal} has its agent ended by the keeper, also one that stays${not ? ": NOT SO UNDER ROSETTA, which keeps Blood from dying of it" : ""}`, ignore: not, fn: async () => {
    const its = await run("", "", {}, { to: "window", signal, stays: true });
    same([its.status, its.out, its.err.includes("blood crash: SIGSEGV"), its.heard.endsWith("termed\n")], [status, "", signal === "SIGSEGV", true], "the run");
  } });
}

Deno.test("-p ends when the reader of its named pipe leaves while it is full", async () => {
  const its = await run("> f", "mkfifo f; sleep 0.5 < f &", { FLOOD: "flood" });
  same([its.status, its.err], ["SIGPIPE", REFUSED], "the run");
});
