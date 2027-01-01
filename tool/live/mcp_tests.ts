// The built `chord mcp` as Claude Code or Codex starts it, on two pipes: what its client hears of the agents it opens, and that none of them outlives it.
//   deno test -A tool/live/mcp_tests.ts -- DIR
// DIR/bin/ours is a `fake.main` that builds.ts names; each start is behind the wall, by walled.ts (AGENTS.md).
// Its agent is a program of sh that does what the prompt says, and all of it is in a folder of the test's own. A call waits for WAIT_MS instead of 50 s.
import { approved, folder, named, run as inHome } from "./walled.ts";
const chord = () => named(`${Deno.args[0]}/bin/ours`, "ours"), build = () => approved(`${Deno.args[0]}/bin/ours`, "ours");
const WAIT_MS = 1500, LIMIT_MS = 20_000, GONE_MS = 5_000;

// SLOW answers after the wait, ASK wants a permission first, HANG never ends its turn. LOG has what it was asked for by name alone: a line of chord's may hold a key.
const agent = String.raw`#!/bin/sh
echo $$ >> "$LOG.pid"
says() { printf '%s\n' "$1"; }
chunk() { says '{"jsonrpc":"2.0","method":"session/update","params":{"sessionId":"s","update":{"sessionUpdate":"agent_message_chunk","content":{"type":"text","text":"'"$1"'"}}}}'; }
ends() { says '{"jsonrpc":"2.0","id":'"$1"',"result":{"stopReason":"end_turn"}}'; }
echo "depth $CHORD_MCP_DEPTH" >> "$LOG"
while read -r line; do
  id=${"$"}{line#*'"id":'}; id=${"$"}{id%%[!0-9]*}
  case $line in
    *'"method":"initialize"'*) says '{"jsonrpc":"2.0","id":'"$id"',"result":{"protocolVersion":1}}';;
    *'"method":"session/new"'*) says '{"jsonrpc":"2.0","id":'"$id"',"result":{"sessionId":"s","modes":{"currentModeId":"ask","availableModes":[{"id":"ask","name":"Ask"},{"id":"full","name":"Full"}]}}}';;
    *'"method":"session/set_mode"'*) echo set_mode >> "$LOG"; says '{"jsonrpc":"2.0","id":'"$id"',"error":{"code":-32000,"message":"Not here"}}';;
    *'"method":"session/prompt"'*)
      turn=$id
      echo prompt >> "$LOG"
      case $line in
        *SLOW*) sleep 3; chunk slow; ends $turn;;
        *HANG*) ;;
        *ASK*) says '{"jsonrpc":"2.0","id":77,"method":"session/request_permission","params":{"sessionId":"s","toolCall":{"toolCallId":"c","title":"Run it","rawInput":{"command":"npm test"}},"options":[{"optionId":"y","name":"Yes","kind":"allow_once"},{"optionId":"n","name":"No","kind":"reject_once"}]}}';;
        *) chunk hi; ends $turn;;
      esac;;
    *'"id":77'*) case $line in *'"optionId":"y"'*) chunk yes;; *) chunk no;; esac; ends $turn;;
  esac
done
`;

const line = (id: number | undefined, method: string, params: unknown) => JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n";
const hello = (can: unknown) => line(0, "initialize", { protocolVersion: "2025-11-25", capabilities: can, clientInfo: { name: "test", version: "1" } }) + line(undefined, "notifications/initialized", {});
const call = (id: number, name: string, args: unknown) => line(id, "tools/call", { name, arguments: args });
const opens = (id: number, prompt: string, more = {}) => call(id, "open_agent", { agent: "codex", name: "scout", prompt, ...more });
const same = (a: unknown, b: unknown, of: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${of}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`); };
// deno-lint-ignore no-explicit-any
type Any = any;
type Client = ReturnType<typeof client>;
type Place = { at: string; log: () => Promise<string>; pids: () => Promise<number[]> };

/** Whether the agent of this place, or a chord that has it, runs under `pid`. Only looked at, and by its own path, as the number may be another's by now. */
async function alive(p: Place, pid: number) {
  const { code, stdout, stderr } = await new Deno.Command("/bin/ps", { args: ["-ww", "-o", "command=", "-p", String(pid)], clearEnv: true }).output();
  if (code > 1 || stderr.length) throw new Error(`ps: ${code}, ${new TextDecoder().decode(stderr)}`);
  return new TextDecoder().decode(stdout).includes(`${p.at}/agent`);
}

// All but the end of a line and a tab, and those that are not seen or turn the order of a text.
// deno-lint-ignore no-control-regex
const CONTROLS = /[\0-\x08\x0b-\x1f\x7f-\x9f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/;

/** Whether that is over within `ms`. */
async function within(ms: number, what: Promise<unknown>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<boolean>((done) => timer = setTimeout(() => done(false), ms));
  try { return await Promise.race([what.then(() => true), late]); } finally { clearTimeout(timer); }
}

/** A client that writes lines and waits for the answers to them. `kill` ends the chord that outlives `child`, which may be a shell that only waits for it. */
function client(child: Deno.ChildProcess, kill: () => Promise<void>) {
  const w = child.stdin.getWriter(), r = child.stdout.pipeThrough(new TextDecoderStream()).getReader(), came: Any[] = [], err = new Response(child.stderr).text();
  let part = "", over = false, held = false, fault = "", closing: Promise<void> | undefined, tell = () => {}, news = new Promise<void>((done) => tell = done);
  // Read to its end whatever the test does meanwhile.
  const read = (async () => {
    for (;;) {
      const { value, done } = await r.read();
      if (done) break;
      const lines = (part + value).split("\n");
      part = lines.pop()!;
      for (const l of lines) try { came.push(JSON.parse(l)); } catch { fault = "stdout has a line that is not JSON"; }
      tell();
      news = new Promise((done) => tell = done);
    }
    over = true;
    tell();
  })();
  const ends = () => closing ??= w.close().catch(() => {});
  // Once the child is gone, by itself or killed for its time, chord has the end of its stdin and a while to go; then it is killed, and what still holds its output is left to be found by walled.ts.
  const gone = child.status.then(async () => {
    ends();
    const all = Promise.all([read, err]);
    if (await within(GONE_MS, all)) return;
    await kill();
    held = !await within(GONE_MS, all);
    if (held) await r.cancel();
  });
  const until = async (is: (m: Any) => boolean) => {
    for (;;) {
      const it = came.find(is), next = news;
      if (it) return it;
      if (fault) throw new Error(fault);
      if (over) throw new Error(`chord has ended, and said ${JSON.stringify(came)}`);
      await next;
    }
  };
  return {
    child,
    says: (text: string) => w.write(new TextEncoder().encode(text)),
    ends,
    /** What the answer to a call holds, and whether it is an error. */
    answer: async (id: number) => { const { result } = await until((m) => m.id === id && !m.method); return { ...result.structuredContent, failed: result.isError === true }; },
    asked: () => until((m) => m.method === "elicitation/create"),
    has: (id: number) => came.some((m) => m.id === id && !m.method),
    /** However the test went: the client goes, and the wait for chord has an end, as what is not over after LIMIT_MS is killed. */
    leaves: () => { ends(); return gone; },
    /** How it ended. What came last is a whole line, and stderr has nothing that a terminal obeys: that it has is said, and not what. */
    over: async () => {
      await gone;
      if (held) throw new Error("something still holds the output of chord");
      if (fault) throw new Error(fault);
      if (part) throw new Error(`stdout ends within a line, after ${part.length} characters of it`);
      if (CONTROLS.test(await err)) throw new Error("stderr has a control character");
      const { code, signal } = await child.status;
      return { status: signal ?? code };
    },
  };
}

/** One `chord mcp` with a client that said hello, started by a shell called `above mcp` where that is named. When `body` is over the client goes, chord ends with `status`, and no agent is left. */
const served = (body: (c: Client, p: Place) => Promise<void>, can: unknown = {}, more: Record<string, string> = {}, status: number | string = 0, above = "") => folder((root) => inHome(root, async (its) => {
  const at = its.at, log = `${at}/log`, beside = `${root}/above`;
  await Deno.writeTextFile(`${at}/agent`, agent, { mode: 0o755 });
  await Deno.writeTextFile(log, "");
  await Deno.writeTextFile(`${log}.pid`, "");
  const p = { at, log: () => Deno.readTextFile(log), pids: async () => (await Deno.readTextFile(`${log}.pid`)).split("\n").filter(Boolean).map(Number) };
  // That shell and its script are beside the home, whose user cannot write them: on Linux it runs as who starts the test. What it starts and waits for becomes
  // chord, which is checked and walled as any other, and keeps its number.
  if (above) {
    await Deno.mkdir(beside, { mode: 0o700 });
    await Deno.symlink("/bin/sh", `${beside}/${above}`);
    await Deno.writeTextFile(`${beside}/pid`, "");
  }
  const start = its.line("", "", build()), quoted = (s: string) => `'${s.replaceAll("'", "'\\''")}'`;
  // By a number of its own, as a shell gives what it does not wait for at once no stdin.
  if (above) await Deno.writeTextFile(`${beside}/mcp`, `exec 3<&0\ncd ${quoted(`${at}/work`)} || exit 1\n/bin/sh -c ${quoted(start)} "$@" <&3 3<&- &\necho $! > ${quoted(`${beside}/pid`)}\nexec 3<&- </dev/null\nwait $!\nexit $?\n`);
  const kill = async () => {
    const pid = above ? Number(await Deno.readTextFile(`${beside}/pid`)) : 0;
    if (pid > 1 && await alive(p, pid)) try { Deno.kill(pid, "SIGKILL"); } catch (e) { if (!(e instanceof Deno.errors.NotFound)) throw e; }
  };
  const c = client(its.started(new Deno.Command(above ? `${beside}/${above}` : "/bin/sh", { args: [...above ? ["mcp"] : ["-c", start], chord(), "mcp", "--agent-command", `${at}/agent`, "--wait-ms", String(WAIT_MS)], cwd: above ? beside : `${at}/work`, env: { ...its.env, LOG: log, ...more }, clearEnv: true, stdin: "piped", stdout: "piped", stderr: "piped" }).spawn(), LIMIT_MS), kill);
  try {
    await c.says(hello(can));
    await body(c, p);
    if (status === 0) c.ends();
    same((await c.over()).status, status, "the status");
  } finally { await c.leaves(); }
  for (const pid of await p.pids()) same(await alive(p, pid), false, `the agent ${pid} lives`);
}));
const replies = (a: Any) => (a.replies ?? []).map((r: Any) => r.text);
/** What read_reply has of scout once its turn is over, asked from call `id` on. */
const settled = async (c: Client, id: number) => { for (;; id++) { await c.says(call(id, "read_reply", { to: "scout" })); const its = await c.answer(id); if (its.state !== "working") return its; } };

Deno.test("mcp: an agent is opened, hears a second message, is listed and closed", () =>
  served(async (c, p) => {
    await c.says(opens(1, "go"));
    const first = await c.answer(1);
    same([first.name, first.state, replies(first), first.failed], ["scout", "idle", ["hi"], false], "the opening");
    await c.says(call(2, "send_message", { to: first.id, text: "again" }));
    same(replies(await c.answer(2)), ["hi"], "the message");
    await c.says(call(3, "list_sessions", {}));
    same((await c.answer(3)).sessions.map((s: Any) => [s.name, s.runtime, s.unread]), [["scout", "codex", 0]], "the list");
    const [pid] = await p.pids();
    same(await alive(p, pid), true, "the agent runs");
    await c.says(call(4, "close_agent", { to: "scout" }));
    same((await c.answer(4)).closed, "scout", "the close");
    same((await p.log()).startsWith("depth 1\n"), true, "what the agent knows");
  }));

Deno.test("mcp: a turn past the wait goes on, and read_reply has its reply", () =>
  served(async (c) => {
    await c.says(opens(1, "SLOW"));
    const early = await c.answer(1);
    same([early.state, replies(early)], ["working", []], "the opening");
    same(replies(await settled(c, 2)), ["slow"], "the reply");
  }));

Deno.test("mcp: a call that is taken back has no answer, and its reply is there for read_reply", () =>
  served(async (c) => {
    await c.says(opens(1, "SLOW"));
    await c.says(line(undefined, "notifications/cancelled", { requestId: 1 }));
    same(replies(await settled(c, 2)), ["slow"], "the reply");
    same(c.has(1), false, "an answer to the first call");
  }));

for (const [name, reply, refused] of [["Yes", "yes", undefined], ["No", "no", ['the person answered "No"']]] as const) {
  Deno.test(`mcp: the person is asked through the client, and ${name} reaches the agent`, () =>
    served(async (c) => {
      await c.says(opens(1, "ASK"));
      const { id, params } = await c.asked();
      same([params.message.includes("Run it\ncommand: npm test"), params.requestedSchema.properties.answer.enum], [true, ["Yes", "No"]], "the question");
      // The wait stands still meanwhile.
      await new Promise((done) => setTimeout(done, 2 * WAIT_MS));
      await c.says(JSON.stringify({ jsonrpc: "2.0", id, result: { action: "accept", content: { answer: name } } }) + "\n");
      const its = await c.answer(1);
      same([replies(its), its.refused?.map((r: Any) => r.why)], [[reply], refused], "the answer");
    }, { elicitation: {} }));
}

Deno.test("mcp: a client that cannot ask has the agent refused, and hears why", () =>
  served(async (c) => {
    await c.says(opens(1, "ASK"));
    const its = await c.answer(1);
    same([replies(its), its.refused], [["no"], [{ asked: "Run it", why: "this client cannot ask the person" }]], "the answer");
  }));

Deno.test("mcp: an agent that refuses the mode of the call never has the prompt", () =>
  served(async (c, p) => {
    await c.says(opens(1, "go", { mode: "full" }));
    same((await c.answer(1)).failed, true, "the opening");
    const log = await p.log();
    same([log.includes("set_mode\n"), log.includes("prompt\n")], [true, false], "what the agent hears");
  }));

const BELOW = "This chord mcp was started by an agent that chord mcp opened, so it opens no agents.";
Deno.test("mcp: one with the variable of another opens nothing and serves the rest", () =>
  served(async (c, p) => {
    await c.says(opens(1, "go") + call(2, "list_sessions", {}));
    const its = await c.answer(1);
    same([its.failed, its.error.startsWith(BELOW), (await c.answer(2)).sessions], [true, true, []], "the answers");
    same(await p.pids(), [], "the agents");
  }, {}, { CHORD_MCP_DEPTH: "1" }));

for (const [above, is] of [["chord-above", true], ["above", false]] as const) {
  Deno.test(`mcp: without the variable, one whose parent is called "${above} mcp" ${is ? "opens nothing" : "opens an agent"}`, () =>
    served(async (c, p) => {
      await c.says(opens(1, "go"));
      const its = await c.answer(1);
      same([its.failed, its.error?.startsWith(BELOW) ?? false, (await p.pids()).length], is ? [true, true, 0] : [false, false, 1], "the answer and the agents");
    }, {}, {}, 0, above));
}

Deno.test("mcp: a client that goes while a turn runs leaves no agent, and chord ends well", () =>
  served(async (c, p) => {
    await c.says(opens(1, "HANG"));
    same((await c.answer(1)).state, "working", "the opening");
    const [pid] = await p.pids();
    same(await alive(p, pid), true, "the agent runs");
  }));

Deno.test("mcp: at a signal a call that waits has its answer, and no agent is left", () =>
  served(async (c, p) => {
    await c.says(opens(1, "HANG"));
    await c.answer(1);
    await c.says(call(2, "read_reply", { to: "scout" }) + call(3, "list_sessions", {}));
    await c.answer(3);
    same((await p.pids()).length, 1, "the agents");
    c.child.kill("SIGTERM");
    const its = await c.answer(2);
    same([its.failed, its.error], [true, "scout was closed while this call waited"], "the answer");
  }, {}, {}, "SIGTERM"));
