// The scripted agent of the scenes: one runs for each agent of the window, all with the same HOW, and LOG has the lines of all, each with the session it is of. It starts none of the MCP servers it is given: LOG has them, but for the key of chord's own, which is in no file. Of them it calls chord's own alone, on this machine, by the word `call`.   deno run --allow-read --allow-write --allow-net=127.0.0.1 agent.ts LOG [HOW[+HOW...]]
// LOG gets each thing chord asks for, a line of JSON. HOW, by default steer+load+resume:
//   load  resume  images  what it says it can do    past:NAME  what session/load sends before its answer
//   steer  it says that it takes a prompt into a running turn    claude  it gives itself the name of Claude's adapter
//   How it takes one: refuses  never    fails  with an error    dies  it exits    slowly:MS  it answers after that long    mute  it says nothing of one it began
//   starts  with no turn running it begins one of its own, where the others say `promptRequired`
//   begins:KIND  with a turn running it says that it began one of its own, and asks KIND in it
//   soon  what it says to such a prompt comes together with its answer, in one write, else 80 ms after it
//   start:MS  it says nothing for that long at first    slownew:MS  session/new takes that long    first:WORD  what it does before it has answered session/new, as a word of a prompt
//   deaf  it does not end when it is told to    oncancel:WORDS  told to, it does these words of a prompt first, `_` between them, `cancelled` for the end; LOG then has the time of each line
//   model:ID  the model it is on, with the name `Model ID`; else opus, which has no price    slim  it reports no settings
//   keeps:VALUE  asked to go to that value, of its model, its effort or its mode, it answers and stays on what it was    keepsfrom:N  only from the Nth session on
//   slowend:MS  at the end of its stdin it goes on for that long; LOG has when that was over, `endedAt`
//   account:NAME[.MS]  it offers auth.status and answers with that of says.ts, after MS    accountfails  it answers with an error    mute-account  never
//   pushes:NAME[.MS]  auth/status_update MS after initialize    ways:NAME  the ways in of initialize
//   signin[:start|:once]  a prompt fails with -32000; `start`: session/new, load and resume do; `once`: only the first prompt    words:TEXT  what that error says
//   permission:VALUE  it has dimcode's option `permission`, on VALUE    id:TEXT  the id of its first session, %XX for what a word cannot hold
//   takes:http.sse.acp  the transports it takes past stdio, by default http and sse; `takes:none` for none
//   forks  it offers session/fork; the new session is ID-fN
//   later:N.MS  the Nth session and those after it are made so late    lost:N.TEXT  they fail with that error    gone:N  they exit in place of an answer
//   forkslow:MS  forkfails:TEXT  forkdies  how session/fork is answered
//   More words of a prompt:   title:TEXT  the session's title    moves:VALUE  its `permission` goes there by itself    askt:TITLE  it asks for a call of that title (`askts`: and goes on meanwhile)    cycle  a cycle of its own begins, after `end`    over  and ends    fail:TEXT  the prompt ends with that error
// A prompt is what it does, word by word; one that came into a turn is played in that turn, and a word it does not know is answered with `Heard: …`:
//   form:KIND  it asks for that form or link of says.ts and waits (`forms`: and goes on meanwhile)    formof:ID.KIND  a subagent asks (`formsof`)    formin:ID.KIND  under that call (`formsin`)
//   formtask:ID.KIND  a subagent asks under a call of its own
//   put:KIND  it puts that plan of says.ts under a call of its own (`puts`)    late:KIND  without the call    withdraw  it takes back what it asked last    delta:WORDS  more of the output of the call `runs`
//   far:TEXT  a prompt from elsewhere, as Claude's adapter tells of one    human  its turn ends
//   call:TOOL?KEY=VALUE&KEY=VALUE  it calls that tool of chord's own server and waits; `+` is a space. LOG has the answer. THE WORD STARTS OTHER AGENTS: open_agent, run_team, spawn_task and list_agents with a name; only guard.ts says that they are this one
//   calls:TOOL?…  the same, and it goes on meanwhile    giveup  it gives up the one call that is not answered yet, as a client does that was told to cancel; LOG has which, or that it was not one
//   A KEY that ends with `*` has TEXT*N, TEXT N times; one that ends with `:` has its value as JSON; the value id.NAME.N is the id that chord gave the Nth agent it opened by that name
//   With the HOW `codex` it has the name of Codex's adapter and tells of a call as that one does
//   cut:TOOL?KEY=VALUE  it tells of that call and that it was cut off before it ran, as Claude's adapter does when a steer interrupts several; the server hears nothing
// What another agent sent is played if it is words of a prompt alone, else repeated: `Heard: …`. What chord put ahead of a prompt is passed over.
//   listen  driven by a client of `chord acp`: it stays in its turn and does what comes in LOG.do.NAME, a line of JSON each, {words} or {call, args}, until `end` or a cancel; a call goes on meanwhile. `am:NAME` before it says who it is
//   With the HOW `listens` each line of LOG has `pid` and `am` as well, and there is one for what it asks    `same`  every session is s1    `nolist`  it sends no list of commands by itself
//   stays  from here on it heeds no cancel, no end of its stdin and no TERM, INT or HUP: LOG has each, `ignored`; only a KILL ends it, or its own 60 seconds. A minute after the end of stdin it exits in any case. LOG has `overstayed` then
//   sub:ID?state=STATE&title=TEXT&in=ID&cancel=yes  it tells of a subagent of its own, in the session or in that other subagent: running, asks, done, fails, cancelled, ended, unknown; `cancel=yes` that it can be stopped alone, `no` that it no longer can; what is left out is not told
//   does:ID?tools=N&say=TEXT  that subagent makes N calls and then says TEXT
//   With the HOW `stops:MS` a subagent told to stop has ended so long after, at once without it; `stops:never`: never
//   cue  cue:NAME  it waits until the shot says so, by the file LOG.cue or LOG.cue.NAME
//   With the HOW `scripted` LOG.script is a file of the run, {options, replies}: the settings it offers, each on its currentValue, and what it does for each text, by the whole of it or by its last paragraph, ahead of which chord may have put words of its own. For a text that is not in it, it says nothing, LOG has `unscripted`, and its turn stays open
//   says:TEXT  it says that, %XX for what a word cannot hold    play:NAME.FROM-TO  it sends these lines, from 1, of app/ui/play/NAME.jsonl as its own; a request in them waits for its answer
//   text:NAME  tool:NAME  think:WORDS  open:NAME  close:NAME  say  hold  end  die  refuse (the prompt, for want of a sign-in)  wait:MS  ask:KIND  asks:KIND (it goes on meanwhile)  list:NAME  used:USED/SIZE  cost:AMOUNT/CURRENCY[/USED/SIZE]  spent:IN/OUT/READ/WRITE/THOUGHT/TOTAL in the answer, `-` for one it leaves out  push:ACCOUNT  plan:N.DONE.GOING  askof:ID.CALL a subagent asks for its call
import { createHash } from "node:crypto";
import { allowed } from "./monitors.ts";
import { called, forms, puts } from "./forms.ts";
import { SECRET } from "./secret.ts";
import { accounts, asks, opens, pasts, plan, texts, tools, two, ways } from "./says.ts";
const [log, given = "steer+load+resume"] = Deno.args, enc = new TextEncoder(), how = given.split("+");
const does = (what: string) => how.find((h) => h.split(":")[0] === what);
const words = (what: string) => does(what)?.slice(what.length + 1).replaceAll("_", " ") ?? "";
let me: string | undefined;
const note = (o: unknown) => Deno.writeTextFileSync(log, JSON.stringify(how.includes("listens") ? { of: session, pid: Deno.pid, am: me, ...typeof o === "string" ? { is: o } : o as object } : typeof o !== "string" ? { of: session, ...o as object, ...(does("oncancel") ? { at: Date.now() } : {}) } : does("oncancel") ? { at: Date.now(), ...{ is: o } } : o) + "\n", { append: true });
const heard = () => { try { return Deno.readTextFileSync(log); } catch { return ""; } };
/** With `soon`, what is said while a prompt is steered, until it is written at once. */
let together: string | undefined;
const out = (m: object) => { const line = JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n"; if (together === undefined) Deno.stdout.writeSync(enc.encode(line)); else together += line; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let session = "s1", turn: number | undefined, epoch = 0, asked = 1000, said = 0;
const update = (u: object) => out({ method: "session/update", params: { sessionId: session, update: u } });
const say = (text: string) => update({ sessionUpdate: "agent_message_chunk", messageId: `m${++said}`, content: { type: "text", text } });
const c = (name: string, description: string, hint?: string) => ({ name, description, input: hint === undefined ? null : { hint } });
const lists: Record<string, unknown> = { none: [], few: [c("compact", "Free up context"), c("review", "Review a pull request", "[pr]")] };
/** `TEXT*N` is TEXT N times. */
const free = (s: string) => { const [, text, n] = s.match(/^(.*?)(?:\*(\d+))?$/)!; return decodeURIComponent(text.replaceAll("_", " ")).repeat(+(n ?? 1)); };
type Script = { options: { id: string; currentValue: string }[]; replies: Record<string, string> };
const script: Script | undefined = how.includes("scripted") ? JSON.parse(Deno.readTextFileSync(`${log}.script`)) : undefined;
const values: Record<string, string> = script ? Object.fromEntries(script.options.map((o) => [o.id, o.currentValue])) : { permission: words("permission").replaceAll(" ", "_"), mode: "default", model: "opus", effort: "high" };
const select = (id: string, name: string, category: string, options: [string, string][]) => ({ id, name, category, type: "select", currentValue: values[id], options: options.map(([value, name]) => ({ value, name })) });
if (does("model")) values.model = words("model").replaceAll(" ", "_");
const models = (): [string, string][] => does("model") ? [[words("model").replaceAll(" ", "_"), `Model ${words("model").replaceAll(" ", "_")}`], ["claude-sonnet-5-6", "Sonnet 5.6"], ["mystery", "Mystery"]] : [["opus", "Opus 5.6"], ["sonnet", "Sonnet 5.6"], ["haiku", "Haiku 5.5"]];
const options = () => script ? { configOptions: script.options.map((o) => ({ ...o, currentValue: values[o.id] })) } : how.includes("slim") ? {} : ({ configOptions: [
  select("mode", "Mode", "mode", [["default", "Default"], ["acceptEdits", "Accept Edits"], ["plan", "Plan"]]), select("model", "Model", "model", models()),
  select("effort", "Effort", "thought_level", [["low", "Low"], ["medium", "Medium"], ["high", "High"]]),
  ...(does("permission") ? [{ id: "permission", name: "Permission", type: "select", currentValue: values.permission, options: ["read-only", "workspace-write", "full-access"].map((value) => ({ value, name: value })) }] : []),
] });
const offer = (name: string) => update({ sessionUpdate: "available_commands_update", availableCommands: lists[name] });
const few = () => { if (!how.includes("nolist")) offer("few"); };
const answers = new Map<number, () => void>();
const end = (stopReason = "end_turn") => { const id = turn; if (id === undefined) return; turn = undefined; out({ id, result: { stopReason, ...(usage ? { usage } : {}) } }); usage = undefined; };
let usage: Record<string, number> | undefined, refused = false;
const signin = (id: unknown) => out({ id, error: { code: -32000, message: words("words") || "Authentication required" } });
const push = (name: string) => out({ method: "auth/status_update", params: accounts[name] });
const told = (asks: string, id: number) => { if (how.includes("listens")) note({ asks, id }); };
function ask(kind: string, title?: string) {
  const { call, options = two, meta } = title === undefined ? asks[kind]() : { call: { title, kind: "execute" } } as ReturnType<typeof asks[string]>, id = asked++, toolCall = { toolCallId: `call-${id}`, status: "pending", ...call };
  update({ sessionUpdate: "tool_call", ...toolCall });
  told("session/request_permission", id);
  out({ method: "session/request_permission", id, params: { sessionId: session, toolCall, options, ...(meta ? { _meta: meta } : {}) } });
  return new Promise<void>((r) => answers.set(id, () => { answers.delete(id); update({ sessionUpdate: "tool_call_update", toolCallId: toolCall.toolCallId, status: "completed" }); r(); }));
}
const known = /^(listen|am|sub|does|calls?|giveup|cut|hold|cue|forms?(?:of|in)?|formtask|puts?|late|withdraw|text|more|tool|think|open|close|say|wait|end|die|asks?|askts?|title|moves|cycle|over|fail|askof|says|play|list|plan|used|cost|spent|push|far|human)(:|$)/;
/** Asks `method` and waits for the answer, which is noted whole. */
let last = 0;
function want(method: string, params: object) {
  const id = last = asked++;
  told(method, id);
  out({ method, id, params });
  return new Promise<void>((r) => answers.set(id, () => { answers.delete(id); r(); }));
}
/** What a recorded agent of app/ui/play sent, as if this one did. Its session there is `s`. */
async function playOf(name: string, from: number, to: number) {
  const lines = Deno.readTextFileSync(`${import.meta.dirname}/../../app/ui/play/${name}.jsonl`).trimEnd().split("\n").slice(from - 1, to);
  if (lines.length !== to - from + 1) throw new Error(`${name} has no lines ${from} to ${to}`);
  for (const line of lines) {
    const { method, id, params } = JSON.parse(line), own = { ...params, sessionId: params?.sessionId === "s" ? session : params?.sessionId };
    if (!method) throw new Error(`${name}: an answer is no part of a play`);
    if (id === undefined) out({ method, params: own }); else await want(method, own);
  }
}
async function formOf(kind: string, sessionId = session, toolCallId?: string) {
  const own = called.test(kind) && toolCallId === undefined ? `ask-${++said}` : undefined, form = forms[kind]();
  if (own) update({ sessionUpdate: "tool_call", toolCallId: own, title: "Asking for your input", kind: "other", status: "pending" });
  await want("elicitation/create", { ...form, sessionId, ...(toolCallId ?? own ? { toolCallId: toolCallId ?? own } : {}) });
  if (own) update({ sessionUpdate: "tool_call_update", toolCallId: own, status: "completed", content: [{ type: "content", content: { type: "text", text: "What it says of the answer." } }] });
}
async function putOf(kind: string, announced = true) {
  const toolCallId = `plan-${++said}`;
  if (announced) update({ sessionUpdate: "tool_call", toolCallId, title: "Plan", kind: "switch_mode", status: "pending" });
  const { method, params } = puts[kind](toolCallId, session);
  await want(method, params);
  if (announced) update({ sessionUpdate: "tool_call_update", toolCallId, status: "completed" });
}
/** chord's own server, as each session was given it, and what a session of the protocol there is called. */
const own = new Map<string, { name: string; url: string; headers: Record<string, string>; id?: string }>();
type Given = { name: string; url?: string; headers?: { name: string; value: string }[] };
/** As LOG has them. The key goes into no file: one that finds it there has found a fault of chord's. */
const taken = (servers: Given[] = []) => {
  const chord = servers.findLast((s) => /^chord(-\d+)?$/.test(s.name) && /^http:\/\/127\.0\.0\.1:\d+\/mcp$/.test(s.url ?? "") && s.headers?.some((h) => h.name === "Authorization"));
  // The secret of a shot's settings is rightly given to an agent, and is no leak in LOG, where secret.ts looks for it.
  const told = JSON.parse(JSON.stringify(servers).replaceAll(SECRET, "THE SECRET")) as Given[];
  if (!chord) { own.delete(session); return told; }
  own.set(session, { name: chord.name, url: chord.url!, headers: Object.fromEntries(chord.headers!.map((h) => [h.name, h.value])) });
  // Its SHA-256 alone is written down, beside LOG: among.ts looks for a word with that sum in all that a run leaves.
  for (const h of chord.headers!) Deno.writeTextFileSync(`${log}.keys`, createHash("sha256").update(h.value.replace(/^Bearer /, "")).digest("hex") + "\n", { append: true });
  return told.map((s, i) => servers[i] === chord ? { ...s, headers: s.headers!.map((h) => ({ ...h, value: "THE KEY" })) } : s);
};
let calls = 0;
const ids = new Map<string, string[]>();
const argsOf = (query: string): Record<string, unknown> => Object.fromEntries([...new URLSearchParams(query)].map(([key, value]) => {
  if (key.endsWith("*")) return [key.slice(0, -1), free(value)];
  if (key.endsWith(":")) return [key.slice(0, -1), JSON.parse(value)];
  const [, name, n] = value.match(/^id\.(.+)\.(\d+)$/) ?? [];
  return [key, name ? ids.get(name)?.[+n - 1] ?? value : value];
}));
async function post(to: { url: string; headers: Record<string, string>; id?: string }, body: object) {
  const answer = await fetch(to.url, { method: "POST", headers: { ...to.headers, "content-type": "application/json", accept: "application/json, text/event-stream", ...(to.id ? { "mcp-session-id": to.id, "mcp-protocol-version": "2025-06-18" } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", ...body }) });
  to.id ??= answer.headers.get("mcp-session-id") ?? undefined;
  const text = await answer.text(), data = answer.headers.get("content-type")?.startsWith("text/event-stream") ? text.split("\n").filter((l) => l.startsWith("data: ")).map((l) => l.slice(6)).findLast((l) => l.trim()) : text;
  return data ? JSON.parse(data) : {};
}
/** The calls that are not answered yet, by the id of each. */
const waiting = new Map<number, { tool: string; args: object; end: () => void }>();
function giveup() {
  if (waiting.size !== 1) return note({ giveup: null, waiting: [...waiting.keys()] });
  const [[id, { tool, args, end }]] = waiting;
  note({ giveup: id, tool, args });
  end();
}
/** As Claude's adapter tells of a call of a server's tool. */
async function call(what: string) { const [tool, query = ""] = what.split(/\?(.*)/s); await callOf(tool, argsOf(query)); }
async function callOf(tool: string, asked: Record<string, unknown>) {
  // Whatever way a call came here, a command goes out only from the table: see ./commands.ts.
  const args = allowed(tool, asked);
  if (!args) { Deno.writeTextFileSync(log.replace(/[^/]*$/, "refused"), `agent: a call of ${tool} that is none of commands.ts\n`, { append: true }); return note({ call: tool, args: asked, none: "held back" }); }
  if (tool === "monitor" && asked.run !== undefined) note({ runs: asked.run });
  const to = own.get(session), id = ++calls, toolCallId = `c${id}-${Deno.pid}`;
  if (!to) { note({ call: tool, ...(how.includes("listens") ? { id } : {}), args, none: "no server of chord's" }); return say("No server."); }
  if (how.includes("codex")) update({ sessionUpdate: "tool_call", toolCallId, title: `mcp.${to.name}.${tool}`, kind: "execute", status: "in_progress", rawInput: { server: to.name, tool, arguments: args }, _meta: { is_mcp_tool_call: true } });
  else update({ sessionUpdate: "tool_call", toolCallId, title: `mcp__${to.name}__${tool}`, kind: "other", status: "pending", rawInput: args });
  let text = "", failed = false, more: { code?: number; broke?: true } = {};
  try {
    if (!to.id) { await post(to, { id: 0, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "shots", version: "0" } } }); await post(to, { method: "notifications/initialized" }); }
    const given_up = new Promise<never>((_, no) => waiting.set(id, { tool, args, end: () => { post(to, { method: "notifications/cancelled", params: { requestId: id, reason: "given up" } }).catch(() => {}); no(new Error("Given up.")); } }));
    given_up.catch(() => {});
    const { result, error } = await Promise.race([post(to, { id, method: "tools/call", params: { name: tool, arguments: args } }), given_up]);
    text = result?.content?.map((c: { text?: string }) => c.text ?? "").join("\n") ?? error?.message ?? "nothing", failed = !!error || result?.isError === true;
    // Who refused it: the protocol, by its code, or the tool itself.
    if (error?.code !== undefined) more = { code: error.code };
  } catch (e) { text = `${(e as Error).message}`, failed = true, more = { broke: true }; }
  waiting.delete(id);
  if ((tool === "open_agent" || tool === "run_team") && !failed) { const { id, name } = JSON.parse(text); ids.set(name, [...ids.get(name) ?? [], id]); }
  note({ call: tool, id, args: asked, answer: text, ...(failed ? { failed } : {}), ...more });
  update({ sessionUpdate: "tool_call_update", toolCallId, status: failed ? "failed" : "completed", content: [{ type: "content", content: { type: "text", text } }] });
}
/** What to play of a prompt: not what chord put ahead of it; of a message its text, if it is meant to be played. */
const meant = (text: string): { play?: string; heard?: string } => {
  // What a monitor printed is never played: of it the first line is said back.
  const printed = bare(text).match(/^<message from="[^"]*" monitor="[^"]*">\n([^\n]*)[^]*<\/message>$/)?.[1];
  if (printed !== undefined) return { heard: printed };
  const rest = bare(text).replace(/^(?:<message from="[^"]*"(?: monitor="[^"]*")?>\n[^]*?\n<\/message>\n\n)+(?=\S)/, ""), inner = rest.match(/^<message from="[^"]*">\n([^]*)\n<\/message>$/)?.[1];
  // Driven so, whatever chord says to it is words of prose, some of which would be words of a prompt: only one that is such words alone is played, or the part that says who it is.
  const driven = how.includes("listens"), who = driven ? (inner ?? rest).match(/(?:^|\s)(am:\S+ listen)\s*$/)?.[1] : undefined;
  return who ? { play: who } : !driven && inner === undefined || (inner ?? rest).split(/\s+/).every((w) => known.test(w)) ? { play: inner ?? rest } : { heard: inner ?? rest };
};
/** The next id of a session. Two agents that start at once, as those of teams do, each get their own: the file of an id can be made once. */
function free_id() {
  for (let n = heard().split('"new"').length;; n++) try { Deno.writeTextFileSync(`${log}.id.s${n}`, `${Deno.pid}`, { createNew: true }); return `s${n}`; } catch (e) { if (!(e instanceof Deno.errors.AlreadyExists)) throw e; }
}
/** Without a team's part, which goes ahead of all else (CHD-696), and without what the person's commands printed. */
const bare = (text: string) => text.replace(/^<team name="[^"]*" role="(?:lead|member)"(?: member="[^"]*")?>\n[^]*?\n<\/team>\n/, "").replace(/^[^]*<\/bash-(?:stderr|status)>\n\n/, "");
function askOf(sessionId: string, toolCallId: string) {
  const id = asked++;
  out({ method: "session/request_permission", id, params: { sessionId, toolCall: { toolCallId, title: "make it so", kind: "execute", status: "pending" }, options: two } });
  return new Promise<void>((r) => answers.set(id, () => { answers.delete(id); r(); }));
}
/** What it was told to do, line by line, once. */
let done = 0;
const orders = () => { try { return Deno.readTextFileSync(`${log}.do.${me!.replaceAll("/", ".")}`).split("\n").slice(0, -1); } catch (e) { if (e instanceof Deno.errors.NotFound) return []; throw e; } };
const order = (): { words?: string; call?: string; args?: Record<string, unknown> } | undefined => { const all = orders(); return done < all.length ? JSON.parse(all[done++]) : undefined; };
async function listen(mine: number) {
  if (me === undefined) throw new Error("it does not know who it is");
  note({ is: "listens" });
  while (epoch === mine && turn !== undefined) {
    const next = order();
    if (!next) await sleep(4);
    else if (next.call) callOf(next.call, next.args ?? {});
    else if (!await play(next.words!, mine)) break;
  }
  note({ is: "left" });
}
/** The subagents it told of by `sub`, each with the one it is in, and the states of one. */
const subs = new Map<string, string>(), states: Record<string, () => object> = { running: () => ({ state: "running" }), asks: () => ({ state: "requires_action" }), done: () => ({ state: "idle", stopReason: "end_turn" }), fails: () => ({ state: "idle", stopReason: "error", error: { code: 1, message: "The build fails." } }), cancelled: () => ({ state: "idle", stopReason: "cancelled" }), ended: () => ({ state: "idle" }), unknown: () => ({ state: "unknown" }) };
const tellsOf = (id: string, u: object) => out({ method: "session/update", params: { sessionId: subs.get(id) || session, update: { sessionUpdate: "subagent_update", sessionId: id, ...u } } });
let stays = false;
/** No agent outlives its chord and its driver for longer, whatever became of them. */
const limit = () => setTimeout(() => { note({ overstayed: true }); Deno.exit(7); }, 60000);
async function play(text: string, mine: number) {
  for (const word of text.split(/\s+/)) {
    if (epoch !== mine) return false;
    const is = word.split(":")[0], rest = word.slice(word.indexOf(":") + 1);
    if (is === "hold") return false;
    else if (is === "am") { me = rest; done = orders().length; }
    else if (is === "listen") { await listen(mine); return false; }
    else if (is === "call") await call(rest);
    else if (is === "calls") call(rest);
    else if (is === "giveup") giveup();
    else if (is === "cut") {
      const [tool, query = ""] = rest.split(/\?(.*)/s), toolCallId = `c${++calls}-${Deno.pid}`, claudeCode = { toolName: `mcp__chord__${tool}` };
      update({ sessionUpdate: "tool_call", toolCallId, title: claudeCode.toolName, kind: "other", status: "pending", rawInput: Object.fromEntries(new URLSearchParams(query)), _meta: { claudeCode } });
      update({ sessionUpdate: "tool_call_update", toolCallId, status: "failed", content: [{ type: "content", content: { type: "text", text: "[Request interrupted by user for tool use]" } }], _meta: { claudeCode: { ...claudeCode, nonExecutionKind: "interrupted" } } });
    }
    else if (is === "cue") while (true) { try { Deno.statSync(`${log}.cue${rest === "cue" ? "" : `.${rest}`}`); break; } catch { await sleep(4); } }
    else if (is === "sub") {
      const [id, query = ""] = rest.split(/\?(.*)/s), a = Object.fromEntries(new URLSearchParams(query)), state = a.state && states[a.state]();
      subs.set(id, a.in ?? subs.get(id) ?? "");
      tellsOf(id, { ...(a.title === undefined ? {} : { title: a.title }), ...(a.description === undefined ? {} : { description: a.description }), ...(state ? { state } : {}), ...(a.cancel ? { capabilities: { cancel: a.cancel === "yes" ? {} : null } } : {}) });
    }
    else if (is === "does") {
      const [id, query = ""] = rest.split(/\?(.*)/s), a = Object.fromEntries(new URLSearchParams(query)), tells = (u: object) => out({ method: "session/update", params: { sessionId: id, update: u } });
      for (let i = 0; i < +(a.tools ?? 0); i++) { const toolCallId = `${id}-${++said}`; tells({ sessionUpdate: "tool_call", toolCallId, title: `step ${toolCallId}`, kind: "execute", status: "completed" }); }
      if (a.say) tells({ sessionUpdate: "agent_message_chunk", messageId: `m${++said}`, content: { type: "text", text: a.say } });
    }
    else if (is === "stays") { if (!stays) { stays = true; limit(); for (const s of ["SIGTERM", "SIGINT", "SIGHUP"] as const) Deno.addSignalListener(s, () => note({ ignored: s })); note("stays"); } }
    else if (is === "says") say(decodeURIComponent(rest));
    else if (is === "play") { const [, name, from, to] = rest.match(/^(\w+)\.(\d+)-(\d+)$/)!; await playOf(name, +from, +to); }
    else if (is === "text") say(texts[rest]);
    else if (is === "more") update({ sessionUpdate: "agent_message_chunk", messageId: `m${said}`, content: { type: "text", text: texts[rest] } });
    else if (is === "think") update({ sessionUpdate: "agent_thought_chunk", messageId: `m${++said}`, content: { type: "text", text: rest.replaceAll("_", " ") } });
    else if (is === "tool") update({ sessionUpdate: "tool_call", toolCallId: `t${++said}`, ...tools[rest] });
    else if (is === "open") update({ sessionUpdate: "tool_call", toolCallId: `o-${rest}`, status: "in_progress", ...opens[rest].call });
    else if (is === "close") update({ sessionUpdate: "tool_call_update", toolCallId: `o-${rest}`, status: "completed", ...opens[rest].end });
    else if (is === "wait") await sleep(+rest);
    else if (is === "end") end();
    else if (is === "cancelled") { note("ends"); end("cancelled"); return false; }
    else if (is === "die") Deno.exit(1);
    else if (is === "refuse") { const id = turn; turn = undefined; if (id !== undefined) signin(id); return false; }
    else if (is === "ask") await ask(rest);
    else if (is === "askof") await askOf(...rest.split(".") as [string, string]);
    else if (is === "asks") ask(rest);
    else if (is === "askt") await ask("", free(rest));
    else if (is === "askts") ask("", free(rest));
    else if (is === "form") await formOf(rest);
    else if (is === "forms") formOf(rest);
    else if (/^forms?(of|in)$/.test(is)) { const [id, kind] = rest.split("."), done = is.endsWith("of") ? formOf(kind, id) : formOf(kind, session, id); if (!is.startsWith("forms")) await done; }
    else if (is === "formtask") {
      const [id, kind] = rest.split("."), toolCallId = `ask-${++said}`, tells = (u: object) => out({ method: "session/update", params: { sessionId: id, update: u } });
      tells({ sessionUpdate: "tool_call", toolCallId, title: "Asking for your input", kind: "other", status: "pending" });
      await formOf(kind, id, toolCallId);
      tells({ sessionUpdate: "tool_call_update", toolCallId, status: "completed" });
    }
    else if (is === "put") await putOf(rest);
    else if (is === "puts") putOf(rest);
    else if (is === "late") await putOf(rest, false);
    else if (is === "withdraw") out({ method: "$/cancel_request", params: { requestId: last } });
    else if (is === "title") update({ sessionUpdate: "session_info_update", title: free(rest) });
    else if (is === "moves") { values.permission = rest; update({ sessionUpdate: "config_option_update", ...options() }); }
    else if (is === "cycle") update({ sessionUpdate: "session_info_update", _meta: { "codebuddy.ai/unsolicitedTurn": {} } });
    else if (is === "far") update({ sessionUpdate: "user_message_chunk", messageId: `far${++said}`, content: { type: "text", text: free(rest) } });
    else if (is === "human") update({ sessionUpdate: "usage_update", used: 20000, size: 200000, _meta: { "_claude/origin": { kind: "human" } } });
    else if (is === "over") update({ sessionUpdate: "usage_update", used: 20000, size: 200000, _meta: { "_claude/origin": { kind: "task-notification" } } });
    else if (is === "fail") { const id = turn; turn = undefined; if (id !== undefined) out({ id, error: { code: -32603, message: free(rest) } }); return false; }
    else if (is === "list") offer(rest);
    else if (is === "push") push(rest);
    else if (is === "used") { const [used, size] = rest.split("/").map(Number); update({ sessionUpdate: "usage_update", used, size }); }
    else if (is === "cost") { const [amount, currency, used = 20000, size = 200000] = rest.split("/"); update({ sessionUpdate: "usage_update", used: +used, size: +size, cost: { amount: +amount, currency } }); }
    else if (is === "spent") usage = Object.fromEntries(rest.split("/").flatMap((n, i) => n === "-" || n === undefined ? [] : [[["inputTokens", "outputTokens", "cachedReadTokens", "cachedWriteTokens", "thoughtTokens", "totalTokens"][i], +n]]));
    else if (is === "plan") update({ sessionUpdate: "plan", entries: plan(rest) });
    else say("Done.");
  }
  return epoch === mine;
}
const later = () => how.includes("soon") ? undefined : sleep(80);
/** A prompt that came into the turn: what it can do it does, the rest it repeats. */
async function into(all: string) {
  const text = meant(all).play ?? meant(all).heard!;
  if (text.split(/\s+/).every((w) => known.test(w))) await play(text, epoch); else say(`Heard: ${text}`);
}
if (import.meta.main) {
  await sleep(+words("start"));
  let rest = "";
  for await (const piece of Deno.stdin.readable.pipeThrough(new TextDecoderStream())) {
    const all = (rest + piece).split("\n");
    rest = all.pop()!;
    for (const line of all.filter(Boolean)) {
      const m = JSON.parse(line);
      if (m.method === "initialize") {
        out({ id: m.id, result: { protocolVersion: 1, agentCapabilities: { ...(how.includes("load") ? { loadSession: true } : {}), sessionCapabilities: { ...(how.includes("resume") ? { resume: {} } : {}), ...(how.includes("forks") ? { fork: {} } : {}) }, mcpCapabilities: does("takes") ? Object.fromEntries(words("takes").split(".").filter((w) => w !== "none").map((w) => [w, true])) : { http: true, sse: true }, ...(how.includes("images") ? { promptCapabilities: { image: true } } : {}), ...(does("account") || does("accountfails") || does("mute-account") ? { auth: { status: {} } } : {}) }, ...(does("ways") ? { authMethods: ways[words("ways")] } : {}),
          agentInfo: { name: how.includes("claude") ? "@agentclientprotocol/claude-agent-acp" : how.includes("codex") ? "@agentclientprotocol/codex-acp" : "shots", version: "0" }, ...(how.includes("steer") ? { _meta: { steering: { supported: true } } } : {}) } });
        if (does("pushes")) { const [name, ms = "0"] = words("pushes").split("."); setTimeout(() => push(name), +ms); }
      } else if (m.method === "auth/status") {
        note("auth/status");
        const [name, ms = "0"] = words("account").split(".");
        if (does("accountfails")) out({ id: m.id, error: { code: -32603, message: "No." } });
        else if (!does("mute-account")) setTimeout(() => out({ id: m.id, result: accounts[name] }), +ms);
      } else if (words("signin") === "start" && /^session\/(new|load|resume)$/.test(m.method)) {
        note({ refused: m.method });
        signin(m.id);
      } else if (m.method === "session/new") {
        session = how.includes("same") ? "s1" : free_id();
        if (does("id") && session === "s1") session = free(does("id")!.slice(3));
        note({ new: session, servers: taken(m.params.mcpServers) });
        const nth = +session.slice(1), from = (what: string) => { const [n, ...more] = words(what).split("."); return does(what) && nth >= +n ? more.join(".") : undefined; };
        if (from("gone") !== undefined) Deno.exit(1);
        const lost = from("lost"), late = from("later");
        if (lost !== undefined) { out({ id: m.id, error: { code: -32603, message: lost } }); continue; }
        const made = () => { out({ id: m.id, result: { sessionId: session, ...options() } }); setTimeout(few, 0); };
        if (does("first")) play(words("first"), epoch);
        if (late !== undefined) setTimeout(made, +late); else if (does("slownew")) setTimeout(made, +words("slownew")); else made();
      } else if (m.method === "session/fork") {
        const at = heard().split("\"fork\"").length, of = session;
        session = `${m.params.sessionId}-f${at}`;
        const servers = taken(m.params.mcpServers), it = session;
        session = of;
        note({ fork: { ...m.params, mcpServers: servers } });
        session = it;
        if (does("forkdies")) Deno.exit(1);
        if (does("forkfails")) { const error = { id: m.id, error: { code: -32603, message: words("forkfails") } }; setTimeout(() => out(error), +words("forkslow")); continue; }
        setTimeout(() => { out({ id: m.id, result: { sessionId: session, ...options() } }); setTimeout(few, 0); }, +words("forkslow"));
      } else if (m.method === "session/load" || m.method === "session/resume") {
        const of = session;
        session = m.params.sessionId;
        const servers = taken(m.params.mcpServers);
        session = of;
        note({ [m.method]: m.params.sessionId, servers });
        session = m.params.sessionId;
        if (m.method === "session/load") for (const u of pasts[words("past") || "short"]) update(u);
        out({ id: m.id, result: options() });
        setTimeout(few, 0);
      } else if (m.method === "session/prompt") {
        const all = m.params.prompt, mine = ++epoch;
        note({ prompt: all });
        if (does("signin") && !(words("signin") === "once" && refused)) { refused = true; signin(m.id); continue; }
        turn = m.id;
        if (script) {
          const text = bare(all[0].text), told = text.match(/^<message from="[^"]*">\n([^]*)\n<\/message>$/)?.[1] ?? text, words = script.replies[told] ?? script.replies[told.split("\n\n").at(-1)!];
          if (words === undefined) note({ unscripted: told }); else play(words, mine).then((over) => { if (over) end(); });
          continue;
        }
        const it = meant(all[0].text);
        if (it.play === undefined) { say(`Heard: ${it.heard}`); end(); continue; }
        play(it.play, mine).then((over) => { if (over) end(); });
      } else if (m.method === "_session/steering") {
        const { prompt, _meta } = m.params;
        note({ steer: prompt, _meta });
        (async () => {
          if (does("slowly")) await sleep(+words("slowly"));
          if (how.includes("soon")) { together = ""; setTimeout(() => { const all = together!; together = undefined; Deno.stdout.writeSync(enc.encode(all)); }, 5); }
          if (how.includes("dies")) Deno.exit(1);
          if (how.includes("fails")) return out({ id: m.id, error: { code: -32603, message: "No." } });
          if (turn !== undefined && does("begins")) { note("began"); out({ id: m.id, result: { outcome: "startedNewTurn" } }); await later(); await ask(words("begins")); return say("Asked and answered."); }
          if (turn !== undefined && !how.includes("refuses")) { note("injected"); out({ id: m.id, result: { outcome: "injected" } }); await later(); await into(bare(prompt[0].text)); return; }
          if (turn === undefined && how.includes("starts")) { note("started"); out({ id: m.id, result: { outcome: "startedNewTurn" } }); await later(); if (!how.includes("mute")) say("I begin with it."); return; }
          note("refused"); out({ id: m.id, result: { outcome: "promptRequired", reason: "noRunningTurn" } });
        })();
      } else if (m.method === "session/cancel" && subs.has(m.params.sessionId)) {
        note({ cancels: m.params.sessionId });
        if (words("stops") !== "never") setTimeout(() => tellsOf(m.params.sessionId, { state: states.cancelled() }), +words("stops"));
      } else if (m.method === "session/cancel" && how.includes("listens") && m.params.sessionId !== session) {
        // Of a subagent of its own: it alone ends, the turn goes on.
        note({ cancels: m.params.sessionId });
        out({ method: "session/update", params: { sessionId: session, update: { sessionUpdate: "subagent_update", sessionId: m.params.sessionId, state: { state: "idle", stopReason: "cancelled" } } } });
      } else if (m.method === "session/cancel") { note("cancel"); if (does("oncancel")) { if (turn !== undefined) play(words("oncancel"), ++epoch); } else if (stays) note({ ignored: "cancel" }); else if (turn !== undefined && !how.includes("deaf")) { epoch++; end("cancelled"); } }
      else if (m.method === "session/set_config_option") { note({ set: `${m.params.configId}=${m.params.value}` }); if (m.params.value !== does("keeps")?.slice(6) || +session.slice(1) < +words("keepsfrom")) values[m.params.configId] = m.params.value; out({ id: m.id, result: options() }); }
      else if (m.method === undefined && answers.has(m.id)) { note({ ...(how.includes("listens") ? { id: m.id } : {}), answer: m.result ?? m.error }); answers.get(m.id)!(); }
      else if (m.method && m.id !== undefined) out({ id: m.id, result: {} });
    }
  }
  note("eof");
  if (does("slowend")) { await sleep(+words("slowend")); note({ endedAt: Date.now() }); }
  if (stays) note({ ignored: "eof" }); else Deno.unrefTimer(limit());
}
