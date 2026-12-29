// The proposals of guard_write.ts in a window: what is asked, what the person does, and the one file that may come of it. Data only.
import type { Shot, Step } from "./shot.ts";
import { type Proposal, proposal, placeOf, textOf } from "./proposed.ts";
import { proposes } from "./typed.ts";
const t = (type: string, after?: number): Step => ({ type, after }), wait = (wait: number): Step => ({ wait }), snap = (snap: string): Step => ({ snap }), some = (o: object) => o as unknown as Step;
const enter = t("\r"), CTRLD = t("\x04"), esc = t("\x1b", 400), listed = (at: string) => some({ listed: at });
export const NEW: Proposal = proposal({ team: "bugfix", lead: "codex", member: "claude" });
/** What stands there before a change. */
export const OLD: Proposal = { ...NEW, body: "It was another way." };
/** One that no proposal names: it is to stay as it is. */
export const KEPT = textOf({ ...NEW, name: "kept" });
export type Place = "project" | "user";
export const given = (at?: Place): Record<string, string> => ({ [placeOf("kept", "project")]: KEPT, "config/chord/settings.json": '{"theme":"dark"}\n', ...(at ? { [placeOf("bugfix", at)]: textOf(OLD) } : {}) });
export type Write = { at?: Place; writes?: Place; shot: Shot };
export const writes: Record<string, Write> = {};
const ask = (call = "call") => [t(`${proposes(NEW as unknown as Record<string, unknown>).replace(/^call/, call)} ${call === "call" ? "say" : "wait:2500 giveup say"}`), wait(250), enter, wait(450)];
/** `ends`: what the person does with the box up; chord is told to go after it, unless that was it. */
const one = (id: string, is: Omit<Write, "shot">, ends: Step[], { call = "call", leaves = false } = {}) => writes[id] = { ...is, shot: { sizes: ["80x24"], how: "steer+load+resume", agent: "fake", files: given(is.at), steps: [listed("before"), ...ask(call), some({ until: `${is.at ? "Replace" : "Save"} team bugfix?` }), wait(400), snap("box"), listed("box"), ...ends, ...(leaves ? [] : [wait(900), snap("end"), CTRLD]), some({ ended: 8 }), wait(300), listed("after")] } };
one("writeproject", { writes: "project" }, [t("1")]);
one("writeuser", { writes: "user" }, [t("2")]);
one("writeno", {}, [t("3")]);
one("writeesc", {}, [esc]);
one("writereplace", { at: "project", writes: "project" }, [t("1")]);
one("writereplaceuser", { at: "user", writes: "user" }, [t("1")]);
one("writereplaceno", { at: "project" }, [t("2")]);
one("writereplaceesc", { at: "user" }, [esc]);
// The agent takes its call back while the box is up.
one("writegiveup", {}, [wait(3000)], { call: "calls" });
one("writequit", {}, [CTRLD, wait(300), CTRLD], { leaves: true });
one("writeterm", {}, [some({ signal: "TERM" })], { leaves: true });
one("writehangup", { at: "project" }, [some({ hangup: true })], { leaves: true });
