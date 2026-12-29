// One window from its start to its resume: a reply, permissions, a plan, a message queued and steered, a child, a fork, a monitor, a team, the theme, the cost, and the same session gone on with.
import type { Shot, Step } from "./shot.ts";
import { LEAD, MEMBER, project, team, user } from "./teams.ts";
const t = (type: string, after?: number): Step => ({ type, after }), snap = (snap: string, at?: number): Step => ({ snap, at }), wait = (wait: number): Step => ({ wait });
const esc = t("\x1b", 150), enter = t("\r"), up = t("\x1b[A"), down = t("\x1b[B"), CTRLO = t("\x0f"), CTRLD = t("\x04"), say = (s: string) => [t(s), wait(250), enter, wait(450)];
const files = {
  [`${project}/bugfix.md`]: team({ agent: "claude", model: "opus", effort: "high" }, { tester: { agent: "codex", ...MEMBER }, coder: { agent: "claude", model: "sonnet" } }),
  [`${user}/docs.md`]: team({ agent: "codex", ...LEAD }, { writer: { agent: "claude" } }),
};
const by = (tool: string, args: Record<string, string>) => `call:${tool}?${new URLSearchParams(args)}`, member = (name: string, prompt: string) => by("open_agent", { member: name, prompt });
/** Main has the team run: a member that asks, one that works, a lead that works. */
const first = `${by("run_team", { team: "bugfix", job: `${member("tester", "asks:diff hold")} ${member("coder", "hold")} hold` })} say`;
const list = (n: number) => [down, wait(150), ...Array.from({ length: n }, () => down), wait(150)];
export const whole: Shot = {
  sizes: ["120x40", "80x24"], how: "steer+load+resume+forks", files,
  steps: [
    snap("window"), ...say("think:hidden text:words tool:output tool:diff say"), wait(300), snap("talk"), CTRLO, wait(300), snap("opened"), CTRLO, wait(200),
    ...say("ask:diff say"), wait(400), snap("asks"), t("1"), wait(600), snap("allowed"), ...say("ask:diff say"), wait(400), esc, wait(600), snap("denied"),
    ...say("put:cursor say"), wait(500), snap("plan"), t("1"), wait(600), snap("planyes"),
    ...say("hold"), ...say("say queued"), snap("queued"), t("\t"), wait(500), snap("steered"), esc, wait(700), snap("stopped"),
    ...say("/new claude --name ann"), wait(1500), snap("child"), ...say("text:words say"), snap("childtalk"), ...list(0), snap("list"), esc, wait(200),
    // A fork is of main or of a fork, so main is gone to first; and back to it from the fork.
    down, wait(150), up, up, wait(150), snap("up"), enter, wait(400), snap("main"), ...say("/fork twig"), wait(1500), snap("fork"), ...say("say forked"), snap("forktalk"),
    down, wait(150), up, up, up, wait(150), enter, wait(400), snap("back"),
    ...say(`call:monitor?${new URLSearchParams({ run: "ticks", description: "the ticks" })} say`), wait(1500), snap("monitor"), wait(4000), snap("ticked"),
    ...say(first), wait(6000), snap("team"), ...list(0), snap("teamrows"), esc, wait(200),
    ...say("/theme"), wait(300), down, wait(150), snap("themes"), enter, wait(400), snap("themed"), ...say("/status"), snap("status"), ...say("/cost"), snap("cost"),
    ...list(1), snap("row"), t("x"), wait(300), snap("x"), t("x"), wait(900), snap("closed"), esc, wait(200),
    CTRLD, wait(2500), snap("left"), { again: "--continue" }, wait(900), snap("resumed"), ...say("text:words say"), snap("goeson"), CTRLD, wait(2000), snap("end"),
  ],
};
