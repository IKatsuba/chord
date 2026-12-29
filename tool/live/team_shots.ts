// The scenes of guard.ts and of guard_monitor.ts with a team.
import type { Shot, Step } from "./shot.ts";
import { runtimes } from "./runtimes.ts";
import { each, fileOf, LEAD, MEMBER, members, project, type Run as Is, team, user } from "./teams.ts";
const t = (type: string, after?: number): Step => ({ type, after }), snap = (snap: string, at?: number): Step => ({ snap, at }), wait = (wait: number): Step => ({ wait });
const enter = t("\r"), CTRLD = t("\x04"), say = (s: string) => [t(s), wait(250), enter, wait(450)], F = "steer+load+resume+forks", ONE = ["80x24"];
const by = (tool: string, args: Record<string, string>) => `call:${tool}?${new URLSearchParams(args)}`, run = (team: string, job: string) => by("run_team", { team, job }), opens = (prompt = "say", member = "m") => by("open_agent", { member, prompt });
const seconds = (n: number): Step[] => Array.from({ length: n }, () => wait(1000));
/* Those of guard.ts, `teams` are the runs there must have been, each a lead and a member, or a lead alone; `starts` all agents of the shot, main with them; `failed` how many calls must have been refused, and no other may be. */
export const guards: Record<string, { names: string[]; teams: Is[]; starts: number; failed: number; shot: Shot }> = {};
const files = (all: Is[], at = project) => Object.fromEntries(all.map((x) => [`${at}/${x.team}.md`, fileOf(x)]));
const guard = (id: string, names: string[], teams: Is[], starts: number, failed: number, prompts: string[], more: Partial<Shot>, last: number) => guards[id] = { names, teams, starts, failed, shot: { sizes: ONE, how: F, agent: "fake", ...more, steps: [...prompts.flatMap((p) => [...say(p), ...seconds(last)]), snap("end"), CTRLD, wait(1200)] } };
const all = (teams: Is[]) => teams.map((x) => run(x.team, opens())).join(" ");
{
  const one = each(["codex"]);
  guard("guardteamfirst", ["codex"], one, 3, 0, [all(one)], { files: files(one) }, 6);
  // Commands that the settings give for a name, and a name that they alone have; one file in the user's folder.
  const set: Is[] = [{ team: "s0", lead: "claude", member: "codex" }, { team: "s1", lead: "codex", member: "mine" }, { team: "s2", lead: "mine", member: "claude" }];
  guard("guardteamset", ["claude", "codex", "mine"], set, 7, 0, [all(set)], { files: { ...files([set[0], set[2]]), ...files([set[1]], user) }, settings: { agents: { mine: { command: ["codex", "--real"] }, claude: { command: ["claude", "--real"] }, codex: { command: ["codex", "--real"] } } } }, 12);
  // What each role can start and what it cannot. A lead and its member read a name and give a task, and neither can run a team, nor the lead open one by an agent's name, nor the member open anyone; a child of main's cannot run one, and a fork is refused. A name that has a session open is not started to be read.
  const not = [run("t0", "say"), by("open_agent", { agent: "claude", prompt: "say" })].join(" ");
  const role: Is = { team: "t0", lead: "codex", member: "cursor" }, ask = (agent: string) => `${by("list_agents", { agent })} ${by("spawn_task", { agent, prompt: "say" })}`;
  guard("guardteamroles", ["codex"], [role], 8, 5, [`${run("t0", `${ask("gemini")} ${not} ${opens(`${ask("goose")} ${not}`)}`)} wait:6000 ${by("open_agent", { agent: "claude", name: "ann", prompt: run("t0", "say") })}`], { files: files([role]) }, 14);
  guard("guardteamfork", ["codex"], [], 2, 2, ["say", "/fork twig", not], { files: files(one) }, 3);
}
// Every name, once as a lead and once as a member.
for (let i = 0; i < runtimes.length; i += 6) { const names = runtimes.slice(i, i + 6), teams = each(names); guard(`guardteam${i / 6 + 1}`, names, teams, 1 + teams.length + members(teams), 0, [all(teams)], { files: files(teams) }, 26); }
/* Those of ./guard_monitor.ts: a command of a lead's and one of a member's. */
const mon = (word: string) => by("monitor", { run: word, description: `the ${word}` });
const held = (words: string): Shot => ({ sizes: ONE, how: F, files: files(each(["codex"])), steps: [...say(words), wait(8000), { left: "live" }, CTRLD, { ended: 8 } as unknown as Step, wait(300), snap("end"), { left: "gone" }] });
export const monitored: Record<string, { shot: Shot; runs: string[]; by: "lead" | "member"; live?: number }> = {
  guardmonlead: { shot: held(`${run("t0", `${mon("three")} say`)} say`), runs: ["three"], by: "lead" },
  guardmonmember: { shot: held(`${run("t0", opens(`${mon("hold")} say`))} say`), runs: ["hold"], by: "member", live: 2 },
};
