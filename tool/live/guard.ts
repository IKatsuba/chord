// The guard for starts by an agent: is every one that open_agent, spawn_task and list_agents with a name bring about the scripted agent, and nothing else?   (from the root)
//   deno run -A tool/live/guard.ts DIR
// The build, DIR/bin/ours, must be one of builds.ts, which says when the guards run.
// One name first, alone; nothing else is begun unless that holds. Then a child, a fork and names that the settings give a command, then all names, one window at a time. The first fault ends it.
// For a build with run_team then the same for teams: one lead and one member alone, files and calls that may start nobody, names that the settings give a command, what each role can start and what not, a fork, and then every name as a lead and as a member. For a build without, the output says that nothing is shown.
// For a build that takes a selection then runs where it picks the runtimes: one alone; calls that may start nobody, each with the answer that is to come; who may not; an agent that does not take the model or the mode; the settings changed under a run; a lead and a member started afresh; and then every name, selected as a lead and as a member where the file has another.
// A name leads to a real program only past two walls: the build, which starts --agent-command for every name, and the PATH, on which each name and each command of chord's tables is a stand-in that writes down that it ran. A stand-in that ran is a fault too, as then the first wall was none.
import { runtimes } from "./runtimes.ts";
import { builds } from "./builds.ts";
import { guards } from "./shots.ts";
import { links, settled, windows } from "./acp_home.ts";
import { guards as teamGuards } from "./team_shots.ts";
import { members, ran, set, teamed } from "./teams.ts";
import { served } from "./given.ts";
import { gate } from "./slash.ts";
import { differs, proposed, ranTyped, teamFiles } from "./proposed.ts";
import { typedGuards } from "./typed.ts";
import { selecting } from "./selected.ts";
import { answers, broken, denied, ranChosen, receipts, selectGuards, setTo, settingsOff, stayed } from "./selects.ts";
const [given, ...rest] = Deno.args, app = "ours", dir = await Deno.realPath(given), here = import.meta.dirname!;
if (rest.length) throw new Error("DIR and nothing else");
const all: Record<string, Set<string>> = { list_agents: new Set(), open_agent: new Set(), spawn_task: new Set() };
const order = [...Object.keys(guards).filter((n) => !/\d$/.test(n)), ...Object.keys(guards).filter((n) => /\d$/.test(n))];
if (order[0] !== "guardfirst") throw new Error("the first is not the first");
/** Every process there is, by its id. An answer without this one is none. */
async function processes() {
  const o = await new Deno.Command("/bin/ps", { args: ["-axww", "-o", "pid=,command="], clearEnv: true, stdout: "piped", stderr: "piped" }).output(), text = new TextDecoder().decode(o.stdout);
  const there = new Map(text.split("\n").filter((l) => l.trim()).map((l) => { const [, pid, command] = l.match(/^\s*(\d+)\s*(.*)$/) ?? []; if (!pid) throw new Error(`ps: ${l}`); return [pid, command] as const; }));
  if (!o.success || !there.get(`${Deno.pid}`)?.includes("guard.ts")) throw new Error(`the processes cannot be read: ${new TextDecoder().decode(o.stderr)}`);
  return there;
}
const bin = `${dir}/bin/${app}`, sum = async () => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await Deno.readFile(bin))), (b) => b.toString(16).padStart(2, "0")).join(""), build = await sum();
console.log(`${app}, sha256 ${build}`);
if (!builds[app]?.includes(build)) { console.log(`NOT SO: this build of ${app} is not named in builds.ts; nothing was started`); Deno.exit(1); }
const teams = teamed(dir, app);
if (!teams) console.log("WITHOUT run_team: no team is run, and NOTHING IS SHOWN FOR ONE");
const writes = proposed(dir, app);
if (writes && !teams) throw new Error("it proposes teams and cannot run one");
gate(dir, app, writes ? ["this guard"] : []);
if (!writes) console.log("WITHOUT propose_team and /team: neither is asked for, and NOTHING IS SHOWN FOR THEM");
const selects = selecting(dir, app);
if (selects && !writes) throw new Error("it takes a selection and has no propose_team");
if (!selects) console.log("WITHOUT a selection: a call with one is refused, and NOTHING IS SHOWN FOR ONE");
// Before shoot.ts uses it.
links(dir);
const led = new Set<string>(), joined = new Set<string>();
/** The same by `/team run`, apart for files of the script and for those that chord wrote. */
const typed = { typed: { led: new Set<string>(), joined: new Set<string>() }, wrote: { led: new Set<string>(), joined: new Set<string>() } };
/** Those that a selection picked. */
const chosen = { led: new Set<string>(), joined: new Set<string>() };
/** So many starts under the names of files. */
let named = 0;
for (const id of [...order, ...teams ? Object.keys(teamGuards) : [], ...writes ? Object.keys(typedGuards) : [], ...selects ? Object.keys(selectGuards) : []]) {
  const home = `${dir}/home/${id}.${app}.80x24`;
  // What an earlier run left proves nothing of this one: it is put away first, unless something of it lives.
  if (await Deno.lstat(home).then(() => true, (e) => { if (e instanceof Deno.errors.NotFound) return false; throw e; })) {
    const old = [...await processes()].filter(([, c]) => c.includes(home));
    if (old.length) throw new Error(`of an earlier ${id} there live ${old.map(([p]) => p).join(" ")}`);
    await Deno.mkdir(`${dir}/kept`, { recursive: true });
    await Deno.rename(home, `${dir}/kept/${id}.${app}.80x24.${Date.now()}`);
  }
  const run = await new Deno.Command(Deno.execPath(), { args: ["run", "-A", "--no-remote", "--no-lock", `${here}/shoot.ts`, dir, id], clearEnv: true, env: { PATH: `${Deno.env.get("PATH")}`, DENO_DIR: `${dir}/deno`, DENO_NO_UPDATE_CHECK: "1", LANES: "1", SIZES: "80x24" }, stdout: "piped", stderr: "piped" }).output();
  const said = new TextDecoder().decode(run.stdout) + new TextDecoder().decode(run.stderr), faults: string[] = [];
  const read = (f: string) => { try { return Deno.readTextFileSync(`${home}/${f}`); } catch (e) { if (e instanceof Deno.errors.NotFound) return ""; throw e; } };
  const so = (ok: boolean, what: string) => { if (!ok) faults.push(what); };
  // Each name is given one task in each of the shots.
  const by = typedGuards[id], picked = selectGuards[id], crew = teamGuards[id] ?? by, { names } = crew ?? picked ?? guards[id], starts = (crew ?? picked ?? guards[id]).starts, pids = (f: string) => read(f).trim().split("\n").filter(Boolean), started = pids("agents"), apps = pids("chords"), checked = read("guarded").split("\n").filter((l) => l === "agent").length;
  const log = read("log").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)), made = log.filter((l) => l.new || l.fork).length, calls = log.filter((l) => l.call);
  const kept = `${home}/state/chord/records`, heads = [...(await Deno.lstat(kept).then(() => true, () => false)) ? Deno.readDirSync(kept) : []].map((e) => JSON.parse(read(`state/chord/records/${e.name}`).split("\n")[0]));
  so(run.success, `shoot.ts: ${said.trim()}`);
  so(!read("ran"), `a stand-in ran: ${read("ran").trim()}`);
  so(!read("refused"), `a start was refused by the guard: ${read("refused").trim()}`);
  so(started.length === starts && checked === starts && made === starts, `${starts} agents, but ${started.length} started, ${checked} checked, ${made} sessions`);
  // Each session by its id: none of a name that is given no server has one, and each other has chord's.
  // Main is the first agent that a window starts. In the shots with `/team run` alone nobody prompts it, so it has no record, and is known by its process: agent.ts writes its pid beside the id of the session it made.
  const first = by ? log.filter((l) => l.new && read(`log.id.${l.new}`) === started[0]) : [];
  if (by) so(first.length === 1, `the first agent, pid ${started[0]}, made ${first.length} sessions, not one`);
  // That of a role that was refused as it came up is judged below, with the rest of it.
  if (!picked?.keeps) faults.push(...served(log, heads, first[0]?.new));
  // A call that never reached chord is no refusal, in no guard.
  faults.push(...broken(calls));
  // Each name came through each tool, and what it brought about says so itself.
  if (crew) {
    faults.push(...crew.teams.flatMap((x) => (by ? ranTyped : ran)(x, calls, heads)), ...set(log, crew.teams));
    const no = calls.filter((c) => c.failed), runs = calls.filter((c) => c.call === "run_team" && !c.failed), roles = heads.filter((h) => h.team).length;
    so(no.length === crew.failed, `${crew.failed} calls were to be refused, and ${no.length} were: ${no.map((c) => c.answer).join("; ")}`);
    so(runs.length === (by ? 0 : crew.teams.length) && roles === crew.teams.length, `${runs.length} runs and ${roles} leads on record, not ${crew.teams.length}`);
    if (id === "guardteamfork" || id === "guardproposefork") so(no.every((c) => /not from a fork/.test(c.answer)), "a fork was refused for something else");
    if (/\d$/.test(id)) for (const x of crew.teams) { const to = by ? typed[by.way] : { led, joined }; to.led.add(x.lead); if (!x.alone) to.joined.add(x.member); }
    // All files of teams, to the byte: those that were there, and those that a yes wrote.
    if (by) faults.push(...differs(teamFiles(home), by.files));
    named += crew.teams.length + members(crew.teams);
  }
  if (picked) {
    // The receipts of main's records alone: a lead that came up has those of its run too.
    const no = calls.filter((c) => c.failed), told = [...Deno.readDirSync(kept)].map((e) => read(`state/chord/records/${e.name}`)).filter((r) => { const h = JSON.parse(r.split("\n")[0]); return !h.parent && !h.id; }).flatMap(receipts), roles = heads.filter((h) => h.team).length;
    so(no.length === picked.refused.length && (picked.ordered ? no.every((c, i) => answers(picked.refused[i], c)) : no.every((c) => picked.refused.some((r) => answers(r, c))) && picked.refused.every((r) => no.some((c) => answers(r, c)))), `${picked.refused.length} calls were to be refused with these words, and ${no.length} were: ${no.map((c, i) => picked.ordered && answers(picked.refused[i], c) ? "" : `${JSON.stringify(c.args).slice(0, 200)}: ${c.answer}, not ${picked.refused[i] ?? "a refusal of the schema"}`).filter(Boolean).join("; ")}`);
    faults.push(...picked.teams.flatMap((x) => ranChosen(x, calls, heads, told)));
    if (picked.denied) { const led = heads.find((h) => h.team); faults.push(...denied(calls, { "the lead": led?.sessionId, "its member": heads.find((h) => h.id && !h.team && h.parent === led?.sessionId)?.sessionId, "a child": heads.find((h) => h.name === "ann" && h.id)?.sessionId, "a task": heads.find((h) => h.task)?.sessionId })); }
    const up: string[] = JSON.parse(Deno.readTextFileSync(`${dir}/${app}/${id}-live.80x24.living`));
    if (picked.keeps) faults.push(...stayed(picked.teams[0] ?? { team: "t0", lead: "codex", member: "claude" }, picked.keeps, { log, heads, told, pid: (s) => read(`log.id.${s}`), up }));
    else { faults.push(...setTo(log, ...picked.sets)); so(roles === picked.leads, `${roles} records of a lead, not ${picked.leads}`); }
    // Nothing but the proposal of a team and the person's yes writes a file of one, and nothing here writes the settings.
    faults.push(...differs(teamFiles(home), picked.files), ...settingsOff(home, picked.settings));
    if (/\d$/.test(id)) for (const x of picked.teams) { chosen.led.add(x.lead); if (!x.alone) chosen.joined.add(x.member); }
    named += picked.teams.length + members(picked.teams);
  }
  const fork = id === "guardfork";
  if (!fork && !crew && !picked) for (const n of guards[id].opened ?? names) so(calls.some((c) => c.call === "open_agent" && c.args.agent === n && !c.failed) && heads.some((h) => h.agent === n && h.id), `${n}: no child, or none on record`);
  for (const n of crew || picked ? [] : names) {
    const of = (tool: string) => calls.filter((c) => c.call === tool && c.args.agent === n);
    so(of("list_agents").some((c) => !c.failed && /"opus"/.test(c.answer)), `${n}: list_agents did not read the scripted agent: ${of("list_agents")[0]?.answer}`);
    so(of("spawn_task").some((c) => !c.failed) && heads.some((h) => h.agent === n && h.task), `${n}: no task, or none on record`);
    if (fork) so(of("open_agent").some((c) => c.failed && /not from a fork/.test(c.answer)), `${n}: a fork's open_agent was not refused`);
    if (/\d$/.test(id)) for (const tool in all) all[tool].add(n);
  }
  so(apps.length === 1, `${apps.length} apps were started, not one`);
  so([...started, ...apps].every((p) => /^\d+$/.test(p)), "a pid is none");
  // The app and its agents by what they wrote down, and whatever else has the home of the run in its command.
  const lives = async () => [...await processes()].filter(([p, c]) => started.includes(p) || apps.includes(p) || c.includes(home)).map(([p, c]) => `${p} ${c.slice(0, 80)}`).concat((await windows(home)).map((p) => `${p} a window`));
  const still = await settled(lives);
  so(!still.length, `still there: ${still.join("; ")}`);
  so(await sum() === build, `${bin} is another now`);
  console.log(`${id}: ${names.join(" ")}: ${started.length} agents, all the scripted one; ${calls.length} calls; stand-ins that ran: ${read("ran").trim() || "none"}`);
  if (faults.length) { console.log(faults.map((f) => `NOT SO: ${f}`).join("\n")); Deno.exit(1); }
}
if (teams) for (const [what, names] of [["a lead", led], ["a member", joined], ...writes ? (["typed", "wrote"] as const).flatMap((w) => [[`a lead by /team run, ${w}`, typed[w].led], [`a member by /team run, ${w}`, typed[w].joined]] as const) : [], ...selects ? [["a selected lead", chosen.led], ["a selected member", chosen.joined]] as const : []] as const) if (!runtimes.every((n) => names.has(n))) { console.log(`NOT SO: not every name as ${what}`); Deno.exit(1); }
for (const [tool, names] of Object.entries(all)) if (!runtimes.every((n) => names.has(n))) { console.log(`NOT SO: not every name by ${tool}`); Deno.exit(1); }
console.log(`all ${runtimes.length} names, by ${Object.keys(all).join(", ")}, started the scripted agent and nothing else${teams ? `; every name as a lead and as a member too, ${named} starts by the files of teams` : "; NOTHING IS SHOWN FOR run_team"}${writes ? "; as both by /team run too, from files of the script and from files that chord wrote" : "; NOTHING IS SHOWN FOR propose_team and /team"}${selects ? "; as both by a selection too, where the file has another name" : "; NOTHING IS SHOWN FOR a selection"}`);
