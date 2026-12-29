// What the guards ask of a build that takes a selection, for ./guard.ts (`selectGuards`, shots) and acp_selects.ts (the same calls over `chord acp`). Data, and the two checks that both use.
// THE FILE OF EACH TEAM NAMES OTHER RUNTIMES THAN THE SELECTION, with the model, effort and mode that the scripted agent is on by itself. So a lead or a member on record under the selected name, set to the selected values, shows that the selection's went and not the file's.
import type { Shot, Step } from "./shot.ts";
import { runtimes } from "./runtimes.ts";
import { chords, given, served } from "./given.ts";
import { each, fileOf, LEAD, MEMBER, members, project, type Run, team, user } from "./teams.ts";
// deno-lint-ignore no-explicit-any
type Any = any;
/** What agent.ts is on before anybody sets it. */
const PLAIN = { model: "opus", effort: "high", mode: "default" };
/** Another name than this one: each has its own, and none is led or joined by the one that is selected. */
export const other = (name: string) => runtimes[(runtimes.indexOf(name) + 7) % runtimes.length];
/** The file of a run whose selection changes both roles. */
export const saved = ({ lead, member }: Run) => team({ agent: other(lead), ...PLAIN }, { m: { agent: other(member), ...PLAIN } });
export const selection = ({ lead, member }: Run) => ({ reason: "To try it", lead: { agent: lead, ...LEAD }, members: { m: { agent: member, ...MEMBER } } });
/** The files that the calls below go by. `t0` is led by codex and has codex as its member, `eight` has as many members as a team can. */
export const base: Run = { team: "t0", lead: "codex", member: "codex" };
export const files: Record<string, string> = {
  [`${project}/t0.md`]: fileOf(base),
  [`${project}/eight.md`]: team({ agent: "codex", ...LEAD }, Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`m${i}`, { agent: "codex", ...MEMBER }]))),
  [`${project}/unknown.md`]: team({ agent: "codx", ...LEAD }, { m: { agent: "codex", ...MEMBER } }),
  [`${project}/member.md`]: team({ agent: "codex", ...LEAD }, { m: { agent: "codx", ...MEMBER } }),
  [`${user}/program.md`]: team({ agent: "/bin/echo" }, { m: { agent: "codex" } }),
};
/** A call of run_team that is to start nobody, and the answer. Without `says` the schema refuses it, each app in words of its own. */
export type No = { args: Record<string, unknown>; says?: string | RegExp };
/** The five of `guardteamno` that have no selection, which a build that takes one refuses as well. */
export const refusedPlain: No[] = [...["unknown", "member", "program"].map((team) => ({ args: { team, job: "say" }, says: new RegExp(`^\\S+/${team}\\.md is not a team chord can run: \\S`) })), ...["nobody", "../teams/t0"].map((team) => ({ args: { team, job: "say" }, says: `No team named ${team} · list_teams lists them` }))];
const reason = "To try it", no = (selection: unknown, says?: string, more: Record<string, unknown> = {}): No => ({ args: { team: "t0", job: "say", selection, ...more }, says });
const CHOOSE = "No run started. Choose a supported configuration.", INVALID = "Invalid run selection. No run started.";
const roles = [["lead", LEAD, (choice: object) => ({ reason, lead: choice })], ["m", MEMBER, (choice: object) => ({ reason, members: { m: choice } })]] as const;
/** For each role once: what it is to be, and what is said of it. */
const both = (of: (is: { model: string; effort: string; mode: string }) => object, says: (role: string) => string): No[] => roles.map(([role, is, put]) => no(put(of(is)), says(role)));
/** Agents that nobody knows. Each has a model, an effort and a mode beside it, so that no check before that of the name can refuse it. */
const nobody = ["codx", "/bin/echo", "/bin/echo hello", "codex --real", "../x", "npx"];
const outside = (field: string) => (role: string) => `${role}.${field}: the choice is outside the configured allowlist. ${CHOOSE}`;
/** Without settings of its own. */
export const refusedSelections: No[] = [
  // The schema, at each level.
  no(null), no("x"), no([]), no({}), no({ lead: { agent: "claude", ...LEAD } }), no({ reason: "" }), no({ reason: "a".repeat(501) }), no({ reason: 1 }), no({ reason, more: 1 }), no({ reason, lead: null }), no({ reason, members: null }),
  ...both((is) => ({ agent: "claude", ...is, more: "x" }), () => "").map(({ args }) => ({ args })), ...both((is) => ({ agent: "", ...is }), () => "").map(({ args }) => ({ args })), ...both((is) => ({ agent: "a".repeat(129), ...is }), () => "").map(({ args }) => ({ args })),
  // What the schema lets through.
  no({ reason: "   " }, INVALID), no({ reason }, INVALID, { more: "x" }), no({ reason, lead: { agent: "claude", ...LEAD } }, INVALID, { more: "x" }),
  no({ reason, members: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`m${i}`, { model: "haiku" }])) }, INVALID, { team: "eight" }),
  no({ reason, members: { nobody: { agent: "claude", ...MEMBER } } }, "Unknown selected member nobody. No run started."),
  ...nobody.flatMap((agent) => both((is) => ({ agent, ...is }), (role) => `${role}.agent: the selected runtime is not configured. ${CHOOSE}`)),
  // Another runtime keeps nothing of the file.
  ...(["model", "mode", "effort"] as const).flatMap((field) => both((is) => ({ agent: "claude", ...is, [field]: undefined }), (role) => `${role}.${field}: a runtime change requires an explicit destination value. ${CHOOSE}`)),
  ...both(() => ({ agent: "claude" }), (role) => `${role}.model: a runtime change requires an explicit destination value. ${CHOOSE}`),
  // Files that no run can come of, and none at all.
  ...["unknown", "member"].map((team) => no({ reason }, "The saved team is invalid. No run started.", { team })), no({ reason, lead: { agent: "claude", ...LEAD } }, "The saved team is invalid. No run started.", { team: "program" }), no({ reason }, "No team named nobody · list_teams lists them", { team: "nobody" }), no({ reason }, "No team named ../teams/t0 · list_teams lists them", { team: "../teams/t0" }),
];
const unread = "Team selection settings could not be validated. Correct the settings before selecting a team.", good = { reason, lead: { agent: "claude", ...LEAD }, members: { m: { agent: "claude", ...MEMBER } } };
/** With settings: a list of what may be chosen, each kind of list empty, and settings that cannot be read, in two ways.
 * NOT HERE, as it cannot be shown: a runtime whose command the settings give in a form that chord refuses. In a build that these scripts may start every name is started by --agent-command, which goes before the settings' own command, so none is refused for it. The words of that refusal are for the tests of both apps. */
export const refusedBySettings: Record<string, { settings: unknown; no: No[] }> = {
  list: {
    settings: { teamSelection: { constraints: { agents: ["codex", "claude", "cursor"], models: { codex: ["sonnet", "haiku"], claude: [] }, modes: { codex: ["acceptEdits", "plan"], cursor: [] } } } },
    no: [
      ...both((is) => ({ agent: "gemini", ...is }), outside("agent")), ...both(() => ({ model: "opus" }), outside("model")), ...both(() => ({ mode: "default" }), outside("mode")),
      ...both((is) => ({ agent: "claude", ...is }), outside("model")), ...both((is) => ({ agent: "cursor", ...is }), outside("mode")),
    ],
  },
  none: { settings: { teamSelection: { constraints: { agents: [] } } }, no: [no({ reason }, outside("agent")("lead")), no(good, outside("agent")("lead"))] },
  broken: { settings: "{", no: [no({ reason }, unread), no(good, unread)] },
  wrong: { settings: { teamSelection: { constraints: { agents: "codex" } } }, no: [no({ reason }, unread), no(good, unread)] },
};
/** What a caller that is not main says of a good one: only a fork has the tool, and is refused in these words. */
export const FORK = /not from a fork/;
/** Commands that the settings give for a name, and a name that they alone have. */
export const commands = { agents: { mine: { command: ["codex", "--real"] }, claude: { command: ["claude", "--real"] }, codex: { command: ["codex", "--real"] } } };
/** What the agent does not take, and who is refused for it. */
export const kept = [["lead", "model", "sonnet"], ["lead", "mode", "acceptEdits"], ["m", "model", "haiku"], ["m", "mode", "plan"]] as const;
/** The settings that are written while a run is open: its member's runtime is not among them any more. */
export const later = { teamSelection: { constraints: { agents: ["codex"] } } };
export const LEADREFUSED = /^Team launch [0-9a-f]{8} was refused before its first job; the attempted lead is closing\./, MEMBERREFUSED = "m was refused before its first job; the attempted member is closing.", POLICY = "m.agent: the choice is outside the configured allowlist. This member was not started.";
/** The words of a refused call: for a run with a receipt they stand in a JSON. */
export const wordsOf = (answer = ""): string => { try { return JSON.parse(answer).error ?? answer; } catch { return answer; } };
/** What the server says of a call that its schema refuses, and of a tool that the caller does not have. The same in both apps, and nothing else is taken for one: least of all a call that never reached it. */
export const SCHEMA = /^Invalid arguments for tool 'run_team': JsonSchemaValidationException: \S/, NOTOOL = /^Tool 'run_team' not found$/;
type Call = { call: string; of: string; args: Record<string, unknown>; answer?: string; failed?: boolean; none?: string; code?: number; broke?: true };
/** Is this call refused as it was to be? Without `says` by the schema. */
export const answers = (says: string | RegExp | undefined, c?: Call) => !!c?.failed && !c.broke && !c.none && (typeof says === "string" ? wordsOf(c.answer) === says : (says ?? SCHEMA).test(wordsOf(c.answer))) && (says !== NOTOOL || c.code === -32602);
/** Calls that never came to chord's server or whose answer was lost: no guard may take one for a refusal. */
export const broken = (calls: Call[]) => calls.filter((c) => c.broke).map((c) => `a call of ${c.call} by ${c.of} came to nothing: ${c.answer}`);
/** Of `who`, each by its session, one call of run_team and no more, refused as there is no such tool for it. */
export const denied = (calls: Call[], who: Record<string, string | undefined>) => Object.entries(who).flatMap(([name, session]) => { const its = calls.filter((c) => c.call === "run_team" && c.of === session); return session && its.length === 1 && answers(NOTOOL, its[0]) ? [] : [`${name}, ${session ?? "not on record"}: run_team ${its.map((c) => c.answer ?? c.none).join("; ") || "was never called"}`]; });
/** What is wrong with the settings of a home: the project has none, and the user's are these bytes, or not there. */
export function settingsOff(home: string, want?: string) {
  const at = (f: string) => { try { return Deno.lstatSync(`${home}/${f}`).isFile ? Deno.readTextFileSync(`${home}/${f}`) : "no file"; } catch (e) { if (e instanceof Deno.errors.NotFound) return undefined; throw e; } }, wrong: string[] = [];
  if (at("work/.chord/settings.json") !== undefined) wrong.push("the project has settings, and nobody was to write them");
  if (at("config/chord/settings.json") !== want) wrong.push(want === undefined ? "the user has settings, and nobody was to write them" : "the user's settings are not what they are to be");
  return wrong;
}
/** Every receipt in the records of a run, in the order of the lines, by the record each stands in. */
export const receipts = (text: string): Any[] => text.split("\n").filter((l) => l.includes('"receipt"')).flatMap((l) => { const r = JSON.parse(l), found: Any[] = []; const walk = (x: Any) => { if (x && typeof x === "object") { if (x.receipt && typeof x.receipt === "object") found.push(x.receipt); Object.values(x).forEach(walk); } }; walk(r); return found; });
/** A run with a selection. `of` is what its file has for each role. `states`: how each role is to stand in the last receipt of main's record. */
export type Chosen = Run & { plain?: true; states?: { lead: string; m: string } };
/** What must be so of a run whose lead or member was asked for a value and stayed on another. The refused session is the one that began last: it was given chord's server alone, it was asked for the value itself, no prompt ever came to it, its process alone is gone while all others are up, and the receipt says that it was refused, for this and with what it was on.
 * It may have no record, and that alone is let pass: gives also what `served` has against all others. `pid`: the process of a session. `up`: the agents that lived before chord was told to go. */
export function stayed(x: Chosen, [role, field, value]: typeof kept[number], { log, heads, told, pid, up }: { log: Any[]; heads: Any[]; told: Any[]; pid: (session: string) => string; up: string[] }) {
  const wrong: string[] = [], so = (ok: unknown, what: string) => { if (!ok) wrong.push(`${x.team}, ${role} stays on its ${field}: ${what}`); };
  const sessions: string[] = log.filter((l) => l.new).map((l) => l.new), its = sessions.at(-1)!, all = given(log, heads).filter((g) => g.session === its), calls = log.filter((l) => l.call);
  so(sessions.length === (role === "lead" ? 2 : 3), `${sessions.length} sessions began`);
  so(all.length === 1 && all[0].servers.length === 1 && chords(all[0].servers[0]), `it was given ${JSON.stringify(all.map((g) => g.servers))}, not chord's server alone`);
  so(log.some((l) => l.of === its && l.set === `${field}=${value}`) && !log.some((l) => l.of !== its && l.set === `${field}=${value}`), "it alone was to be asked for it");
  so(!log.some((l) => l.of === its && (l.prompt !== undefined || l.steer !== undefined)), "a prompt came to it");
  const others = sessions.slice(0, -1).map(pid), own = pid(its);
  so(/^\d+$/.test(own) && others.every((p) => /^\d+$/.test(p)) && [...up].sort().join(" ") === [...others].sort().join(" "), `up are ${up.join(" ") || "none"}, not ${others.join(" ")}; it is ${own}`);
  const run = calls.find((c) => c.call === "run_team"), id = run?.answer && JSON.parse(run.answer).id, last = told.filter((r) => r.runId === id).at(-1), is = last?.roles.find((r: Any) => r.name === role), agent = role === "lead" ? x.lead : x.member;
  so(id && is?.state === "refused" && is.planned?.agent === agent && is.actual?.agent === agent && is.actual[field] === PLAIN[field] && is.note === `${role}.${field}: the runtime did not confirm the requested ${field} ${value}.`, `the receipt: ${JSON.stringify(is)}`);
  const servers = served(log, heads);
  return [...wrong, ...heads.some((h) => h.sessionId === its) ? servers : servers.filter((w) => !w.startsWith(`session/new ${its}: nobody's by the records`))];
}
/** What must be so of a run that started: the lead and the member are on record under the names of the selection, and the last receipt says for each what was saved, what was planned and that it came up on it. `opened`: the member is there. A role that was cleared has a record for each session, so all of its records count. */
export function ranChosen(x: Chosen, calls: Call[], heads: Any[], all: Any[]) {
  const wrong: string[] = [], so = (ok: unknown, what: string) => { if (!ok) wrong.push(`${x.team}, ${x.lead} with ${x.member}: ${what}`); };
  const run = calls.find((c) => c.call === "run_team" && c.args.team === x.team && !c.failed && !c.none), is = run?.answer && JSON.parse(run.answer);
  so(is?.agent === x.lead && is?.team === x.team && is?.receipt?.runId === is?.id, `run_team: ${run?.answer ?? calls.find((c) => c.call === "run_team" && c.args.team === x.team)?.answer ?? "never called"}`);
  const led = heads.filter((h) => h.id && h.id === is?.id);
  so(led.length && led.every((h) => h.agent === x.lead && h.team === x.team && !h.task), "the lead is not on record under the name that was selected");
  const opened = calls.filter((c) => c.call === "open_agent" && c.args.member === "m" && led.some((h) => h.sessionId === c.of)), good = opened.filter((c) => !c.failed && !c.none).map((c) => JSON.parse(c.answer!));
  if (x.alone) so(opened.length && opened.every((c) => c.none), `its lead is to have no server of chord's: ${opened[0]?.answer ?? "never called"}`);
  else {
    const m = x.states?.m ?? "confirmed";
    if (m === "planned") so(!opened.length, "its member was never to be asked for");
    else so(m === "confirmed" ? good.length && good.every((o) => o.agent === x.member && o.name === "m") : !good.length, `open_agent by the lead: ${opened.map((c) => c.answer).join("; ") || "never called"}`);
    for (const o of good) { const of = heads.filter((h) => h.id === o.id); so(of.length && of.every((h) => h.agent === x.member && led.some((l) => l.sessionId === h.parent) && !h.team && !h.task), "the member is not on record under the name that was selected, or not under its lead"); }
  }
  const last = all.filter((r) => r.runId === is?.id).at(-1);
  so(last, "it has no receipt on record");
  const wants = [["lead", x.lead, LEAD, x.states?.lead ?? "confirmed"], ["m", x.member, MEMBER, x.states?.m ?? (x.alone ? "planned" : "confirmed")]] as const;
  for (const [name, agent, values, state] of last ? wants : []) {
    const role = last.roles.find((r: Any) => r.name === name), like = (a: Any, b: Any) => ["agent", "model", "effort", "mode"].every((k) => (a?.[k] ?? null) === (b?.[k] ?? null)), plan = { agent, ...values };
    so(role?.state === state && like(role?.planned, plan) && like(role?.saved, x.plain ? plan : { agent: other(agent), ...PLAIN }) && (state !== "confirmed" || like(role?.actual, plan)), `the receipt for ${name}: ${JSON.stringify(role)}`);
  }
  return wrong;
}
/** How many times each value of the selection is to have been set, for so many starts of a lead and of a member. */
export const setTo = (log: { set?: string }[], leads: number, joined: number) => ([[LEAD, leads], [MEMBER, joined]] as const).flatMap(([of, n]) => Object.entries(of).flatMap(([k, v]) => { const times = log.filter((l) => l.set === `${k}=${v}`).length; return times === n ? [] : [`${k} ${v} was set ${times} times, not ${n}`]; }));

/* The shots of guard.ts. */
const t = (type: string, after?: number): Step => ({ type, after }), wait = (wait: number): Step => ({ wait }), snap = (snap: string): Step => ({ snap }), step = (s: object) => s as unknown as Step;
const enter = t("\r"), CTRLD = t("\x04"), down = t("\x1b[B"), up = t("\x1b[A"), say = (s: string) => [t(s), wait(250), enter, wait(450)], seconds = (n: number) => Array.from({ length: n }, () => wait(1000));
const by = (tool: string, args: Record<string, unknown>) => `call:${tool}?${new URLSearchParams(Object.entries(args).map(([k, v]) => typeof v === "string" ? [k, v] : [`${k}:`, JSON.stringify(v)]))}`;
const opens = (prompt = "say") => by("open_agent", { member: "m", prompt }), run = (x: Run, job: string, is: object = selection(x)) => by("run_team", { team: x.team, job, selection: is });
/** The Nth row of the list from the one that is shown, and into it. */
const pick = (n: number): Step[] => [down, wait(100), ...Array.from({ length: Math.abs(n) }, () => n < 0 ? up : down), wait(150), enter, wait(400)];
/** `starts`: all agents of the shot. `refused`: the answers of the calls that are to fail, and no other may; in the order of the calls where `ordered`. `sets`: starts of a lead and of a member that were set to the selection's values. `leads`: records of a lead. `keeps`: a role that stays on what it was; how far its start came and whether it has a record is then not asked, but the rest is. `denied`: a lead, its member, a child and a task have called run_team and have no such tool. `settings`: the bytes of the file in the end. */
export type Selected = { names: string[]; teams: Chosen[]; starts: number; refused: (string | RegExp | undefined)[]; ordered?: true; sets: [lead: number, member: number]; leads: number; keeps?: typeof kept[number]; denied?: true; settings?: string; files: Record<string, string>; shot: Shot };
export const selectGuards: Record<string, Selected> = {};
const guard = (id: string, is: Partial<Selected> & { teams: Chosen[]; starts: number }, steps: Step[], more: Partial<Shot> = {}) => {
  const n = is.teams.length, put = is.files ?? Object.fromEntries(is.teams.map((x, i) => [`${i % 2 ? user : project}/${x.team}.md`, x.plain ? fileOf(x) : saved(x)])), settings = more.settings === undefined ? undefined : typeof more.settings === "string" ? more.settings : JSON.stringify(more.settings);
  selectGuards[id] = { names: [...new Set(is.teams.flatMap((x) => [x.lead, x.member]))], refused: [], sets: [n, members(is.teams)], leads: n, settings, ...is, files: put, shot: { sizes: ["80x24"], how: "steer+load+resume+forks", agent: "fake", ...more, files: put, steps: [...steps, snap("end"), step({ living: "live" }), CTRLD, wait(1200)] } };
};
/** Each is typed when the one before has its answer. */
const refuses = (id: string, all: No[], settings?: unknown) => guard(id, { teams: [], starts: 1, refused: all.map((x) => x.says), ordered: true, files }, [...all.flatMap((x, i) => [...say(`${by("run_team", x.args)} say`), step({ answered: i + 1 })]), ...seconds(2)], settings === undefined ? {} : { settings: settings as Shot["settings"] });
{
  const one: Chosen = { team: "t0", lead: "codex", member: "cursor" }, two: Chosen = { team: "t0", lead: "codex", member: "claude" };
  guard("guardselectfirst", { teams: [one], starts: 3 }, [...say(run(one, opens())), ...seconds(6)]);
  // Of a reason alone comes the saved team, each role as the file has it.
  guard("guardselectreason", { teams: [{ ...one, plain: true }], starts: 3 }, [...say(run(one, opens(), { reason })), ...seconds(6)]);
  refuses("guardselectplain", refusedPlain);
  refuses("guardselectno", refusedSelections);
  for (const [name, { settings, no }] of Object.entries(refusedBySettings)) refuses(`guardselect${name}`, no, settings);
  // Who may not: a lead, its member, a child of main's and a task have no such tool, and a fork is refused.
  const asks = run(one, "say");
  guard("guardselectroles", { teams: [one], starts: 5, refused: [NOTOOL, NOTOOL, NOTOOL, NOTOOL], denied: true }, [...say(run(one, `${asks} ${opens(asks)}`)), ...seconds(6), ...say(`${by("open_agent", { agent: "claude", name: "ann", prompt: asks })} ${by("spawn_task", { agent: "claude", prompt: asks })}`), ...seconds(8)]);
  guard("guardselectfork", { teams: [], starts: 2, refused: [FORK], files: { [`${project}/t0.md`]: saved(one) } }, [...say("say"), ...seconds(1), ...say("/fork twig"), ...seconds(3), ...say(asks), ...seconds(3)]);
  // Names whose command the settings give, and one that they alone have.
  const set: Chosen[] = [{ team: "s0", lead: "claude", member: "codex" }, { team: "s1", lead: "codex", member: "mine" }, { team: "s2", lead: "mine", member: "claude" }];
  guard("guardselectset", { teams: set, starts: 7 }, [...say(set.map((x) => run(x, opens())).join(" ")), ...seconds(12)], { settings: commands });
  // An agent that answers and stays on what it was: it has no job, and it has gone while chord is still up.
  for (const keeps of kept) {
    const [role, field, value] = keeps, lead = role === "lead";
    guard(`guardselectkeeps${role}${field}`, { teams: lead ? [] : [{ ...two, states: { lead: "confirmed", m: "refused" } }], names: ["codex"], keeps, files: { [`${project}/t0.md`]: saved(two) }, starts: lead ? 2 : 3, refused: [lead ? LEADREFUSED : MEMBERREFUSED], leads: lead ? 0 : 1 }, [...say(`${run(two, opens(by("list_teams", {})))} say`), ...seconds(9)], { how: `steer+load+resume+forks+keeps:${value}` });
  }
  // The settings change while the lead is up, and its member may not start any more.
  guard("guardselectpolicy", { teams: [{ ...two, states: { lead: "confirmed", m: "refused" } }], starts: 2, refused: [POLICY], sets: [1, 0], settings: JSON.stringify(later) }, [...say(run(two, `cue:go ${opens()}`)), ...seconds(4), { sh: `printf '%s' '${JSON.stringify(later)}' > "$CONFIG/settings.json"; touch "$HOME/log.cue.go"` }, ...seconds(3)]);
  // Started afresh: by the lead, by main, by the person in the box of each, and a member closed and opened again. Each fresh session has a prompt, so that it is on record.
  const own: Chosen = { team: "s0", lead: "claude", member: "codex" }, tell = (to: string) => by("send_message", { to, text: "say" }), again = (id: string, is: Partial<Selected> & { starts: number; sets: [number, number]; leads: number }, steps: Step[]) => guard(id, { teams: [own], ...is }, steps, { settings: commands });
  again("guardselectclearmember", { starts: 4, sets: [1, 2], leads: 1 }, [...say(run(own, `${opens()} wait:1500 ${by("clear_agent", { to: "m" })} ${tell("m")} say`)), ...seconds(10)]);
  again("guardselectclearlead", { teams: [{ ...own, states: { lead: "confirmed", m: "planned" } }], starts: 3, sets: [2, 0], leads: 2 }, [...say(`${run(own, "say")} wait:2500 ${by("clear_agent", { to: "s0" })} ${tell("s0")} say`), ...seconds(9)]);
  again("guardselectreopened", { starts: 4, sets: [1, 2], leads: 1 }, [...say(run(own, `${opens()} wait:1500 ${by("close_agent", { to: "m" })} ${opens()} say`)), ...seconds(10)]);
  again("guardselectcleartyped", { starts: 5, sets: [2, 2], leads: 2 }, [...say(`${run(own, `${opens()} say`)} say`), ...seconds(7), ...pick(2), ...say("/clear"), ...seconds(3), ...say("say"), wait(600), ...pick(-1), ...say("/clear"), ...seconds(3), ...say("say"), ...seconds(2)]);
}
// Every name, once selected as a lead and once as a member, where the file has another.
for (let i = 0; i < runtimes.length; i += 6) { const teams = each(runtimes.slice(i, i + 6)); guard(`guardselect${i / 6 + 1}`, { teams, starts: 1 + teams.length + members(teams) }, [...say(teams.map((x) => run(x, opens())).join(" ")), ...seconds(28)]); }
