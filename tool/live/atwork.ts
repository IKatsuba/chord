// A team at work in a window of ./window.ts, for leaving.ts and crash.ts: its file, and what each of its agents does. Data, and the wait until all of it is up.
// The run has a selection, so its receipt is on record; it changes no runtime, as the agent there offers no settings that could be confirmed.
import { sleep, type Window } from "./window.ts";
import { team } from "./teams.ts";
type Call = [string, Record<string, unknown>];
export type Work = { files: Record<string, string>; sessions: number; calls: number; monitors: number };
/** Main runs the team and then does `main`; the lead opens `members` of them, and it and each of them does `then`. `owns`: each of the team has a task and a monitor that say nothing. `first`: what the first of the members does in place of `then`. `watched`: another monitor that says nothing. */
export function work(members: number, then: string, main: string, owns = false, first = then, watched: "quiet" | "heedless" = "quiet"): Work {
  const names = ["tester", "reader", "writer", "keeper"].slice(0, members), has = (who: string): Call[] => owns ? [["spawn_task", { agent: "claude", name: `Task of ${who}`, prompt: "run 40" }], ["monitor", { run: watched, description: `of ${who}` }]] : [];
  const crew: Record<string, { calls: Call[]; then: string }> = {
    main: { calls: [["run_team", { team: "docs", job: "crew lead", selection: { reason: "As it is saved" } }]], then: main },
    lead: { calls: [...names.map((member): Call => ["open_agent", { member, prompt: `crew ${member}` }]), ...has("docs")], then },
    ...Object.fromEntries(names.map((n, i) => [n, { calls: has(n), then: i ? then : first }])),
  };
  const all = 1 + members;
  return { files: { "work/.chord/teams/docs.md": team({ agent: "codex" }, Object.fromEntries(names.map((n) => [n, { agent: "claude" }]))), "crew.json": JSON.stringify(crew) }, sessions: 1 + all * (owns ? 2 : 1), calls: 1 + members + all * (owns ? 2 : 0), monitors: owns ? all : 0 };
}
/** Types the prompt that begins all of it, and waits until every call has its answer, none of them failed, and every agent of the team has said its first word. When Enter was sent, and the log. */
export async function begin(w: Window, is: Work) {
  await w.until("main's session", async () => await w.sessions() === 1);
  const at = await w.line("crew main"), others = is.sessions - 1;
  await w.until("the team at work", async () => {
    const log = await w.log(), bad = log.find((l) => l.called && l.failed);
    if (bad) throw new Error(`${w.app}: ${bad.called} failed: ${bad.failed}; its home is ${w.home}`);
    const main = log.find((l) => l.session)?.session;
    return log.filter((l) => l.called).length === is.calls && new Set(log.filter((l) => l.spoke && l.in !== main).map((l) => l.in)).size === others;
  }, 40_000);
  await sleep(300);
  const log = await w.log(), sessions = new Set(log.filter((l) => l.session).map((l) => l.session)).size, monitors = (await w.read("monitors")).split("\n").filter(Boolean).length;
  if (sessions !== is.sessions || monitors !== is.monitors) throw new Error(`${w.app}: ${sessions} sessions and ${monitors} monitors, not ${is.sessions} and ${is.monitors}; its home is ${w.home}`);
  return { at, log };
}
