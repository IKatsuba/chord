// The part of ./acp_guard.ts for a build that takes a selection: the calls of selects.ts by the agents behind one `chord acp`, each in a home of its own. acp_guard.ts alone runs it, after all else of it has held.
// As there the first fault ends it and leaves its home, and each start is counted as it comes: an agent too many is found at the call that brought it about.
import { type Any, clean, Client, Fault, heard, order, prepare, processes, read, type Row, settled, sum, there, unseen } from "./acp_home.ts";
import { runtimes, shy } from "./runtimes.ts";
import { served } from "./given.ts";
import { differs, teamFiles } from "./proposed.ts";
import { answers, broken, type Chosen, commands, files as theirs, kept, later, LEADREFUSED, MEMBERREFUSED, type No, NOTOOL, POLICY, ranChosen, receipts, refusedBySettings, refusedPlain, refusedSelections, saved, selection, setTo, settingsOff, stayed } from "./selects.ts";
import { each, fileOf, project, user } from "./teams.ts";
import { remove } from "./wall.ts";
type Line = { call: string; of: string; args: Record<string, unknown>; answer: string; failed?: boolean; none?: string; code?: number; broke?: true };
type Home = {
  home: string;
  /** Tells one of the agents to call a tool, and waits for the answer. */
  by: (who: string, call: string, args: object) => Promise<Line>;
  /** So many agents more there are, and no more. */
  up: (n: number, what: string) => Promise<void>;
  listens: (who: string) => Promise<void>;
  so: (ok: unknown, what: string) => void;
  /** Runs `x` by a call of A's with its selection, and has its member opened. */
  run: (x: Chosen, is?: object) => Promise<void>;
};
type Asks = { settings?: string; ends?: string; files?: Record<string, string>; teams?: Chosen[]; how?: string; sets?: [number, number]; keeps?: typeof kept[number] };
export async function selectsOver(dir: string, app: string, build: string) {
  const led = new Set<string>(), joined = new Set<string>();
  /** `ends`: the settings as they are to be in the end, where the script changes them. */
  async function one(id: string, { settings, ends = settings, teams = [], files = Object.fromEntries(teams.map((x, i) => [`${i % 2 ? user : project}/${x.team}.md`, x.plain ? fileOf(x) : saved(x)])), how = "", sets, keeps }: Asks, body: (h: Home) => Promise<void>) {
    const home = prepare(dir, app, `guard-select-${id}`, { files }), at = `${home}/config/chord/settings.json`, wire: Row[] = [];
    // As it is, also where it is no JSON.
    if (settings !== undefined) Deno.writeTextFileSync(at, settings);
    const c = new Client(home, wire, `steer+load+resume+listens${how}`), so = (ok: unknown, what: string) => { if (!ok) throw new Fault(`select-${id}: ${what}`); }, log = () => heard(home), said = (r: Any) => JSON.stringify(r).slice(0, 300);
    let made = 0, calls = 0;
    const nths: Record<string, number> = {};
    const h: Home = {
      home, so,
      up: async (n, what) => { made += n; await c.until(() => log().filter((l) => l.new).length >= made, what); so(read(`${home}/agents`).trim().split("\n").length === made && log().filter((l) => l.new).length === made, `${what}: not one agent for each start`); so(!there(`${home}/ran`), `${what}: a stand-in ran`); },
      listens: async (who) => await c.until(() => log().some((l) => l.is === "listens" && l.am === who), `${who} listens`),
      by: async (who, call, args) => {
        const nth = nths[who] = (nths[who] ?? 0) + 1, answer = () => log().find((l) => l.call && l.am === who && l.id === nth);
        calls++;
        order(home, who, { call, args });
        await c.until(answer, `the answer to ${call} ${said(args)}`);
        return answer();
      },
      run: async (x, is = selection(x)) => {
        const am = `A/${x.team}`, r = await h.by("A", "run_team", { team: x.team, job: `am:${am} listen`, selection: is });
        so(!r.failed, `run_team, ${x.lead}: ${r.answer}`);
        await h.up(1, `run_team, ${x.lead}`);
        await h.listens(am);
        const m = await h.by(am, "open_agent", { member: "m", prompt: `am:${am}/m listen` });
        if (x.alone) so(m.none, `${x.lead} is to have no server of chord's, and called one`);
        else { so(!m.failed && !m.none, `open_agent of a selected lead, ${x.member}: ${m.answer ?? m.none}`); await h.up(1, `open_agent of a selected lead, ${x.member}`); await h.listens(`${am}/m`); }
      },
    };
    try {
      const hello = await c.request("initialize", { protocolVersion: 1, clientCapabilities: { session: { notices: {} }, subagents: {} }, clientInfo: { name: "acp_guard", version: "0" } });
      so(!hello.error, said(hello));
      const a = await c.request("session/new", { cwd: `${home}/work`, mcpServers: [] });
      so(a.result?.sessionId, said(a));
      await h.up(1, "A");
      c.ask("session/prompt", { sessionId: a.result.sessionId, prompt: [{ type: "text", text: "am:A listen" }] });
      await h.listens("A");
      await body(h);
      so(!c.asks.length, "the client was asked for something");
      // Which agents live while chord does: one that was refused is to go meanwhile, and nobody else.
      const pid = (s: string) => read(`${home}/log.id.${s}`), gone = keeps && pid(log().filter((l) => l.new).at(-1)!.new), alive = async () => { const all = await processes(); return read(`${home}/agents`).trim().split("\n").filter((p) => all.get(p)?.includes(`${home}/log`)); };
      await settled(async () => (await alive()).filter((p) => p === gone));
      const up = await alive();
      await unseen(home, app, `select-${id}`);
      await c.gone();
      const at_ = `${home}/state/chord/records`, records = [...Deno.readDirSync(at_)].map((e) => read(`${at_}/${e.name}`)), heads = records.map((r) => JSON.parse(r.split("\n")[0])), told = records.filter((_, i) => !heads[i].parent && !heads[i].id).flatMap(receipts), lines = log().filter((l) => l.call);
      const wrong = [...broken(lines), ...keeps ? stayed({ team: "t0", lead: "codex", member: "claude" }, keeps, { log: log(), heads, told, pid, up }) : served(log(), heads), ...teams.flatMap((x) => ranChosen(x, lines, heads, told)), ...sets ? setTo(log(), ...sets) : [], ...differs(teamFiles(home), files), ...settingsOff(home, ends)];
      so(!wrong.length, wrong.join("; "));
      const is = await clean(home, 1, 1);
      so(is.agents === made && is.passed === made, `${is.agents} agents, not ${made}, or not all were checked`);
      so(sum(dir, app) === build, "the app is another now");
      console.log(`select-${id}: ${made} agents, all the scripted one; ${calls} calls; stand-ins that ran: none`);
      await remove(home);
    } catch (e) {
      console.log(`NOT SO: ${(e as Error).message}\nits home is kept: ${home}`);
      for (const end of [() => c.gone(), () => clean(home, 1, 0)]) try { await end(); } catch (e) { console.log(`NOT SO: ${(e as Error).message}`); }
      Deno.exit(1);
    }
  }
  const refuses = async (h: Home, all: No[]) => { for (const { args, says } of all) { const r = await h.by("A", "run_team", args); h.so(answers(says, r), `${JSON.stringify(args).slice(0, 300)}: ${r.answer ?? r.none}, not ${says ?? "a refusal of the schema"}`); await h.up(0, "a run with a selection that was refused"); } };
  const first: Chosen = { team: "t0", lead: "codex", member: "cursor" }, two: Chosen = { team: "t0", lead: "codex", member: "claude" };
  await one("first", { teams: [first], sets: [1, 1] }, async (h) => {
    await h.run(first);
    // Who may not: a lead, its member, a child and a task of main's.
    const good = { team: "t0", job: "say", selection: selection(first) };
    for (const [tool, args, who] of [["open_agent", { agent: "claude", name: "ann", prompt: "am:A/ann listen" }, "A/ann"], ["spawn_task", { agent: "claude", name: "job", prompt: "am:A/job listen" }, "A/job"]] as const) { const r = await h.by("A", tool, args); h.so(!r.failed, `${tool}: ${r.answer}`); await h.up(1, tool); await h.listens(who); }
    for (const who of ["A/t0", "A/t0/m", "A/ann", "A/job"]) { const r = await h.by(who, "run_team", good); h.so(answers(NOTOOL, r), `run_team of ${who}: ${r.answer ?? r.none}, not that there is no such tool`); await h.up(0, `run_team of ${who}`); }
  });
  await one("reason", { teams: [{ ...first, plain: true }], sets: [1, 1] }, async (h) => await h.run(first, { reason: "To try it" }));
  await one("plain", { files: theirs, sets: [0, 0] }, async (h) => await refuses(h, refusedPlain));
  await one("no", { files: theirs, sets: [0, 0] }, async (h) => await refuses(h, refusedSelections));
  for (const [name, { settings, no }] of Object.entries(refusedBySettings)) await one(name, { files: theirs, settings: typeof settings === "string" ? settings : JSON.stringify(settings), sets: [0, 0] }, async (h) => await refuses(h, no));
  const set: Chosen[] = [{ team: "s0", lead: "claude", member: "codex" }, { team: "s1", lead: "codex", member: "mine" }, { team: "s2", lead: "mine", member: "claude" }];
  await one("set", { teams: set, settings: JSON.stringify(commands), sets: [3, 3] }, async (h) => { for (const x of set) await h.run(x); });
  for (const keeps of kept) {
    const [role, field, value] = keeps, lead = role === "lead", x: Chosen = { ...two, states: { lead: "confirmed", m: "refused" } };
    await one(`keeps-${role}-${field}`, { files: { [`${project}/t0.md`]: saved(two) }, teams: lead ? [] : [x], how: `+keeps:${value}`, keeps }, async (h) => {
      const r = await h.by("A", "run_team", { team: "t0", job: "am:A/t0 listen", selection: selection(two) });
      await h.up(1, "the lead");
      if (lead) h.so(answers(LEADREFUSED, r), `run_team: ${r.answer}`);
      else {
        h.so(!r.failed, `run_team: ${r.answer}`);
        await h.listens("A/t0");
        const m = await h.by("A/t0", "open_agent", { member: "m", prompt: "am:A/t0/m listen" });
        await h.up(1, "the member");
        h.so(answers(MEMBERREFUSED, m), `open_agent: ${m.answer ?? m.none}`);
      }
    });
  }
  await one("policy", { teams: [{ ...two, states: { lead: "confirmed", m: "refused" } }], ends: JSON.stringify(later), sets: [1, 0] }, async (h) => {
    const r = await h.by("A", "run_team", { team: "t0", job: "am:A/t0 listen", selection: selection(two) });
    h.so(!r.failed, `run_team: ${r.answer}`);
    await h.up(1, "the lead");
    await h.listens("A/t0");
    Deno.writeTextFileSync(`${h.home}/config/chord/settings.json`, JSON.stringify(later));
    const m = await h.by("A/t0", "open_agent", { member: "m", prompt: "say" });
    h.so(answers(POLICY, m), `open_agent: ${m.answer ?? m.none}`);
    await h.up(0, "a member that the settings refuse");
  });
  // Started afresh by those who have clear_agent, and a member closed and opened again. The fresh one is another process, so it says who it is once more, by another name.
  const own: Chosen = { team: "s0", lead: "claude", member: "codex" }, settings = JSON.stringify(commands), ok = async (h: Home, who: string, call: string, args: object) => { const r = await h.by(who, call, args); h.so(!r.failed && !r.none, `${call} by ${who}: ${r.answer ?? r.none}`); };
  await one("clear", { teams: [own], settings, sets: [2, 3] }, async (h) => {
    await h.run(own);
    await ok(h, "A/s0", "clear_agent", { to: "m" });
    await h.up(1, "a selected member started afresh");
    await ok(h, "A/s0", "send_message", { to: "m", text: "am:A/s0/m2 listen" });
    await h.listens("A/s0/m2");
    await ok(h, "A/s0", "close_agent", { to: "m" });
    await ok(h, "A/s0", "open_agent", { member: "m", prompt: "am:A/s0/m3 listen" });
    await h.up(1, "a selected member opened again");
    await h.listens("A/s0/m3");
    await ok(h, "A", "clear_agent", { to: "s0" });
    await h.up(1, "a selected lead started afresh");
    await ok(h, "A", "send_message", { to: "s0", text: "am:A/s0-2 listen" });
    await h.listens("A/s0-2");
  });
  for (let i = 0; i < runtimes.length; i += 6) {
    const teams: Chosen[] = each(runtimes.slice(i, i + 6)), n = teams.length;
    await one(`${i / 6 + 1}`, { teams, sets: [n, teams.filter((x) => !x.alone).length] }, async (h) => { for (const x of teams) { await h.run(x); await ok(h, "A", "close_agent", { to: x.team }); led.add(x.lead); if (!x.alone) joined.add(x.member); } });
  }
  for (const [what, names] of [["a selected lead", led], ["a selected member", joined]] as const) if (!runtimes.every((n) => names.has(n))) { console.log(`NOT SO: not every name as ${what}`); Deno.exit(1); }
  if (!shy.every((n) => led.has(n))) { console.log("NOT SO: not every name that is given no server was a lead"); Deno.exit(1); }
}
