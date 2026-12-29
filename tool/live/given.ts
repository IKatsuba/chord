// Which servers each session was given, read from LOG and the records of a run: guard.ts, acp_guard.ts and cloud.ts judge by this.
import { shy } from "./runtimes.ts";
// deno-lint-ignore no-explicit-any
type Any = any;
export type Head = { sessionId: string; agent: string; name?: string; task?: unknown; team?: unknown; parent?: string };
export type Given = { session: string; agent: string; name: string; way: "session/new" | "session/load" | "session/resume" | "session/fork"; servers: Any[] };
/** Each time that a session was made or opened again, with whose it is by its record. A session that has none has `agent` "". */
export function given(log: Any[], heads: Head[]): Given[] {
  let forks = 0;
  return log.flatMap((l) => {
    const way = l.new ? "session/new" : l.fork ? "session/fork" : l["session/load"] ? "session/load" : l["session/resume"] ? "session/resume" : undefined;
    if (!way) return [];
    const session: string = l.new ?? l["session/load"] ?? l["session/resume"] ?? `${l.fork.sessionId}-f${++forks}`, head = heads.find((h) => h.sessionId === session), servers = l.fork ? l.fork.mcpServers : l.servers;
    if (!Array.isArray(servers)) throw new Error(`${way} ${session}: its servers are not in LOG`);
    return [{ session, agent: head?.agent ?? "", name: head?.name ?? "", way, servers } as Given];
  });
}
/** Chord's own server, as it was given with its key. */
export const chords = (s: Any) => s.type === "http" && /^chord(-\d+)?$/.test(s.name) && !!s.headers?.some((h: Any) => h.name === "Authorization" && h.value === "THE KEY");
/** What is wrong: a session without a record, which list_agents makes to read what an agent offers, has no server; every session on record of a name that is given no server has none at all, and every other one has chord's, once. So a name that wrongly gets one is found, and so is a name that wrongly gets none.
 * `first`: the session that the first agent process of a window made, which chord starts as main. A main that nobody prompted, as where only `/team run` was typed, has no record, for that begins with its first prompt. It is main only if a lead's record names it as its parent too, or if there is no other session and no record at all; then it is to be given chord's server, once. With `first` any other session without a record is a fault, with a server or without: nothing in such a window makes one. */
export function served(log: Any[], heads: Head[], first?: string) {
  const all = given(log, heads), wrong: string[] = [];
  for (const h of heads) if (h.sessionId && !all.some((g) => g.session === h.sessionId)) wrong.push(`${h.agent} ${h.name ?? ""} ${h.sessionId}: on record, and no session of LOG`);
  const leads = heads.filter((h) => h.team), named = leads.length ? leads.every((h) => h.parent === first) : !heads.length && all.length === 1, main = named ? first : undefined;
  for (const g of all) if (!g.agent && g.way === "session/new" && g.session === main) { if (g.servers.length !== 1 || !chords(g.servers[0])) wrong.push(`main, ${g.way} ${g.session}: is to be given chord's server, once, and was given ${g.servers.map((s) => s.name).join(", ") || "none"}`); } else if (!g.agent) { if (first !== undefined || g.servers.length) wrong.push(`${g.way} ${g.session}: nobody's by the records, and was given ${g.servers.map((s) => s.name).join(", ") || "no server"}`); } else {
    const n = g.servers.filter(chords).length, who = `${g.agent}${g.name && ` ${g.name}`}, ${g.way} ${g.session}`;
    if (shy.includes(g.agent) ? g.servers.length : n !== 1) wrong.push(`${who}: ${shy.includes(g.agent) ? "is to be given no server" : "is to be given chord's server, once"}, and was given ${g.servers.map((s) => s.name).join(", ") || "none"}`);
  }
  return wrong;
}
