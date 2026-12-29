// Records written by hand for the shots, lines of chord's own format. `@WORK@` is the folder of the run's session.
// In a shot: { records: { "file name without .jsonl": lines or the whole text } }.
export type Line = Record<string, unknown> & { type: string };
const min = 60_000, now = Date.now();
/** The text of a record with its times moved, as if it had been written for `to` and not for the moment this file was loaded: a run takes minutes, and the ages are on the screens. */
export const moved = (text: string, to: number) => text.replace(/"at":(\d{13})/g, (_, at) => `"at":${+at - now + to}`);
/** So many minutes ago. */
export const ago = (minutes: number) => now - minutes * min;
export const session = (id: string, minutes: number, more: object = {}): Line => ({ type: "session", version: 1, sessionId: id, agent: "fake", cwd: "@WORK@", at: ago(minutes), ...more });
export const opened = (minutes: number): Line => ({ type: "opened", at: ago(minutes) });
export const state = (options: object = { mode: "default", model: "opus", effort: "high", fast: "off" }, more: object = {}): Line => ({ type: "state", model: "opus", mode: "default", options, ...more });
export const prompt = (turnId: string, text: string, minutes: number, more: object = {}): Line => ({ type: "prompt", turnId, at: ago(minutes), prompt: text, images: 0, ...more });
export const update = (turnId: string, u: object, more: object = {}): Line => ({ type: "update", turnId, update: u, ...more });
export const says = (turnId: string, text: string, more: object = {}): Line => update(turnId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text } }, more);
export const titled = (turnId: string, title: string | null): Line => update(turnId, { sessionUpdate: "session_info_update", title });
export const renamed = (title: string, minutes: number, more: object = {}): Line => ({ type: "renamed", title, at: ago(minutes), ...more });
export const result = (turnId: string, result: object = { status: "completed", stopReason: "end_turn" }): Line => ({ type: "result", turnId, result });
/** As encodeRecord writes them. */
export const lines = (all: Line[]) => all.map((l) => JSON.stringify(l) + "\n").join("");
/** A session of some turns, its first prompt `text`, last used so many minutes ago. */
export const turns = (id: string, text: string, minutes: number, n = 1, more: object = {}): Line[] => [session(id, minutes + n, more), opened(minutes + n), state(),
  ...Array.from({ length: n }, (_, i) => [prompt(`t${i}`, i ? `${text} ${i + 1}` : text, minutes + n - 1 - i), says(`t${i}`, `Answer ${i + 1}.`), result(`t${i}`)]).flat()];
