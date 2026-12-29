// The built `chord acp` as a client or a shell starts it: without a stdin, a stdout or a stderr, on files, pipes and a terminal, with signals ignored,
// and with a client that leaves its output unread.
//   deno test -A tool/live/acp_tests.ts -- DIR
// DIR/bin/ours is a `fake.main` that builds.ts names; each start is behind the wall, by walled.ts (AGENTS.md).
// Its agent is a line of sh, and all of it is in a folder of the test's own.
import { approved, folder, named, run as inHome } from "./walled.ts";
import { childOf, who, windowOf } from "./identity.ts";
// That agent takes servers over stdio only, and so not chord's own.
const HELD = "chord: 1 MCP server was not passed to mine, which takes them over stdio only: chord (http, chord's own). Without it, mine cannot start other agents or use chord's tools. /mcp lists it.\n";
const chord = () => named(`${Deno.args[0]}/bin/ours`, "ours"), build = () => approved(`${Deno.args[0]}/bin/ours`, "ours");
const LIMIT_MS = 10_000, FLOOD = 20_000;

// FLOOD says that many numbered pieces in the turn; DEAF does not end with its stdin; what it is sent is logged.
const agent = String.raw`#!/bin/sh
echo $$ > "$LOG.pid"
hears() { read -r line && printf '%s\n' "$line" >> "$LOG"; }
hears; echo '{"jsonrpc":"2.0","id":0,"result":{"protocolVersion":1}}'
hears; echo '{"jsonrpc":"2.0","id":1,"result":{"sessionId":"s"}}'
hears
[ -z "$FLOOD" ] || cat flood
[ -z "$ASK" ] || echo '{"jsonrpc":"2.0","id":7,"method":"session/request_permission","params":{"sessionId":"s","toolCall":{"toolCallId":"c","title":"Run"},"options":[{"optionId":"y","name":"Y","kind":"allow_once"},{"optionId":"n","name":"N","kind":"reject_once"}]}}'
[ -n "$ASK" ] || echo '{"jsonrpc":"2.0","id":2,"result":{"stopReason":"end_turn"}}'
[ -z "$DEAF" ] || { trap "" TERM; sleep 30; }
while hears; do :; done; echo end >> "$LOG"
`;

const line = (id: number, method: string, params: unknown) => JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n";
const hello = line(1, "initialize", { protocolVersion: 1 });
const opened = (cwd: string) => hello + line(2, "session/new", { cwd, mcpServers: [] });
const prompted = line(3, "session/prompt", { sessionId: "s", prompt: [{ type: "text", text: "go" }] });
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const same = (a: unknown, b: unknown, of: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${of}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`); };
/** Does the agent of `p` run under `pid`? Only looked at, and by its own path, as the number may be another's by now. */
async function alive(p: Place, pid: number) {
  const { code, stdout, stderr } = await new Deno.Command("/bin/ps", { args: ["-ww", "-o", "command=", "-p", String(pid)], clearEnv: true }).output();
  if (code > 1 || stderr.length) throw new Error(`ps: ${code}, ${new TextDecoder().decode(stderr)}`);
  return new TextDecoder().decode(stdout).includes(`${p.at}/agent`);
}
/** Its agent, which is seen to run now: that it is seen no more later would else say nothing. */
async function running(p: Place) {
  const pid = await p.pid();
  same(await alive(p, pid), true, "the agent runs");
  return pid;
}

type Place = { line: (before?: string, closing?: string, build?: string) => string; started: (child: Deno.ChildProcess, ms: number) => Deno.ChildProcess; at: string; work: string; env: Record<string, string>; log: () => Promise<string>; pid: () => Promise<number> };

const inPlace = (more: Record<string, string>, body: (p: Place) => Promise<void>) => folder((root) => inHome(root, async (its) => {
    const at = its.at;
    await Deno.writeTextFile(`${at}/agent`, agent, { mode: 0o755 });
    await Deno.writeTextFile(`${at}/log`, "");
    if (more.FLOOD) await Deno.writeTextFile(`${at}/work/flood`, Array.from({ length: FLOOD }, (_, i) => JSON.stringify({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s", update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: `${i} ${"x".repeat(1000)}` } } } })).join("\n") + "\n");
    const env = { ...its.env, LOG: `${at}/log`, ...more };
    await body({ line: its.line, started: its.started, at, work: `${at}/work`, env, log: () => Deno.readTextFile(`${at}/log`), pid: async () => Number(await Deno.readTextFile(`${at}/log.pid`)) });
}));

const args = (p: Place) => ["acp", "mine", "--agent-command", `${p.at}/agent`];

/** What a line of sh around `chord acp` comes to; `closing` stands behind the call and `before` ahead of it. */
async function shell(p: Place, closing: string, before = "", input = "") {
  const child = p.started(new Deno.Command("/bin/sh", { args: ["-c", p.line(before, closing, build()), chord(), ...args(p)], cwd: p.work, env: p.env, clearEnv: true, stdin: "piped", stdout: "piped", stderr: "piped" }).spawn(), LIMIT_MS);
  const w = child.stdin.getWriter();
  await w.write(new TextEncoder().encode(input)).catch(() => {});
  await w.close().catch(() => {});
  const { code, signal, stdout, stderr } = await child.output();
  const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
  return { status: signal ?? code, out: text(stdout), err: text(stderr) };
}

/** A client that writes and reads by hand. */
function client(p: Place, before = "") {
  const child = p.started(new Deno.Command("/bin/sh", { args: ["-c", p.line(before, "", build()), chord(), ...args(p)], cwd: p.work, env: p.env, clearEnv: true, stdin: "piped", stdout: "piped", stderr: "piped" }).spawn(), 2 * LIMIT_MS);
  const w = child.stdin.getWriter(), r = child.stdout.getReader(), decoder = new TextDecoder();
  let out = "";
  const err = new Response(child.stderr).text();
  return {
    child,
    says: (text: string) => w.write(new TextEncoder().encode(text)),
    ends: () => w.close(),
    /** Reads until this is there, or to the end. */
    until: async (what: string | null) => {
      let from = 0;
      while (what === null || !out.includes(what, from)) {
        from = Math.max(0, out.length - (what?.length ?? 0));
        const { value, done } = await r.read();
        if (done) break;
        out += decoder.decode(value, { stream: true });
      }
      return out;
    },
    over: async () => { const { code, signal } = await child.status; return { status: signal ?? code, err: await err }; },
  };
}

/** The window, which does the work: the one child of what was started here, its keeper. */
async function windowBelow(pid: number) {
  const { success, stdout } = await new Deno.Command("/bin/ps", { args: ["-axww", "-o", "pid=,ppid=,command="], clearEnv: true }).output(), keeper = childOf(who(Deno.pid)!, pid);
  const its = success && keeper ? windowOf(new TextDecoder().decode(stdout), keeper, Deno.realPathSync(chord()), false) : `${pid} cannot be told`;
  if (typeof its === "string") throw new Error(its);
  return its.pid;
}
const usage = async (pid: number) => { const [rss, time] = new TextDecoder().decode((await new Deno.Command("/bin/ps", { args: ["-o", "rss=,time=", "-p", String(pid)], clearEnv: true }).output()).stdout).trim().split(/\s+/); const [m, s] = time.split(":"); return { mb: Number(rss) / 1024, seconds: Number(m) * 60 + Number(s) }; };

for (const [what, closing, out, err] of [["stdin", "<&-", "", ""], ["all three", "<&- >&- 2>&-", "", ""], ["anything on stdin", "</dev/null", "", ""], ["a file it may read on stdin", "< .", "", ""]]) {
  Deno.test(`acp without ${what} ends at once with 0`, () => inPlace({}, async (p) => same(await shell(p, closing), { status: 0, out, err }, "the run")));
}

Deno.test("acp serves from a file and a named pipe, and without a stdout or a stderr", () =>
  inPlace({}, async (p) => {
    await Deno.writeTextFile(`${p.work}/in`, opened(p.work));
    // The end of the file is there at once, and with it the end of the agent that starts.
    const file = await shell(p, "< in");
    same([file.status, file.out.includes('"id":1,"result"'), file.err], [0, true, ""], "a file");
    // Longer than one read, and with nothing behind it that would wake chord.
    await Deno.writeTextFile(`${p.work}/long`, line(1, "initialize", { protocolVersion: 1, clientCapabilities: { _meta: { much: "x".repeat(200_000) } } }));
    const long = await shell(p, "< long");
    same([long.status, long.out.includes('"id":1,"result"'), long.err], [0, true, ""], "a file of one long line");
    // The shell has both ends of each open, and the reader its own before chord starts: none waits for another to open, and with chord the reader ends.
    const pipe = await shell(p, "", "mkfifo f g; exec 3<>f 4<>g 5<g; cat in > f 3<&- 4<&- 5<&- & cat <&5 3<&- 4<&- 5<&- & exec < f > g; exec 3<&- 4<&- 5<&-;");
    same([pipe.status, pipe.out.includes('"id":1,"result"'), pipe.err], [0, true, ""], "named pipes");
    same(await shell(p, ">&-", "", hello), { status: 0, out: "", err: "" }, "no stdout");
    const mute = await shell(p, "2>&-", "", hello + "nonsense\n");
    same([mute.status, mute.out.split("\n").length, mute.err], [0, 3, ""], "no stderr");
  }));

for (const signal of ["HUP", "INT", "TERM"] as const) {
  Deno.test(`acp: the agent hears of SIG${signal} what it asked before its stdin ends, also where chord was started with it ignored`, () =>
    inPlace({ ASK: "1" }, async (p) => {
      const c = client(p);
      await c.says(opened(p.work));
      await c.until('"id":2,"result"');
      await c.says(prompted);
      await c.until('"requires_action"');
      c.child.kill(`SIG${signal}`);
      const out = await c.until(null);
      same([out.includes('"id":3,"result":{"stopReason":"cancelled"}'), out.includes('"$/cancel_request"')], [true, true], "what the client hears");
      same((await c.over()).status, `SIG${signal}`, "the status");
      const log = await p.log();
      same([log.includes('"outcome":"cancelled"'), log.includes('"y"'), log.endsWith("end\n")], [true, false, true], "what the agent hears");

      const deaf = client(p, `trap "" ${signal};`);
      await deaf.says(opened(p.work));
      await deaf.until('"id":2,"result"');
      await deaf.says(prompted);
      await deaf.until('"requires_action"');
      deaf.child.kill(`SIG${signal}`);
      same((await deaf.until(null)).includes('"id":3,"result":{"stopReason":"cancelled"}'), true, "what the client hears of an ignored one");
      same(await deaf.over(), { status: { HUP: 129, INT: 130, TERM: 143 }[signal], err: HELD }, "its status");
      same((await p.log()).endsWith("end\n"), true, "its agent's end");
      // One that is not ignored ends it still.
      const other = client(p, `trap "" ${signal};`), its = signal === "TERM" ? "SIGHUP" : "SIGTERM";
      await other.says(hello);
      await other.until('"id":1,"result"');
      other.child.kill(its);
      same(await other.over(), { status: its, err: "" }, "the status of another");
    }));
}

/** A client in a flood that it does not read. */
async function flooded(p: Place) {
  const c = client(p);
  await c.says(opened(p.work));
  await c.until('"id":2,"result"');
  await c.says(prompted);
  await sleep(700);
  return c;
}

Deno.test("acp: a client that reads again gets every line in order, and until then chord neither grows nor works", () =>
  inPlace({ FLOOD: "1" }, async (p) => {
    const c = await flooded(p), window = await windowBelow(c.child.pid), before = await usage(window);
    await sleep(1500);
    const after = await usage(window);
    if (after.mb > 30 || after.mb - before.mb > 1 || after.seconds - before.seconds > 0.1) throw new Error(`${before.mb} MB and then ${after.mb} MB, ${after.seconds - before.seconds} s of work`);
    const out = await c.until('"id":3,"result"');
    const said = out.split("\n").filter((l) => l.includes("agent_message_chunk")).map((l) => JSON.parse(l).params.update.content.text);
    same([said.length, said.every((t, i) => t === `${i} ${"x".repeat(1000)}`)], [FLOOD, true], "the lines");
    await c.ends();
    same(await c.over(), { status: 0, err: HELD }, "its end");
  }));

for (const [what, status] of [["TERM", "SIGTERM"], ["the end of stdin", 0]] as const) {
  Deno.test(`acp: a client that has stopped reading in a flood keeps chord from nothing: ${what} ends it`, () =>
    inPlace({ FLOOD: "1" }, async (p) => {
      const c = await flooded(p), pid = await running(p), from = Date.now();
      if (status === 0) await c.ends(); else c.child.kill(status);
      const its = await c.child.status;
      const ms = Date.now() - from;
      same([its.signal ?? its.code, await alive(p, pid)], [status, false], "the end");
      if (ms > 1500) throw new Error(`${ms} ms`);
      await c.until(null);
      same((await c.over()).err, HELD, "stderr");
    }));
}

Deno.test("acp ends with 1 and a word on stderr when the reader of its named pipe leaves while it is full", () =>
  inPlace({ FLOOD: "1" }, async (p) => {
    await Deno.writeTextFile(`${p.work}/in`, opened(p.work));
    await Deno.writeTextFile(`${p.work}/prompt`, prompted);
    const its = await shell(p, "> f", "mkfifo f; sleep 1 < f & (cat in; sleep 0.4; cat prompt; sleep 2) |");
    same([its.status, its.err], [1, HELD + "chord: the connection closed: FileSystemException: writeFrom failed, path = '' (OS Error: Broken pipe, errno = 32)\n"], "the run");
    same(await alive(p, await p.pid()), false, "the agent lives");
  }));

Deno.test("acp: a deaf agent is killed and its client's last answers are there long before", () =>
  inPlace({ DEAF: "1" }, async (p) => {
    const c = client(p);
    await c.says(opened(p.work));
    await c.until('"id":2,"result"');
    await c.says(prompted);
    await c.until('"id":3,"result"');
    const pid = await running(p), from = Date.now();
    await c.ends();
    same(await c.over(), { status: 0, err: HELD }, "its end");
    const ms = Date.now() - from;
    await c.until(null);
    same([await alive(p, pid), ms > 3500 && ms < 5500], [false, true], `after ${ms} ms`);
  }));

Deno.test("acp in a terminal says what it is, and Ctrl-D leaves", () =>
  inPlace({}, async (p) => {
    // Beside the home: neither is chord's to change.
    const own = p.at.replace(/([^/]+)$/, "typed.$1");
    await Deno.writeTextFile(`${own}.sh`, p.line("", "", build()));
    await Deno.writeTextFile(own, `set timeout 5\nspawn -noecho /bin/sh -c [read [open "${own}.sh"]] "${chord()}" acp mine --agent-command "${p.at}/agent"\nexpect "opens a window."\nsend "\\004"\nexpect eof\nputs [lindex [wait] 3]\n`);
    const { stdout } = await p.started(new Deno.Command("/usr/bin/expect", { args: ["-N", "-n", "-f", own], cwd: p.work, env: p.env, clearEnv: true, stdin: "null", stdout: "piped", stderr: "null" }).spawn(), LIMIT_MS).output();
    const said = new TextDecoder().decode(stdout).replaceAll("\r", "").replaceAll("^D\b\b", "").trim().split("\n");
    same(said, ["chord: acp serves ACP on stdin and stdout, for a client that starts it.", "chord: nothing to press here. Ctrl-D or Ctrl-C leaves; `chord` opens a window.", "0"], "the terminal");
  }));
