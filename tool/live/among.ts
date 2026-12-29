// Whether a key of chord's server stands in a text. The key itself is known to nobody here: agent.ts writes down the SHA-256 of each that it was given. A key is a UUID, so each UUID of the text is summed and compared.
import { createHash } from "node:crypto";
const uuid = /[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}/gi;
const sum = (s: string) => createHash("sha256").update(s).digest("hex"), dashed = (s: string) => s.replaceAll("-", "").toLowerCase().replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
export const sums = (log: string) => new Set(log.trim().split("\n").filter(Boolean));
export const ids = (text: string) => [...text.matchAll(uuid)].map(([u]) => u);
export const among = (text: string, keys: Set<string>) => ids(text).some((u) => keys.has(sum(dashed(u))) || keys.has(sum(u)));
