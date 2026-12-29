// All scenes that shoot.ts can play: those of the guards, and the window's from its start to its resume.
import type { Shot, Step } from "./shot.ts";
import { runtimes } from "./runtimes.ts";
import { guards as monitorGuards } from "./monitor_shots.ts";
import { guards as teamGuards, monitored } from "./team_shots.ts";
import { typedGuards } from "./typed.ts";
import { selectGuards } from "./selects.ts";
import { writes } from "./writes.ts";
import { whole } from "./window_shots.ts";
const t = (type: string, after?: number): Step => ({ type, after }), snap = (snap: string, at?: number): Step => ({ snap, at }), wait = (wait: number): Step => ({ wait });
const enter = t("\r"), CTRLD = t("\x04"), ONE = ["80x24"], say = (s: string) => [t(s), wait(250), enter, wait(450)], leave: Step[] = [CTRLD, wait(1200)], F = "steer+load+resume+forks";
export const shots: Record<string, Shot> = { whole, ...Object.fromEntries([teamGuards, typedGuards, selectGuards, writes, monitored, monitorGuards].flatMap((all) => Object.entries(all as Record<string, { shot: Shot }>)).map(([n, { shot }]) => [n, shot])) };

/* The guard for starts by an AGENT, by open_agent, spawn_task and list_agents with a name. guard.ts runs them, the first alone, and reads what came of each. `starts` is how many agents there must be, main and forks with them; `opened` the runtimes that open_agent is asked for, where they are not the names. */
export const guards: Record<string, { names: string[]; starts: number; opened?: string[] }> = {};
const by = (tool: string, args: Record<string, string>) => `call:${tool}?${new URLSearchParams(args)}`, times = (n: number): Step[] => Array.from({ length: n }, () => wait(1000));
const words = (...w: string[]) => w.join(" ");
/** Each name by each of the three: read, opened and closed again, and given a task. */
const thrice = (n: string, i: number) => words(by("list_agents", { agent: n }), by("open_agent", { agent: n, name: `g${i}`, prompt: "say" }), "wait:900", by("close_agent", { to: `g${i}` }), by("spawn_task", { agent: n, name: `t${i}`, prompt: "say" }), "wait:900");
const guard = (id: string, names: string[], starts: number, prompts: string[], more: Partial<Shot> = {}, seconds = 4) => { guards[id] = { names, starts }; shots[id] = { sizes: ONE, how: F, agent: "fake", ...more, steps: [...prompts.flatMap((p) => [...say(p), ...times(seconds)]), snap("end"), ...leave] }; };
guard("guardfirst", ["codex"], 4, [thrice("codex", 0)], {}, 6);
// By a child, which reads and gives a task, and by a fork. The child is of another runtime: one that has a session open is not started to be read.
guard("guardchild", ["codex"], 4, [by("open_agent", { agent: "claude", name: "ann", prompt: words(by("list_agents", { agent: "codex" }), by("spawn_task", { agent: "codex", prompt: "say" })) })], {}, 7);
guards.guardchild.opened = ["claude"];
guard("guardfork", ["cursor"], 4, ["say", "/fork twig", words(by("list_agents", { agent: "cursor" }), by("spawn_task", { agent: "cursor", prompt: "say" }), by("open_agent", { agent: "cursor", prompt: "say" }))]);
// A command that the settings give for a name is not taken either.
guard("guardset", ["claude", "codex"], 7, [["claude", "codex"].map(thrice).join(" ")], { settings: { agents: { claude: { command: ["claude", "--real"] }, codex: { command: ["codex", "--real"] } } } }, 10);
const six = Array.from({ length: Math.ceil(runtimes.length / 6) }, (_, i) => runtimes.slice(i * 6, i * 6 + 6));
six.forEach((names, i) => guard(`guard${i + 1}`, names, 1 + 3 * names.length, [names.map(thrice).join(" ")], {}, 24));
