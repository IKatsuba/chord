// The shots of guard.ts for a build with propose_team and `/team`: every name led by `/team run` as the person types it, from a file that the script wrote and once more from one that chord wrote after a yes.
import type { Shot, Step } from "./shot.ts";
import { runtimes } from "./runtimes.ts";
import { each, fileOf, LEAD, MEMBER, members, project, type Run, team, user } from "./teams.ts";
import { placeOf, type Proposal, proposal, refusedProposals, textOf } from "./proposed.ts";
const t = (type: string, after?: number): Step => ({ type, after }), wait = (wait: number): Step => ({ wait }), snap = (snap: string): Step => ({ snap }), until = (until: string) => ({ until }) as unknown as Step;
const enter = t("\r"), CTRLD = t("\x04"), CTRLU = t("\x15"), esc = t("\x1b", 150), say = (s: string) => [t(s), wait(250), enter, wait(450)], seconds = (n: number) => Array.from({ length: n }, () => wait(1000));
const by = (tool: string, args: Record<string, string>) => `call:${tool}?${new URLSearchParams(args)}`, opens = (prompt = "say") => by("open_agent", { member: "m", prompt });
/** In the words of agent.ts: a key that ends with `:` has JSON. */
export const proposes = (p: Record<string, unknown>) => by("propose_team", Object.fromEntries(Object.entries(p).map(([k, v]) => typeof v === "string" ? [k, v] : [`${k}:`, JSON.stringify(v)])));
export type Typed = { names: string[]; teams: Run[]; starts: number; failed: number; way: "typed" | "wrote"; files: Record<string, string>; shot: Shot };
/** `teams` are the runs there must have been, all by `/team run`; `files` all files of teams that there must be in the end, to the byte; `failed` how many calls must have been refused, and no other may be. */
export const typedGuards: Record<string, Typed> = {};
const guard = (id: string, is: Omit<Typed, "shot" | "files">, files: Record<string, string>, wrote: Record<string, string>, steps: Step[], more: Partial<Shot> = {}) => typedGuards[id] = { ...is, files: { ...files, ...wrote }, shot: { sizes: ["80x24"], how: "steer+load+resume+forks", agent: "fake", files, ...more, steps: [...steps, snap("end"), CTRLD, wait(1200)] } };
const files = (all: Run[], at = project) => Object.fromEntries(all.map((x) => [`${at}/${x.team}.md`, fileOf(x)]));
const run = (x: Run) => say(`/team run ${x.team} ${opens()}`);
/** One proposal, its box and the key for the project or for every project, by turns. */
const saves = (x: Run, i: number): Step[] => [...say(`${proposes(proposal(x) as unknown as Record<string, unknown>)} say`), until(`Save team ${x.team}?`), wait(300), t(i % 2 ? "2" : "1"), wait(900)];
const written = (all: Run[]) => Object.fromEntries(all.map((x, i) => [placeOf(x.team, i % 2 ? "user" : "project"), textOf(proposal(x))]));
const count = (all: Run[]) => 1 + all.length + members(all);
{
  const one = each(["codex"]);
  guard("guardtypedfirst", { names: ["codex"], teams: one, starts: 3, failed: 0, way: "typed" }, files(one), {}, [...run(one[0]), ...seconds(6)]);
  guard("guardwrotefirst", { names: ["codex"], teams: one, starts: 3, failed: 0, way: "wrote" }, {}, written(one), [...saves(one[0], 0), ...run(one[0]), ...seconds(6)]);
  // Nothing of these starts anyone. The box is emptied after each, as a name that is offered is only put into it.
  const no = { ...files(one), [`${project}/unknown.md`]: team({ agent: "codx", ...LEAD }, { m: { agent: "codex", ...MEMBER } }), [`${project}/member.md`]: team({ agent: "codex", ...LEAD }, { m: { agent: "codx", ...MEMBER } }), [`${user}/program.md`]: team({ agent: "/bin/echo" }, { m: { agent: "codex" } }) };
  const words = ["/team", "/team list", "/team nothing", "/team new", "/team show", "/team show t0", "/team show nobody", "/team show unknown", "/team stop", "/team stop t0", "/team run", "/team run t0", "/team run nobody say", "/team run unknown say", "/team run member say", "/team run program say", "/team run ../teams/t0 say", "/team run T0 say", "/team RUN t0 say"];
  guard("guardtypedno", { names: [], teams: [], starts: 1, failed: 0, way: "typed" }, no, {}, words.flatMap((w) => [...say(w), esc, CTRLU]));
  // The check refuses each, so there is no box and no file. Each is typed when the one before has its answer: typed at a fixed pace they queue, and the window is closed before the last are sent.
  guard("guardproposeno", { names: [], teams: [], starts: 1, failed: refusedProposals.length, way: "wrote" }, {}, {}, [...refusedProposals.flatMap((p, i) => [...say(`${proposes(p)} say`), { answered: i + 1 } as unknown as Step]), ...seconds(2)]);
  // Commands that the settings give for a name, and a name that they alone have.
  const set: Run[] = [{ team: "s0", lead: "claude", member: "codex" }, { team: "s1", lead: "codex", member: "mine" }, { team: "s2", lead: "mine", member: "claude" }], settings = { agents: { mine: { command: ["codex", "--real"] }, claude: { command: ["claude", "--real"] }, codex: { command: ["codex", "--real"] } } };
  guard("guardtypedset", { names: ["claude", "codex", "mine"], teams: set, starts: 7, failed: 0, way: "typed" }, { ...files([set[0], set[2]]), ...files([set[1]], user) }, {}, [...set.flatMap(run), ...seconds(12)], { settings });
  guard("guardwroteset", { names: ["claude", "codex", "mine"], teams: set, starts: 7, failed: 0, way: "wrote" }, {}, written(set), [...set.flatMap(saves), ...set.flatMap(run), ...seconds(12)], { settings });
  // Who may not propose: a lead, its member and a child of main's have no such tool, and a fork is refused. Nobody is asked, nothing is written.
  const bad: Proposal = proposal({ team: "bad", lead: "codex", member: "codex" }), asks = proposes(bad as unknown as Record<string, unknown>), role: Run = { team: "t0", lead: "codex", member: "cursor" };
  guard("guardproposeroles", { names: ["codex"], teams: [role], starts: 4, failed: 3, way: "typed" }, files([role]), {}, [...say(`/team run t0 ${asks} ${opens(asks)}`), ...seconds(5), ...say(by("open_agent", { agent: "claude", name: "ann", prompt: asks })), ...seconds(6)]);
  guard("guardproposefork", { names: ["codex"], teams: [], starts: 2, failed: 1, way: "wrote" }, {}, {}, [...say("say"), ...seconds(1), ...say("/fork twig"), ...seconds(3), ...say(asks), ...seconds(3)]);
}
for (let i = 0; i < runtimes.length; i += 6) {
  const names = runtimes.slice(i, i + 6), teams = each(names), n = i / 6 + 1;
  guard(`guardtyped${n}`, { names, teams, starts: count(teams), failed: 0, way: "typed" }, files(teams), {}, [...teams.flatMap(run), ...seconds(22)]);
  guard(`guardwrote${n}`, { names, teams, starts: count(teams), failed: 0, way: "wrote" }, {}, written(teams), [...teams.flatMap(saves), ...teams.flatMap(run), ...seconds(22)]);
}
