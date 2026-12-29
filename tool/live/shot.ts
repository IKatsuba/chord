// What a scene is: how the window is started, what is typed, and when the screen is taken. shoot.ts plays them; shots.ts has them all.
import type { Line } from "./records.ts";
export type Step = { type: string; after?: number } | { signal: "TSTP" | "CONT" | "TERM" | "KILL" | "HUP" | "INT" } | { snap: string; at?: number } | { wait: number } | { size: string } | { until: string } | { sh: string } | { again: string } | { clip: string } | { edit: string } | { hangup: true } | { left: string } | { back: string } | { edited: true } | { read: true };
export type Keys = Record<string, Record<string, string | null>>;
export type Shot = { steps: Step[]; how?: string; args?: string; bare?: boolean; records?: Record<string, Line[] | string>; keys?: Keys; sizes?: string[]; env?: string; before?: string; nostart?: boolean; agent?: string; settings?: Record<string, unknown> | string; clip?: string; edit?: string; ground?: string; path?: string; job?: true; page?: true; raw?: string; early?: string; openfails?: true; files?: Record<string, unknown> };
/** A keybindings file. */
export const file = (keys: Keys) => JSON.stringify({ bindings: Object.entries(keys).map(([context, bindings]) => ({ context, bindings })) }, null, 1);
