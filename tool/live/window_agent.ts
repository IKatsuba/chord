// An agent with nothing behind it, for leaving.ts and crash.ts; every agent of a window is one of these.   deno run ... window_agent.ts HOME
// What it does is the prompt:
//   say WORDS     answers so
//   fill N WORDS  answers with N paragraphs, then so
//   run GAP [W]   goes on, `w1 w2 w3 …`, a word every GAP ms, till it is cancelled; W is said in place of `w`; each tenth is noted once it is out
//   words N GAP   says the N words of words.ts, one every GAP ms, and LAST, notes when each was said and ends its turn; with GAP 0 without a pause, fifty to a paragraph, and notes only the first and LAST. Their times are those of the wall clock as it stood right before the first; `drift` is how much it had moved right after LAST, in ms, below 0 if back
//   flow GAP MS   waits for HOME/flow, then goes on so for so long, notes `flowed`, and ends its turn
//   ask MS        asks for a permission after so long and waits
//   call N GAP TOOL JSON   calls that tool of chord's own server N times, each GAP ms after the answer to the one before, and ends its turn; `%` in the JSON is the number of the call
//   busy MS TOOL JSON      waits for HOME/go, then calls it without a pause for so long. Both leave one line with what the calls took, and no more: neither chord's key nor
//                          any word of the server or of an exception. The first call that fails ends them; of it stands only which check it was, and a number of the protocol where there is one.
//                          THE TOOL MAY START AGENTS: only a build that builds.ts names may be asked to
//   watch N GAP WORD       as `call`, of the tool monitor: `WORD` is one of commands.ts, the only commands there are; no other text goes out as one, by `call` and `busy` neither
//   crew NAME     makes the calls that HOME/crew.json has under that name, one after another, and then does its `then`, all in one turn: {NAME: {calls: [[TOOL, ARGUMENTS], ...], then: PROMPT}}; `when: [TOOL, ARGUMENTS]` beside
//                 them is one call more, made once HOME/go is there, while `then` goes on. THE TOOL MAY
//                 START AGENTS: window.ts writes such a file only for a run behind the wall, on a build that is named for it
//   aside WORD    ends its turn, and 100 ms later calls monitor for that word once, `WORD 1`: what the monitor says then finds no turn to wait for
//   deaf          ends no more by itself, by the end of its input or by TERM, nor does a process it starts then
// It takes MCP servers over HTTP only where HOME/serves is there as it starts. What chord puts ahead of a prompt, `<message from="chord">`, is left off it. So is the part that a run of a team puts ahead of a job; and the job itself may then be a message, whose text is taken.
// HOME/log has a line for each thing that it did, with its pid and when; of `initialize` and what begins a session also when it came and when the answer was out, and of its start when its program began. One that starts while HOME/slow is there never answers `initialize`. After five minutes it is gone, whatever it was told, and so is what it started.
import { allowed } from "./monitors.ts";
import { LAST, word } from "./words.ts";
import { ahead } from "./clock.ts";
const home = Deno.args[0], enc = new TextEncoder();
const note = (o: object) => Deno.writeTextFileSync(`${home}/log`, JSON.stringify({ pid: Deno.pid, at: Date.now(), ...o }) + "\n", { append: true });
const out = (o: object) => { const all = enc.encode(JSON.stringify({ jsonrpc: "2.0", ...o }) + "\n"); for (let at = 0; at < all.length;) at += Deno.stdout.writeSync(all.subarray(at)); };
const says = (sessionId: string, text: string) => out({ method: "session/update", params: { sessionId, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } } } });
const there = (f: string) => { try { Deno.statSync(`${home}/${f}`); return true; } catch { return false; } };
setTimeout(() => Deno.exit(7), 300_000);
/** It never answers `initialize`: known from its start, and before anybody hears of that, so that those started later do. */
const isSlow = there("slow"), serves = there("serves");
note({ started: true, slow: isSlow, came: performance.timeOrigin });
/** chord's own server, as each session was given it. The key stays here, in memory. */
const servers = new Map<string, { url: string; headers: Record<string, string>; id?: string }>();
/** Milliseconds of the wall clock with their fractions: what two processes here say can be compared. */
const now = () => performance.timeOrigin + performance.now();
/** A fault by the check that found it. Nothing of what was answered is in it. */
class Fault extends Error {}
const number = (n: unknown) => typeof n === "number" && Number.isFinite(n) ? ` ${n}` : "";
/** Sends one message; of a request the answer with its id, else a fault. */
async function post(to: { url: string; headers: Record<string, string>; id?: string }, body: { id?: number; method: string; params?: object }) {
  const answer = await fetch(to.url, { method: "POST", headers: { ...to.headers, "content-type": "application/json", accept: "application/json, text/event-stream", ...(to.id ? { "mcp-session-id": to.id, "mcp-protocol-version": "2025-06-18" } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", ...body }) });
  const text = await answer.text();
  if (answer.status !== (body.id === undefined ? 202 : 200)) throw new Fault(`http${number(answer.status)}`);
  if (body.id === undefined) return;
  let m: { id?: unknown; error?: { code?: unknown }; result?: { protocolVersion?: unknown; content?: unknown[]; isError?: boolean } } | undefined;
  try { m = JSON.parse(answer.headers.get("content-type")?.startsWith("text/event-stream") ? text.split("\n").filter((l) => l.startsWith("data: ")).map((l) => l.slice(6)).findLast((l) => l.trim())! : text); } catch { throw new Fault("no JSON"); }
  if (m?.id !== body.id) throw new Fault("another id");
  if (m.error) throw new Fault(`rpc${number(m.error.code)}`);
  if (!m.result) throw new Fault("no result");
  if (body.method === "initialize") {
    const id = answer.headers.get("mcp-session-id");
    if (!id || typeof m.result.protocolVersion !== "string") throw new Fault("no session");
    to.id = id;
  }
  return m.result;
}
/** The calls, one after another. What is timed is the request to its answer, read whole. */
async function calls(session: string, tool: string, json: string, goes: (n: number) => boolean, gap = 0) {
  const to = servers.get(session), took: number[] = [], sent: number[] = [];
  let failed = "", size = 0, first = 0, from = 0, till = 0;
  try {
    if (!to) throw new Fault("no server");
    if (!to.id) {
      const from = performance.now();
      await post(to, { id: 0, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "crew", version: "0" } } });
      await post(to, { method: "notifications/initialized" });
      first = performance.now() - from;
    }
    for (let n = 0; goes(n); n++) {
      const asked = JSON.parse(json.replaceAll("%", `${n + 1}`)), args = allowed(tool, asked);
      if (!args) { Deno.writeTextFileSync(`${home}/refused`, `agent: a call of ${tool} that is none of commands.ts\n`, { append: true }); throw new Fault("none of commands.ts"); }
      if (tool === "monitor") note({ runs: asked.run });
      const at = performance.now();
      if (!n) from = now();
      if (gap) sent.push(now());
      const result = (await post(to, { id: n + 1, method: "tools/call", params: { name: tool, arguments: args } }))!;
      took.push(performance.now() - at);
      till = now();
      if (result.isError || !result.content?.length) throw new Fault("the tool refused");
      if (tool === "monitor") note({ call: tool, args: { run: asked.run } });
      size = JSON.stringify(result).length;
      if (gap) await new Promise((r) => setTimeout(r, gap));
    }
  } catch (e) { failed = e instanceof Fault ? e.message : "exception"; }
  const s = took.toSorted((a, b) => a - b);
  note({ called: tool, in: session, count: took.length, middle: s[s.length >> 1] ?? 0, most: s.at(-1) ?? 0, first, size, failed, from, till, sent });
}
let made = 0, isDeaf = false, turn: { id: unknown; timer?: ReturnType<typeof setInterval> } | undefined, said = 0;
const over = (stopReason = "end_turn") => { clearInterval(turn?.timer); if (turn) out({ id: turn.id, result: { stopReason } }); turn = undefined; };
const words = "Look at `lib/session/record.dart` and say how a line is read. ".repeat(4);
function take(m: { id?: unknown; method?: string; result?: { outcome?: { outcome?: string } }; params?: { sessionId: string; prompt: { text?: string }[]; mcpServers?: { name: string; url?: string; headers?: { name: string; value: string }[] }[] } }) {
  if (m.method === "session/cancel") return over("cancelled");
  if (m.id === "asks") return note({ answered: m.result?.outcome?.outcome ?? "nothing" });
  if (m.id === undefined || !m.method) return;
  const session = m.params?.sessionId ?? "", came = now(), timed = () => note({ method: m.method, came, done: now() });
  if (m.method === "initialize") {
    if (isSlow) return;
    out({ id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {}, fork: {} }, ...(serves ? { mcpCapabilities: { http: true } } : {}) }, agentInfo: { name: "crew", version: "0" } } });
    timed();
  } else if (m.method === "session/new" || m.method === "session/fork") {
    const sessionId = `s${Deno.pid}-${++made}`;
    const own = m.params?.mcpServers?.findLast((s) => /^chord(-\d+)?$/.test(s.name) && /^http:\/\/127\.0\.0\.1:\d+\/mcp$/.test(s.url ?? ""));
    if (own) servers.set(sessionId, { url: own.url!, headers: Object.fromEntries((own.headers ?? []).map((h) => [h.name, h.value])) });
    note({ session: sessionId, ...(m.method === "session/fork" ? { of: session } : {}) });
    out({ id: m.id, result: { sessionId } });
    timed();
  } else if (m.method === "session/load" || m.method === "session/resume") { note({ session, again: true }); out({ id: m.id, result: {} }); }
  else if (m.method === "session/prompt") {
    const text = m.params!.prompt.map((p) => p.text ?? "").join("").replace(/^<team name="[^"]*" role="(?:lead|member)"(?: member="[^"]*")?>\n[^]*?\n<\/team>\n([^]*)$/, (_, job) => job.trim().replace(/^<message from="[^"]*">\n([^]*)\n<\/message>$/, "$1")).replace(/^(?:<message from="chord">\n[^]*?\n<\/message>\n\n)+(?=\S)/, "").trim();
    note({ prompt: text, in: session, ...(text.startsWith("<message ") ? { exact: now() } : {}) });
    turn = { id: m.id };
    act(session, text);
  } else out({ id: m.id, error: { code: -32601, message: "no" } });
}
/** What a prompt says, in the turn that it began. */
function act(session: string, text: string) {
  if (!turn) return;
  const [what, ...rest] = text.split(" ");
  if (what === "say") { says(session, rest.join(" ")); over(); }
  else if (what === "fill") { says(session, Array.from({ length: +rest[0] }, (_, i) => `## Part ${i + 1}\n\n${words}\n\n- one\n- two\n\n`).join("") + rest.slice(1).join(" ")); over(); }
  else if (what === "run") turn.timer = setInterval(() => { says(session, `${rest[1] ?? "w"}${++said} `); if (said === 1) note({ spoke: true, in: session }); if (said % 10 === 0) note({ words: said, in: session }); }, +rest[0]);
  else if (what === "words") {
    const is = turn, many = +rest[0], gap = +rest[1], sent: number[] = [];
    let i = 0;
    const began = ahead(), one = () => {
      if (gap || !i || i === many) sent.push(now() + began);
      if (i < many) return says(session, `${word(i)}${!gap && i % 50 === 49 ? "\n\n" : " "}`), void i++;
      says(session, LAST); const at = Date.now(); over(); note({ flowed: true, at, in: session, sent, drift: ahead() - began });
    };
    if (gap) is.timer = setInterval(one, gap); else while (turn === is) one();
  }
  else if (what === "flow") (async () => { while (!there("flow")) await new Promise((r) => setTimeout(r, 2)); const id = turn!; note({ flowing: true, in: session }); id.timer = setInterval(() => says(session, `w${++said} `), +rest[0]); setTimeout(() => { note({ flowed: true, in: session }); if (turn === id) over(); }, +rest[1]); })();
  else if (what === "call") calls(session, rest[2], rest.slice(3).join(" "), (n) => n < +rest[0], +rest[1]).then(() => over());
  else if (what === "crew") {
    const is = turn, { calls: all, then, when } = JSON.parse(Deno.readTextFileSync(`${home}/crew.json`))[rest[0]] as { calls: [string, object][]; then: string; when?: [string, object] };
    (async () => { for (const [tool, args] of all) await calls(session, tool, JSON.stringify(args), (n) => n < 1); if (turn === is) act(session, then); if (when) { while (!there("go")) await new Promise((r) => setTimeout(r, 2)); await calls(session, when[0], JSON.stringify(when[1]), (n) => n < 1); } })();
  }
  else if (what === "watch") calls(session, "monitor", JSON.stringify({ run: rest[2], description: `${rest[2]} %` }), (n) => n < +rest[0], +rest[1]).then(() => over());
  else if (what === "aside") { over(); setTimeout(() => calls(session, "monitor", JSON.stringify({ run: rest[0], description: `${rest[0]} %` }), (n) => n < 1), 100); }
  else if (what === "busy") (async () => { while (!there("go")) await new Promise((r) => setTimeout(r, 2)); const till = performance.now() + +rest[0]; await calls(session, rest[1], rest.slice(2).join(" "), () => performance.now() < till); over(); })();
  else if (what === "ask") setTimeout(() => { note({ asked: true }); out({ id: "asks", method: "session/request_permission", params: { sessionId: session, toolCall: { toolCallId: "t1", title: "make it so", kind: "execute", status: "pending" }, options: [{ optionId: "yes", name: "Yes", kind: "allow_once" }, { optionId: "no", name: "No", kind: "reject_once" }] } }); }, +rest[0]);
  else if (what === "deaf") {
    isDeaf = true;
    Deno.addSignalListener("SIGTERM", () => note({ term: true }));
    const child = new Deno.Command("/bin/sh", { args: ["-c", "trap '' TERM HUP INT; exec /bin/sleep 300"], clearEnv: true, stdin: "null", stdout: "null", stderr: "null" }).spawn();
    child.unref();
    note({ child: child.pid });
    says(session, "Deaf."); over();
  } else over();
}
let rest = "";
for await (const piece of Deno.stdin.readable.pipeThrough(new TextDecoderStream())) {
  const all = (rest + piece).split("\n");
  rest = all.pop()!;
  for (const line of all) if (line.trim()) take(JSON.parse(line));
}
note({ closed: true, said });
if (!isDeaf) Deno.exit(0);
