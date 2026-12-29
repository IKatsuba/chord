// What the runs share: builds that can propose a team, and the teams that are proposed in them. Used by shoot.ts, guard.ts, refuse.ts, acp_home.ts and acp_guard.ts and by guard_write.ts.
// IT IS THE BUILD THAT COUNTS, as with monitors and teams: one with propose_team is named in `proposes` of builds.ts; one that has it and is not named is not started at all, and every start of any build here is behind the wall of wall.ts.
import { createHash } from "node:crypto";
import { proposes } from "./builds.ts";
import { type Agent, LEAD, MEMBER, project, type Run, user } from "./teams.ts";
/** Words of the tool's description, the same in both apps. */
const WORDS = "Proposes a team for the person to save";
export function proposed(dir: string, app: string) {
  const bytes = Deno.readFileSync(`${dir}/bin/${app}`), build = createHash("sha256").update(bytes).digest("hex"), has = new TextDecoder("latin1").decode(bytes).includes(WORDS);
  if (proposes[app]?.includes(build)) { if (!has) throw new Error(`${app} (${build}) is named for proposals, and the words of propose_team are not in it: a build that has it would not be known by these words`); return true; }
  if (has) throw new Error(`${app} (${build}) has propose_team and is not named in proposes of builds.ts; nothing was started`);
  return false;
}
export type Proposal = { name: string; description: string; lead: Agent & { instructions?: string }; members: ({ name: string; role: string; instructions: string } & Agent)[]; body: string };
/** What an agent proposes for a run of the guards. No word of it needs a quote in YAML, so its text is known here without a library. */
export const proposal = ({ team, lead, member }: Run): Proposal => ({ name: team, description: "A team of the run", lead: { agent: lead, ...LEAD }, members: [{ name: "m", role: "Does as it is told", agent: member, ...MEMBER, instructions: "Do as you are told." }], body: "Each does as it is told." });
/** The file that chord is to write of it, to the byte. */
export function textOf(p: Proposal) {
  const plain = (s: string) => { if (!/^[A-Za-z0-9][A-Za-z0-9 .-]{0,70}$/.test(s) || /^(true|false|null|yes|no|on|off|[0-9.]+)$/i.test(s) || s.endsWith(" ")) throw new Error(`may need a quote in YAML: ${s}`); return s; };
  const rows = (o: Record<string, string | undefined>, keys: string[], by: string) => keys.flatMap((k) => o[k] === undefined ? [] : [`${by}${k}: ${plain(o[k]!)}`]);
  const members = p.members.flatMap((m) => rows(m, ["name", "role", "agent", "model", "effort", "mode", "instructions"], "    ").map((l, i) => i ? l : l.replace("    ", "  - ")));
  return ["---", ...rows({ description: p.description }, ["description"], ""), "lead:", ...rows(p.lead, ["agent", "model", "effort", "mode", "instructions"], "  "), "members:", ...members, "---", "", p.body, ""].join("\n");
}
export const placeOf = (name: string, at: "project" | "user") => `${at === "user" ? user : project}/${name}.md`;
const ok = proposal({ team: "bad", lead: "codex", member: "codex" });
/** Proposals that the check refuses, so that nobody is asked and nothing is written: agents that chord does not know, a program's path, and names that would lead elsewhere. */
export const refusedProposals: Record<string, unknown>[] = [
  { ...ok, lead: { ...ok.lead, agent: "codx" } }, { ...ok, lead: { ...ok.lead, agent: "/bin/echo" } }, { ...ok, lead: { ...ok.lead, agent: "../x" } },
  { ...ok, members: [{ ...ok.members[0], agent: "codx" }] }, { ...ok, members: [{ ...ok.members[0], agent: "/bin/echo" }] }, { ...ok, members: [{ ...ok.members[0], agent: "../x" }] }, { ...ok, members: [] },
  ...["../x", "a/b", "/tmp/x", ".", "..", "", "X", "a".repeat(200), "main", "x.md"].map((name) => ({ ...ok, name })),
];
/** Why a line of LOG shows no refusal of a proposal, or nothing. An agent without chord's server never asked, so it shows none. */
export type Answer = { failed?: boolean; none?: string; answer?: string; broke?: boolean };
export const unrefused = (l: Answer) => l.broke ? `the call itself broke: ${l.answer}` : l.none ? `it never called: ${l.none}` : l.failed ? undefined : `the answer is ${l.answer}`;
/** Why it does not show that a role was turned away before its first job, or nothing. */
export const undeclined = (l: Answer, role: "lead" | "member") => unrefused(l) ?? (new RegExp(`\\bwas refused before its first job; the attempted ${role} is closing\\.`).test(l.answer ?? "") ? undefined : `the answer is ${l.answer}`);
/** What came to those that were turned away, by LOG as it stands at the end: neither a prompt nor a steer may. */
export const wordsTo = (away: Map<number, string>, log: { pid?: number; prompt?: unknown; steer?: unknown }[]) => log.filter((l) => away.has(l.pid ?? 0) && (l.prompt !== undefined || l.steer !== undefined)).map((l) => `${away.get(l.pid!)} was turned away, and a ${l.prompt !== undefined ? "prompt" : "steer"} came to it`);
type Call = { call: string; of: string; args: Record<string, unknown>; answer?: string; failed?: boolean; none?: string };
// deno-lint-ignore no-explicit-any
type Head = any;
/** As `ran` of teams.ts, for a run that no agent called for: `/team run` of the person or of the client. The lead is known by its record alone. */
export function ranTyped({ team, lead, member, alone }: Run, calls: Call[], heads: Head[]) {
  const wrong: string[] = [], so = (is: unknown, what: string) => { if (!is) wrong.push(`${team}, ${lead} with ${member}: ${what}`); };
  const leads = heads.filter((h) => h.id && h.team === team && !h.task), led = leads[0];
  so(leads.length === 1 && led.agent === lead, `${leads.length} leads are on record, the first of ${led?.agent}`);
  so(!calls.some((c) => c.call === "run_team" && c.args.team === team), "an agent called run_team for it");
  const opened = calls.find((c) => c.call === "open_agent" && c.args.member === "m" && c.of === led?.sessionId), it = opened?.answer && !opened.failed && JSON.parse(opened.answer);
  if (alone) { so(opened?.none, `its lead is to have no server of chord's: ${opened?.answer ?? "never called"}`); return wrong; }
  so(it && it.agent === member && it.name === "m", `open_agent by the lead: ${opened?.answer ?? "never called"}`);
  const of = heads.find((h) => h.id && h.id === (it || undefined)?.id);
  so(of?.agent === member && of?.parent === led?.sessionId && !of?.team && !of?.task, "the member is not on record under its name and its lead");
  return wrong;
}
/** The files of teams that a home has, by their places, with their bytes as text. A folder that is not there has none. */
export function teamFiles(home: string) {
  const all: Record<string, string> = {};
  for (const at of [project, user]) { let there: Deno.DirEntry[] = []; try { there = [...Deno.readDirSync(`${home}/${at}`)]; } catch (e) { if (e instanceof Deno.errors.NotADirectory || !(e instanceof Deno.errors.NotFound) && Deno.lstatSync(`${home}/${at}`).isFile) all[at] = "NO FOLDER: a file"; else if (!(e instanceof Deno.errors.NotFound)) throw e; } for (const e of there) all[`${at}/${e.name}`] = e.isFile ? Deno.readTextFileSync(`${home}/${at}/${e.name}`) : `NO FILE: ${e.isSymlink ? "a link" : "a folder"}`; }
  return all;
}
/** These and no others. */
export const differs = (is: Record<string, string>, want: Record<string, string>) => [...new Set([...Object.keys(is), ...Object.keys(want)])].filter((k) => is[k] !== want[k]).map((k) => `${k}: ${is[k] === undefined ? "is not there" : want[k] === undefined ? "nobody was to write it" : "is not what it is to be"}`);
