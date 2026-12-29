// The scenes of guard_monitor.ts: a command goes out only by its word in commands.ts. `runs`: which are to have run, in all.
import type { Shot, Step } from "./shot.ts";
const t = (type: string, after?: number): Step => ({ type, after }), snap = (snap: string, at?: number): Step => ({ snap, at }), wait = (wait: number): Step => ({ wait });
const enter = t("\r"), CTRLD = t("\x04"), say = (s: string) => [t(s), wait(250), enter, wait(450)], F = "steer+load+resume+forks";
const q = (args: Record<string, string>) => new URLSearchParams(args).toString(), open = (name: string, prompt = "say", agent = "claude") => `call:open_agent?${q({ agent, name, prompt })}`;
const mon = (run: string, more: Record<string, string> = {}) => `call:monitor?${q({ run, description: `the ${run}`, ...more })}`;
const guarded = (steps: Step[], seconds: number, early: Step[] = []): Shot => ({ sizes: ["80x24"], how: F, steps: [...steps, ...early, wait(seconds * 1000), { left: "live" }, CTRLD, { ended: 8 } as unknown as Step, wait(300), snap("end"), { left: "gone" }] });
/** `by`: whose command it is. `early`: so many of its processes at least are up while its shell still is. `live`: so many of its processes at least are up when chord is told to leave. */
export const guards: Record<string, { shot: Shot; runs: string[]; by?: "child" | "fork"; early?: number; live?: number }> = {
  // One harmless command and nothing else.
  guardmon: { shot: guarded(say(`${mon("one")} say`), 3), runs: ["one"] },
  // By a child, and by a fork.
  guardmonchild: { shot: guarded(say(`${open("ann", `${mon("three")} say`)} say`), 5), runs: ["three"], by: "child" },
  guardmonfork: { shot: guarded([...say("say"), ...say("/fork twig"), wait(1500), ...say(`${mon("three")} say`)], 4), runs: ["three"], by: "fork" },
  // Still up when chord leaves: one that goes by TERM, one that ignores it, one that has started others.
  guardmonhold: { shot: guarded(say(`${mon("hold")} say`), 2), runs: ["hold"], live: 2 },
  guardmondeaf: { shot: guarded(say(`${mon("deaf")} say`), 2), runs: ["deaf"], live: 2 },
  guardmonbrood: { shot: guarded(say(`${mon("brood")} say`), 2), runs: ["brood"], live: 5 },
  // Its shell ends by itself and leaves one behind that ignores TERM: chord ends the group then, with KILL after two seconds, so nobody is there when chord leaves.
  guardmonleaves: { shot: guarded(say(`${mon("leaves")} say`), 7, [wait(1500), { left: "early" }]), runs: ["leaves"], early: 2 },
};
