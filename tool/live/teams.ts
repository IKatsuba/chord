// What stands before a team's run in a run of the scripts, shared by shoot.ts, guard.ts, refuse.ts, acp_home.ts and acp_guard.ts.
// ONE CALL OF AN AGENT STARTS A LEAD, AND THE LEAD ITS MEMBERS, by the names of real programs that a file gives. So:
// - The files of a run are made here, in words of no one, and written into its own fresh folders alone: `work/.chord/teams` and `config/chord/teams` of its home. The app's HOME, XDG_CONFIG_HOME and working folder are of the run, so it can read no others. shoot.ts and acp_home.ts look that no link leads out of these folders.
// - It is the build that counts, as with monitors: one with run_team is named in `teams` of builds.ts; one that has it and is not named is not started at all.
import { createHash } from "node:crypto";
import { teams } from "./builds.ts";
import { shy } from "./runtimes.ts";
import { selecting } from "./selected.ts";
/** Words of the tool's description. */
const WORDS = "Hands a saved team a job.";
export function teamed(dir: string, app: string) {
  // Every script asks this before it starts anything, so one that takes a selection and is not named for it stops here.
  const selected = selecting(dir, app);
  const bytes = Deno.readFileSync(`${dir}/bin/${app}`), build = createHash("sha256").update(bytes).digest("hex"), has = new TextDecoder("latin1").decode(bytes).includes(WORDS);
  if (teams[app]?.includes(build)) { if (!has) throw new Error(`${app} (${build}) is named for teams, and the words of run_team are not in it: a build that has it would not be known by these words`); return true; }
  if (selected) throw new Error(`${app} (${build}) is named for a selection and not for teams; nothing was started`);
  if (has) throw new Error(`${app} (${build}) has run_team and is not named for teams in builds.ts; nothing was started`);
  return false;
}
/** Where a run has its team files, under its home. */
export const project = "work/.chord/teams", user = "config/chord/teams";
export type Agent = { agent: string; model?: string; effort?: string; mode?: string };
/** What the scripted agent offers and is not on by itself: that it was set to them shows that the file's own went to it. */
export const LEAD = { model: "sonnet", effort: "low", mode: "acceptEdits" }, MEMBER = { model: "haiku", effort: "medium", mode: "plan" };
const rows = (a: Agent, by: string) => (["agent", "model", "effort", "mode"] as const).flatMap((k) => a[k] === undefined ? [] : [`${by}${k}: ${JSON.stringify(a[k])}`]);
/** A team's file. */
export const team = (lead: Agent, members: Record<string, Agent>) => ["---", "description: A team of the run", "lead:", ...rows(lead, "  "), "members:", ...Object.entries(members).flatMap(([name, a]) => [`  - name: ${name}`, "    role: Does as it is told", ...rows(a, "    "), "    instructions: Do as you are told."]), "---", "", "Each does as it is told.", ""].join("\n");
/** A run of the guards. `alone`: its lead is given no server of chord's, so it can open nobody. */
export type Run = { team: string; lead: string; member: string; alone?: true };
/** For the guards: `tI` of each name, led by it, with one member `m` of the name after it. Where the lead can open nobody a run `tIb` of another lead has that member. So each name leads and is a member. */
export const each = (names: string[]): Run[] => names.flatMap((lead, i) => {
  const member = names[(i + 1) % names.length], other = names.find((n) => !shy.includes(n));
  if (!shy.includes(lead)) return [{ team: `t${i}`, lead, member }];
  if (!other) throw new Error("nobody here can open a member");
  return [{ team: `t${i}`, lead, member, alone: true as const }, { team: `t${i}b`, lead: other, member }];
});
export const fileOf = ({ lead, member }: Run) => team({ agent: lead, ...LEAD }, { m: { agent: member, ...MEMBER } });
/** Lines for the check of a run that is asked before each start: the folders of the teams and all that is in them are of the run, and no link. `no` is the check's own. */
export const own = (home: string) => `for d in '${home}/${project}' '${home}/${user}'; do
  [ ! -L "$d" ] || no "$1" "$d is a link"
  if [ -d "$d" ]; then [ "$(cd "$d" && pwd -P)" = "$d" ] || no "$1" "$d is no folder of the run"; for f in "$d"/*; do [ ! -L "$f" ] || no "$1" "$f is a link"; done; fi
done`;
type Call = { call: string; of: string; args: Record<string, unknown>; answer?: string; failed?: boolean; none?: string };
// deno-lint-ignore no-explicit-any
type Head = any;
/** What must be so of a run of `team`: run_team answered with its lead, the lead's open_agent with the member, and both are on record under the names of the file. Of a lead without a server, that it could call nothing. Gives what is not. `lines` is all of LOG. */
export function ran({ team, lead, member, alone }: Run, calls: Call[], heads: Head[]) {
  const wrong: string[] = [], so = (ok: unknown, what: string) => { if (!ok) wrong.push(`${team}, ${lead} with ${member}: ${what}`); };
  const run = calls.find((c) => c.call === "run_team" && c.args.team === team && !c.failed), is = run?.answer && JSON.parse(run.answer);
  so(is?.agent === lead && is?.team === team, `run_team: ${run ? run.answer : calls.find((c) => c.call === "run_team" && c.args.team === team)?.answer ?? "never called"}`);
  const led = heads.find((h) => h.id && h.id === is?.id);
  so(led?.agent === lead && led?.team === team && !led?.task, "the lead is not on record under its name");
  const opened = calls.find((c) => c.call === "open_agent" && c.args.member === "m" && c.of === led?.sessionId), it = opened?.answer && !opened.failed && JSON.parse(opened.answer);
  if (alone) { so(opened?.none, `its lead is to have no server of chord's: ${opened?.answer ?? "never called"}`); return wrong; }
  so(it && it.agent === member && it.name === "m", `open_agent by the lead: ${opened?.answer ?? "never called"}`);
  const of = heads.find((h) => h.id && h.id === (it || undefined)?.id);
  so(of?.agent === member && of?.parent === led?.sessionId && !of?.team && !of?.task, "the member is not on record under its name and its lead");
  return wrong;
}
/** How many of these runs have a member. */
export const members = (runs: Run[]) => runs.filter((x) => !x.alone).length;
/** The model, effort and mode of the file went to each lead and member. */
export const set = (log: { set?: string }[], runs: Run[]) => [[LEAD, runs.length], [MEMBER, members(runs)]].flatMap(([a, n]) => Object.entries(a as object).flatMap(([k, v]) => { const times = log.filter((l) => l.set === `${k}=${v}`).length; return times === n ? [] : [`${k} ${v} was set ${times} times, not ${n}`]; }));
