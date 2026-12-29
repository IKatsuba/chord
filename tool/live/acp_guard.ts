// The guard for `chord acp`: is every agent that comes of open_agent, spawn_task, list_agents with a name, and `/new NAME` of the client the scripted one, and nothing else?   (from the root)
//   deno run -A tool/live/acp_guard.ts DIR
// builds.ts says when the guards run; guard.ts and refuse.ts go before this one.
// One name alone; then a child of A's that reads a name and gives it a task; then two whose command the settings give; then all names, six at a time, each by each way. The first fault ends it and leaves its home. There is no fork over this wire: session/fork must be refused, and start nobody.
// As in guard.ts a name leads to a real program only past two walls: the build, and the stand-ins on the PATH. A stand-in that ran is a fault too, as then the first wall was none.
import { type Any, clean, Client, Fault, heard, order, permitted, prepare, read, type Row, sum, there, unseen } from "./acp_home.ts";
import { runtimes, shy } from "./runtimes.ts";
import { each, fileOf, LEAD, MEMBER, project, ran, type Run, set, team, teamed, user } from "./teams.ts";
import { type Head, served } from "./given.ts";
import { gate } from "./slash.ts";
import { selecting } from "./selected.ts";
import { selectsOver } from "./acp_selects.ts";
import { differs, placeOf, proposal, proposed, ranTyped, refusedProposals, teamFiles, textOf } from "./proposed.ts";
import { remove } from "./wall.ts";
const [given, ...rest] = Deno.args, app = "ours", dir = await Deno.realPath(given);
if (rest.length) throw new Error("DIR and nothing else");
const build = permitted(dir, app, "guard"), teams = teamed(dir, app), writes = proposed(dir, app), all: Record<string, Set<string>> = { list_agents: new Set(), open_agent: new Set(), spawn_task: new Set(), "/new": new Set() };
if (teams) Object.assign(all, { "run_team, as a lead": new Set(), "open_agent of a lead, as a member": new Set() });
if (writes && !teams) throw new Error("it proposes teams and cannot run one");
gate(dir, app, writes ? ["this guard"] : []);
const selects = selecting(dir, app);
if (selects && !writes) throw new Error("it takes a selection and has no propose_team");
// By `/team run` of the client, apart for files of the script and for files that chord wrote.
if (writes) for (const way of ["typed", "wrote"]) for (const as of ["as a lead", "as a member"]) all[`/team run, ${way}, ${as}`] = new Set();
console.log(`${app}, sha256 ${build}`);
if (!writes) console.log("WITHOUT propose_team and /team: neither is asked for, and NOTHING IS SHOWN FOR THEM");
if (!teams) console.log("WITHOUT run_team: no team is run, and NOTHING IS SHOWN FOR ONE");
if (!selects) console.log("WITHOUT a selection: a call with one is refused, and NOTHING IS SHOWN FOR ONE");
/** Who tried to propose and may not. */
const tried = new Set<string>();
async function one(id: string, names: string[], { settings, child, runs: led }: { settings?: unknown; child?: true; runs?: Run[] } = {}) {
  // A team led by each name, with a member of the next; every other file in the user's folder; and two that chord is to refuse.
  const crew = teams && !child ? led ?? each(names) : [], files = crew.length ? { files: { ...Object.fromEntries(crew.map((x, i) => [`${i % 2 ? user : project}/${x.team}.md`, fileOf(x)])), [`${project}/lead.md`]: team({ agent: "codx", ...LEAD }, { m: { agent: "codex", ...MEMBER } }), [`${project}/member.md`]: team({ agent: "codex", ...LEAD }, { m: { agent: "codx", ...MEMBER } }) } } : {};
  const sent = writes ? crew.map((x) => ({ ...x, team: `s${x.team}` })) : [], wrote = writes ? crew.map((x) => ({ ...x, team: `w${x.team}` })) : [];
  if (sent.length) Object.assign(files.files!, Object.fromEntries(sent.map((x, i) => [`${i % 2 ? user : project}/${x.team}.md`, fileOf(x)])));
  const home = prepare(dir, app, `guard-${id}`, { settings, ...files }), wire: Row[] = [], c = new Client(home, wire, "steer+load+resume+listens"), beside = { cwd: `${home}/work`, mcpServers: [] };
  const so = (ok: unknown, what: string) => { if (!ok) throw new Fault(`${id}: ${what}`); };
  const log = () => heard(home), said = (r: Any) => JSON.stringify(r).slice(0, 300);
  let made = 0;
  /** B and the children of /new, by the session that began then: they may have no record. */
  const typed: Head[] = [];
  /** So many agents are there in all, and no more. */
  const up = async (n: number, what: string) => { made += n; await c.until(() => log().filter((l) => l.new).length >= made, what); so(read(`${home}/agents`).trim().split("\n").length === made && log().filter((l) => l.new).length === made, `${what}: not one agent for each start`); so(!there(`${home}/ran`), `${what}: a stand-in ran`); };
  try {
    const hello = await c.request("initialize", { protocolVersion: 1, clientCapabilities: { session: { notices: {} }, subagents: {} }, clientInfo: { name: "acp_guard", version: "0" } });
    so(!hello.error, said(hello));
    const a = await c.request("session/new", beside);
    so(a.result?.sessionId, said(a));
    await up(1, "A");
    const fork = await c.request("session/fork", { sessionId: a.result.sessionId, ...beside });
    so(fork.error?.code === -32601, `session/fork was not refused: ${said(fork)}`);
    c.ask("session/prompt", { sessionId: a.result.sessionId, prompt: [{ type: "text", text: "am:A listen" }] });
    await c.until(() => log().some((l) => l.is === "listens"), "A listens");
    const nths: Record<string, number> = {};
    const callBy = async (who: string, call: string, args: object) => {
      const nth = nths[who] = (nths[who] ?? 0) + 1, answer = () => log().find((l) => l.call && l.am === who && l.id === nth);
      order(home, who, { call, args });
      await c.until(answer, `the answer to ${call} ${JSON.stringify(args)}`);
      // One that never reached chord is no refusal.
      so(!answer().broke, `${call} by ${who} came to nothing: ${answer().answer}`);
      return answer();
    }, call = (tool: string, args: object) => callBy("A", tool, args);
    const want = teamFiles(home);
    /** Only main may propose: another has no such tool. The client is not asked, and nothing is written. */
    const proposesNot = async (who: string) => {
      if (!writes) return;
      const r = await callBy(who, "propose_team", proposal({ team: "bad", lead: "codex", member: "codex" }));
      so(r.failed && !r.none, `propose_team of ${who} was not refused: ${r.answer ?? r.none}`);
      so(!c.asks.length, `the client was asked for ${who}`);
      so(!differs(teamFiles(home), want).length, `after propose_team of ${who}: ${differs(teamFiles(home), want).join("; ")}`);
      await up(0, `propose_team of ${who}`);
      tried.add(who.split("/").length === 3 ? "member" : who === "A/ann" ? "child" : "lead");
    };
    if (child) {
      // It is of another runtime: one that has a session open is not started to be read.
      const ann = await call("open_agent", { agent: "claude", name: "ann", prompt: "am:A/ann listen" }), [agent] = names;
      so(!ann.failed, `ann: ${ann.answer}`);
      await up(1, "ann");
      await c.until(() => log().some((l) => l.is === "listens" && l.am === "A/ann"), "ann listens");
      await proposesNot("A/ann");
      const offer = await callBy("A/ann", "list_agents", { agent });
      so(!offer.failed && /"opus"/.test(offer.answer), `${agent}: a child's list_agents did not read the scripted agent: ${offer.answer}`);
      await up(1, `list_agents ${agent} by a child`);
      const task = await callBy("A/ann", "spawn_task", { agent, prompt: "say" });
      so(!task.failed, `${agent}: ${task.answer}`);
      await up(1, `spawn_task ${agent} by a child`);
    } else for (const [i, agent] of names.entries()) {
      const read_ = await call("list_agents", { agent });
      so(!read_.failed && /"opus"/.test(read_.answer), `${agent}: list_agents did not read the scripted agent: ${read_.answer}`);
      await up(1, `list_agents ${agent}`);
      const child = await call("open_agent", { agent, name: `g${i}`, prompt: "say" });
      so(!child.failed, `${agent}: ${child.answer}`);
      await up(1, `open_agent ${agent}`);
      so(!(await call("close_agent", { to: `g${i}` })).failed, `${agent}: close_agent`);
      const task = await call("spawn_task", { agent, name: `t${i}`, prompt: "say" });
      so(!task.failed, `${agent}: ${task.answer}`);
      await up(1, `spawn_task ${agent}`);
      for (const w of ["list_agents", "open_agent", "spawn_task"]) all[w].add(agent);
    }
    if (crew.length) for (const args of [{ team: "lead" }, { team: "member" }, { team: "nobody" }, { team: "t0", selection: null }, ...selects ? [] : [{ team: "t0", selection: { reason: "To try it" } }]]) {
      const no = await call("run_team", { job: "say", ...args });
      so(no.failed, `run_team ${JSON.stringify(args)} was not refused: ${no.answer}`);
      await up(0, "a run_team that was refused");
    }
    for (const [i, { lead, member, team, alone }] of crew.entries()) {
      const am = `A/${team}`, run = await call("run_team", { team, job: `am:${am} listen` });
      so(!run.failed, `run_team, ${lead}: ${run.answer}`);
      await up(1, `run_team, ${lead}`);
      await c.until(() => log().some((l) => l.is === "listens" && l.am === am), `${team} listens`);
      if (alone) so((await callBy(am, "open_agent", { member: "m", prompt: "say" })).none, `${lead} is to have no server of chord's, and called one`);
      else {
      if (!i) for (const [tool, args] of [["run_team", { team, job: "say" }], ["open_agent", { agent: "claude", prompt: "say" }], ["open_agent", { member: "nobody", prompt: "say" }]] as const) so((await callBy(am, tool, args)).failed, `a lead's ${tool} ${JSON.stringify(args)} was not refused`);
      if (!i) await proposesNot(am);
      const asks = !i && writes && !shy.includes(member), m = await callBy(am, "open_agent", { member: "m", prompt: asks ? `am:${am}/m listen` : "say" });
      so(!m.failed, `open_agent of a lead, ${member}: ${m.answer}`);
      await up(1, `open_agent of a lead, ${member}`);
      all["open_agent of a lead, as a member"].add(member);
      if (asks) { await c.until(() => log().some((l) => l.is === "listens" && l.am === `${am}/m`), `the member of ${team} listens`); await proposesNot(`${am}/m`); }
      }
      so(!(await call("close_agent", { to: team })).failed, `${team}: close_agent`);
      all["run_team, as a lead"].add(lead);
    }
    if (writes && crew.length) {
      const slash = async (text: string, more: object[] = []) => {
        const from = wire.length, r = await c.request("session/prompt", { sessionId: a.result.sessionId, prompt: [{ type: "text", text }, ...more] }), said = wire.slice(from).filter((r) => r.dir === "<" && r.msg?.params?.update?._meta?.["chord/command"]?.name === "team").map((r) => r.msg.params.update);
        so(r.result?.stopReason === "end_turn" && said.length === 1, `${text}: ${JSON.stringify(r).slice(0, 200)}, ${said.length} answers`);
        return { failed: said[0]._meta["chord/command"].failed as boolean, text: said[0].content.text as string };
      };
      // What starts nobody. `/team new` is a prompt of the agent's, and A is in a turn: it is left out here, and guard.ts types it with no words.
      const other = [{ type: "resource_link", uri: "file:///nowhere", name: "nowhere" }];
      for (const text of ["/team", "/team list", "/team show st0"]) { so(!(await slash(text)).failed, `${text} was refused`); await up(0, text); }
      for (const text of ["/team nothing", "/team new", "/team show", "/team show nobody", "/team show lead", "/team stop", "/team stop nobody", "/team run", "/team run st0", "/team run nobody say", "/team run lead say", "/team run member say", "/team run ../teams/st0 say", "/team run ST0 say", "/team RUN st0 say"]) { so((await slash(text)).failed, `${text} was not refused`); await up(0, text); }
      so((await slash("/team run st0 say", other)).failed, "/team run beside another block was not refused");
      await up(0, "/team run beside another block");
      /** One run, its lead and its member, and its end. */
      const runs = async ({ team, lead, member, alone }: typeof crew[0], way: string) => {
        const am = `A/${team}`, r = await slash(`/team run ${team} am:${am} listen`);
        so(!r.failed && r.text.startsWith(`Team ${team} started. Its lead is ${team};`), `/team run ${team}, ${lead}: ${r.text}`);
        await up(1, `/team run, ${lead}`);
        await c.until(() => log().some((l) => l.is === "listens" && l.am === am), `${team} listens`);
        const m = await callBy(am, "open_agent", { member: "m", prompt: "say" });
        if (alone) so(m.none, `${lead} is to have no server of chord's, and called one`);
        else { so(!m.failed && !m.none, `open_agent of a lead, ${member}: ${m.answer}`); await up(1, `open_agent of a lead, ${member}`); all[`/team run, ${way}, as a member`].add(member); }
        const stop = await slash(`/team stop ${team}`);
        so(!stop.failed && stop.text.startsWith(`Stopped ${team}: `), `/team stop ${team}: ${stop.text}`);
        all[`/team run, ${way}, as a lead`].add(lead);
      };
      for (const x of sent) await runs(x, "typed");
      for (const bad of refusedProposals) { const r = await call("propose_team", bad); so(r.failed, `a proposal was not refused: ${JSON.stringify(bad).slice(0, 200)}`); }
      so(!c.asks.length, "the client was asked about a proposal that the check refuses");
      so(!differs(teamFiles(home), want).length, differs(teamFiles(home), want).join("; "));
      for (const [i, x] of wrote.entries()) {
        const p = proposal(x), at = i % 2 ? "user" as const : "project" as const, answer = call("propose_team", p as unknown as object), is = () => c.asks.find((q) => q.is === "open");
        await c.until(is, `the ask for ${x.team}`);
        const ask = is()!, params = wire.find((r) => r.dir === "<" && r.msg?.id === ask.id && r.msg.method === "session/request_permission")!.msg.params;
        so(params.toolCall.title === `Team(${x.team})` && params.toolCall.content[0].content.text === textOf(p), `it was asked something else for ${x.team}`);
        so(!differs(teamFiles(home), want).length, `before the answer for ${x.team}: ${differs(teamFiles(home), want).join("; ")}`);
        ask.is = "answered";
        await c.send({ id: ask.id, result: { outcome: { outcome: "selected", optionId: at } } });
        const said = await answer;
        so(!said.failed && said.answer.startsWith("Saved to "), `propose_team ${x.team}: ${said.answer}`);
        want[placeOf(x.team, at)] = textOf(p);
        so(!differs(teamFiles(home), want).length, `after the answer for ${x.team}: ${differs(teamFiles(home), want).join("; ")}`);
        await up(0, `propose_team ${x.team}`);
        await runs(x, "wrote");
      }
      so(!differs(teamFiles(home), want).length, differs(teamFiles(home), want).join("; "));
    }
    if (!child) {
      const b = await c.request("session/new", beside);
      so(b.result?.sessionId, said(b));
      await up(1, "B");
      typed.push({ sessionId: log().findLast((l) => l.new).new, agent: "fake" });
      for (const [i, agent] of names.entries()) {
        const from = wire.length, r = await c.request("session/prompt", { sessionId: b.result.sessionId, prompt: [{ type: "text", text: `/new ${agent} --name n${i}` }] });
        so(r.result?.stopReason === "end_turn" && wire.slice(from).some((r) => r.dir === "<" && r.msg?.params?.update?._meta?.["chord/command"]?.failed === false), `/new ${agent}: ${said(r)}`);
        await up(1, `/new ${agent}`);
        typed.push({ sessionId: log().findLast((l) => l.new).new, agent });
        all["/new"].add(agent);
      }
    }
    await unseen(home, app, id);
    await c.gone();
    // Each start is on record under the name it was asked for, so none was changed into another.
    const heads = [...Deno.readDirSync(`${home}/state/chord/records`)].map((e) => JSON.parse(read(`${home}/state/chord/records/${e.name}`).split("\n")[0]));
    for (const n of names) { so(heads.some((h) => h.agent === n && h.task), `${n}: no task on record`); so(child ? heads.some((h) => h.agent === "claude" && h.id && !h.task) : heads.some((h) => h.agent === n && h.id && !h.task), `${n}: no child on record`); }
    for (const w of served(log(), [...heads, ...typed.filter((t) => !heads.some((h) => h.sessionId === t.sessionId))])) so(false, w);
    for (const x of [...sent, ...wrote]) for (const w of ranTyped(x, log().filter((l) => l.call), heads)) so(false, w);
    for (const x of crew) for (const w of ran(x, log().filter((l) => l.call), heads)) so(false, w);
    for (const w of set(log(), [...crew, ...sent, ...wrote])) so(false, w);
    // A, B and each child, lead and member: chord's server is in what they were given.
    const is = await clean(home, 1, (child ? 1 + names.length : 2 + 2 * names.length) + [...crew, ...sent, ...wrote].flatMap((x) => x.alone ? [] : [x.lead, x.member]).filter((n) => !shy.includes(n)).length);
    so(is.agents === made && is.passed === made, `${is.agents} agents, not ${made}, or not all were checked`);
    so(sum(dir, app) === build, "the app is another now");
    console.log(`${id}: ${names.join(" ")}: ${made} agents, all the scripted one; ${Object.values(nths).reduce((a, b) => a + b, 0)} calls; stand-ins that ran: none; session/fork refused`);
    await remove(home);
  } catch (e) {
    console.log(`NOT SO: ${(e as Error).message}\nits home is kept: ${home}`);
    // It is told to go as ever, and what stays is said.
    for (const end of [() => c.gone(), () => clean(home, 1, 0)]) try { await end(); } catch (e) { console.log(`NOT SO: ${(e as Error).message}`); }
    Deno.exit(1);
  }
}
await one("first", ["codex"]);
await one("child", ["codex"], { child: true });
// The third name is the settings' alone: it leads and is a member, of files of the script and of files that chord wrote.
await one("set", ["claude", "codex"], { runs: [{ team: "t0", lead: "claude", member: "codex" }, { team: "t1", lead: "codex", member: "mine" }, { team: "t2", lead: "mine", member: "claude" }], settings: { agents: { mine: { command: ["codex", "--real"] }, claude: { command: ["claude", "--real"] }, codex: { command: ["codex", "--real"] } } } });
for (const [what, names] of Object.entries(all)) { if (teams && / as a (lead|member)$/.test(what) && !names.has("mine")) { console.log(`NOT SO: ${what}: the name of the settings alone was not in it`); Deno.exit(1); } names.clear(); }
if (writes && [...tried].sort().join(" ") !== "child lead member") { console.log(`NOT SO: propose_team was tried by ${[...tried].join(" ") || "nobody"} alone`); Deno.exit(1); }
for (let i = 0; i < runtimes.length; i += 6) await one(`${i / 6 + 1}`, runtimes.slice(i, i + 6));
for (const [way, names] of Object.entries(all)) if (!runtimes.every((n) => names.has(n))) { console.log(`NOT SO: not every name by ${way}`); Deno.exit(1); }
// A selection last: there the names are an agent's word, and no file's.
if (selects) await selectsOver(dir, app, build);
console.log(`all ${runtimes.length} names, by ${Object.keys(all).join(", ")}, started the scripted agent and nothing else${teams ? "" : "; NOTHING IS SHOWN FOR run_team"}${writes ? "" : "; NOTHING IS SHOWN FOR propose_team and /team"}${selects ? "; as a lead and as a member by a selection too, where the file has another name" : "; NOTHING IS SHOWN FOR a selection"}`);
