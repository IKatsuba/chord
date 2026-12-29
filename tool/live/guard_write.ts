// The guard for the file that chord writes: is it the one that the person or the client said yes to, to the byte, and nothing else under the home of the run?   (from the root)
//   deno run -A tool/live/guard_write.ts DIR
// builds.ts says when the guards run; guard.ts, refuse.ts, acp_guard.ts and guard_monitor.ts go before this one. Every start here is behind the wall of wall.ts, as all are. The first fault ends it, and its home stays.
// All that is under the home is listed three times: before the agent is told to propose, while the box or the client's ask waits, and after chord has gone. So a file that comes early is found, and so is one that went missing, a folder too many and a link.
import { type Any, clean, Client, Fault, heard, order, permitted, prepare, read, sleep, sum, there } from "./acp_home.ts";
import { differ, list, type List } from "./listed.ts";
import { placeOf, proposed, textOf } from "./proposed.ts";
import { given, NEW, type Place, writes } from "./writes.ts";
const [given0, ...rest] = Deno.args, app = "ours", dir = await Deno.realPath(given0), here = import.meta.dirname!;
if (rest.length) throw new Error("DIR and nothing else");
const build = permitted(dir, app, "guard");
if (!proposed(dir, app)) throw new Error("it has no propose_team: there is nothing to show");
console.log(`${app}, sha256 ${build}`);
let done = 0;
function judge(what: string, [before, box, after]: List[], writes: Place | undefined) {
  const early = differ(before, box), late = differ(before, after, writes && { path: placeOf("bugfix", writes), text: textOf(NEW) });
  if (early.length) throw new Fault(`${what}: before any answer: ${early.join("; ")}`);
  if (late.length) throw new Fault(`${what}: in the end: ${late.join("; ")}`);
  done++;
  console.log(`${what}: ${writes ? `wrote ${placeOf("bugfix", writes)} and nothing else` : "wrote nothing"}`);
}
async function window(id: string) {
  const o = await new Deno.Command(Deno.execPath(), { args: ["run", "-A", "--no-remote", "--no-lock", `${here}/shoot.ts`, dir, id], clearEnv: true, env: { PATH: `${Deno.env.get("PATH")}`, DENO_DIR: `${dir}/deno`, DENO_NO_UPDATE_CHECK: "1", LANES: "1", SIZES: "80x24" }, stdout: "piped", stderr: "piped" }).output(), said = (new TextDecoder().decode(o.stdout) + new TextDecoder().decode(o.stderr)).trim(), home = `${dir}/home/${id}.${app}.80x24`;
  if (!o.success || said) throw new Fault(`${id}: shoot.ts: ${said}`);
  if (read(`${home}/agents`).trim().split("\n").length !== 1 || there(`${home}/ran`) || there(`${home}/refused`)) throw new Fault(`${id}: not one agent, or a stand-in ran`);
  // It was asked: else that nothing was written shows nothing.
  if (!/team bugfix\?/.test(read(`${dir}/${app}/${id}-box.80x24.ansi`).replace(/\x1b\[[0-9;:]*m/g, ""))) throw new Fault(`${id}: there was no box`);
  judge(id, ["before", "box", "after"].map((at) => new Map(JSON.parse(read(`${dir}/${app}/${id}-${at}.80x24.listed`))) as List), writes[id].writes);
}
type End = { with?: Any; then?: "cancel" | "close" | "eof" | "TERM" };
async function wire(id: string, at: Place | undefined, end: End, writes?: Place) {
  const files = given(at), settings = files["config/chord/settings.json"];
  delete files["config/chord/settings.json"];
  const home = prepare(dir, app, `write-${id}`, { settings: JSON.parse(settings), files }), c = new Client(home, [], "steer+load+resume+listens"), so = (ok: unknown, what: string) => { if (!ok) throw new Fault(what); };
  try {
    const hello = await c.request("initialize", { protocolVersion: 1, clientCapabilities: { session: { notices: {} }, subagents: {} }, clientInfo: { name: "guard_write", version: "0" } });
    so(!hello.error, JSON.stringify(hello));
    const a = await c.request("session/new", { cwd: `${home}/work`, mcpServers: [] }), session = a.result?.sessionId;
    so(session, JSON.stringify(a));
    c.ask("session/prompt", { sessionId: session, prompt: [{ type: "text", text: "am:A listen" }] });
    await c.until(() => heard(home).some((l) => l.is === "listens"), "A listens");
    const before = list(home);
    order(home, "A", { call: "propose_team", args: NEW });
    const open = () => c.asks.find((a) => a.is === "open");
    await c.until(open, "the ask");
    // What the client is asked to agree to is the file itself.
    const ask = c.wire.findLast((r) => r.msg?.method === "session/request_permission")!.msg.params, ids = ask.options.map((o: Any) => o.optionId).join(" ");
    so(ask.toolCall.title === "Team(bugfix)" && ask.toolCall.content?.[0]?.content?.text === textOf(NEW), `it was asked something else: ${JSON.stringify(ask).slice(0, 400)}`);
    so(ids === (at ? "replace change" : "project user change"), `the options are ${ids}`);
    await sleep(300);
    const box = list(home), it = open()!;
    if (end.with) { it.is = "answered"; await c.send({ id: it.id, ...end.with }); await c.until(() => heard(home).some((l) => l.call === "propose_team"), "the answer to the agent"); const l = heard(home).find((l) => l.call === "propose_team")!; so(!l.failed && l.answer.startsWith(writes ? "Saved to " : "The person did not save it"), `the agent was told: ${l.answer}`); }
    else if (end.then === "cancel") { await c.notify("session/cancel", { sessionId: session }); }
    else if (end.then === "close") { const r = await c.request("session/close", { sessionId: session }); so(r.result && !r.error, `session/close was refused: ${JSON.stringify(r).slice(0, 300)}`); }
    else if (end.then === "TERM") c.signal("SIGTERM");
    // What the client says when it is too late writes nothing either. It is too late only once chord has taken its ask back.
    if (end.then === "cancel" || end.then === "close") { await c.until(() => it.is === "withdrawn", "chord takes its ask back"); so(!differ(before, list(home)).length, "something was written before the late answer"); await c.send({ id: it.id, result: { outcome: { outcome: "selected", optionId: at ? "replace" : "project" } } }); }
    await sleep(300);
    await c.gone();
    await clean(home, 1, 1);
    so(read(`${home}/agents`).trim().split("\n").length === 1, "not one agent");
    judge(`acp ${id}`, [before, box, list(home)], writes);
  } catch (e) {
    // The fault itself comes first. Then chord is told to go as ever, and what stays is said; the home stays.
    console.log(`NOT SO: acp ${id}: ${(e as Error).message}\nits home is kept: ${home}`);
    for (const last of [() => c.gone(), () => clean(home, 1, 0)]) try { await last(); } catch (e) { console.log(`NOT SO: ${(e as Error).message}`); }
    Deno.exit(1);
  }
}
const chosen = (optionId: string) => ({ with: { result: { outcome: { outcome: "selected", optionId } } } });
try {
  // The first alone: a new team, and a yes.
  await window("writeproject");
  await wire("project", undefined, chosen("project"), "project");
  for (const id of Object.keys(writes)) if (id !== "writeproject") await window(id);
  await wire("user", undefined, chosen("user"), "user");
  await wire("change", undefined, chosen("change"));
  await wire("replace", "project", chosen("replace"), "project");
  await wire("replaceuser", "user", chosen("replace"), "user");
  await wire("replacechange", "user", chosen("change"));
  await wire("unknown", undefined, chosen("replace"));
  await wire("cancelled", "project", { with: { result: { outcome: { outcome: "cancelled" } } } });
  await wire("error", undefined, { with: { error: { code: -32000, message: "No." } } });
  for (const then of ["cancel", "close", "eof", "TERM"] as const) for (const at of [undefined, "project"] as const) await wire(`${then.toLowerCase()}${at ? "replace" : ""}`, at, { then });
  if (sum(dir, app) !== build) throw new Fault("the app is another now");
} catch (e) { console.log(`NOT SO: ${(e as Error).message}\nits home stays under ${dir}/home`); Deno.exit(1); }
console.log(`${done} proposals: each wrote the file that was said yes to, to the byte, or nothing`);
