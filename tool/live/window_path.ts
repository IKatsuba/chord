// One window from its start to its resume, and what must have come of each step: by the screens, by what the agents heard, and by the records.   (from the root)
//   deno run -A --no-remote --no-lock tool/live/window_path.ts DIR
// DIR has bin/ours, a build of fake.main that builds.ts names. shoot.ts plays the scene `whole` of window_shots.ts at 120x40 and at 80x24, behind the wall; it finds by itself what ran, stayed or was refused. The screens stay in DIR/ours, whole-NAME.SIZE.ansi.
const [given, ...rest] = Deno.args;
if (!given || rest.length) throw new Error("DIR and nothing else");
const dir = await Deno.realPath(given), wrong: string[] = [];
/** Words that must stand on the screen of that name. */
const says: Record<string, string[]> = {
  window: ["? for shortcuts"], talk: ["Bash(make all)", "Done."], opened: ["Bash(make all)", "Done."], asks: ["Write notes.txt"], plan: ["Approve Plan"], queued: ["say queued"], stopped: ["Interrupted"], childtalk: ["Some words."],
  list: ["ann"], fork: ["forked from main"], back: ["Interrupted"], team: ["bugfix"], teamrows: ["bugfix", "tester", "coder"], status: ["claude"], x: ["The person closed ann"], left: ["Resume this session with:"], resumed: ["bugfix"], goeson: ["Some words."], end: ["left 0"],
};
/** And at 120x40, as at 80x24 they have scrolled off. */
const large: Record<string, string[]> = { talk: ["Some words."], opened: ["Some words."], plan: ["Route updates by session"] };
/** The same steps by what the agents were told: that many lines of LOG. */
// deno-lint-ignore no-explicit-any
type Line = any;
const heard: [string, number, (l: Line) => boolean, "or more"?][] = [
  ["agents with a new session", 5, (l) => !!l.new], ["forks", 1, (l) => !!l.fork], ["sessions opened again", 1, (l) => !!(l["session/resume"] ?? l["session/load"])],
  ["requests that were allowed", 1, (l) => l.answer?.outcome?.optionId === "allow"], ["requests that were not", 1, (l) => l.answer?.outcome?.optionId === "deny" || l.answer?.outcome?.outcome === "cancelled", "or more"],
  ["prompts steered", 1, (l) => !!l.steer], ["calls of monitor", 1, (l) => l.call === "monitor" && !l.failed], ["calls of run_team", 1, (l) => l.call === "run_team" && !l.failed], ["members opened", 2, (l) => l.call === "open_agent" && !l.failed], ["calls that failed", 0, (l) => !!l.call && !!(l.failed || l.broke || l.none)],
];
const o = await new Deno.Command(Deno.execPath(), { args: ["run", "-A", "--no-remote", "--no-lock", `${import.meta.dirname}/shoot.ts`, dir, "whole"], clearEnv: true, env: { PATH: `${Deno.env.get("PATH")}`, DENO_DIR: `${dir}/deno`, DENO_NO_UPDATE_CHECK: "1", LANES: "1" }, stdout: "inherit", stderr: "inherit" }).output();
if (!o.success) { console.log("NOT SO: shoot.ts found a fault"); Deno.exit(1); }
for (const size of ["120x40", "80x24"]) {
  const so = (ok: boolean, what: string) => { if (!ok) wrong.push(`${size}: ${what}`); }, read = (f: string) => Deno.readTextFileSync(`${dir}/ours/whole${f}`);
  // deno-lint-ignore no-control-regex
  for (const [name, all] of Object.entries(says)) { const text = read(`-${name}.${size}.ansi`).replace(/\x1b\[[0-9;:]*m/g, ""); for (const w of [...all, ...size === "120x40" ? large[name] ?? [] : []]) so(text.includes(w), `${name} has no '${w}'`); }
  const log = read(`.${size}.log`).trim().split("\n").map((l) => JSON.parse(l)) as Line[];
  for (const [what, n, is, more] of heard) { const many = log.filter(is).length; so(more ? many >= n : many === n, `${what}: ${many}, not ${n}${more ? ` ${more}` : ""}`); }
  so(/"theme":/.test(read(`.${size}.saved`)), "the theme that was picked is not in the settings");
  so(read(`.${size}.modes`) === "the tty is as it was\n", "the terminal's settings are others");
  so(read(`.${size}.after`).trim() === "0 in their groups", `of the monitors there were left: ${read(`.${size}.after`).trim()}`);
  // Main, ann, the fork, the lead and its two members.
  const records = read(`.${size}.records`).split(/^== .*\n/m).slice(1);
  so(records.length === 6, `${records.length} records, not 6`);
  const heads: Line[] = [];
  for (const r of records) {
    so(r.endsWith("}\n"), "a record does not end with a whole line");
    let lines: Line[];
    try { lines = r.split("\n").slice(0, -1).map((l) => JSON.parse(l)); } catch { so(false, "a line of a record is no JSON"); continue; }
    const [head] = lines;
    if (head?.type !== "session" || head.version !== 1 || typeof head.sessionId !== "string") { so(false, "a record does not begin with its session"); continue; }
    heads.push({ ...head, lines });
  }
  // Each session that an agent began has a record of its own, and there is no other.
  const begun = [...log.filter((l) => l.new).map((l) => l.new), ...log.filter((l) => l.fork).map((l, i) => `${l.fork.sessionId}-f${i + 1}`)].sort(), kept = heads.map((h) => h.sessionId).sort();
  so(new Set(kept).size === kept.length && JSON.stringify(kept) === JSON.stringify(begun), `records of ${kept.join(" ")}, and the agents began ${begun.join(" ")}`);
  // The first of all is main's: it was opened again, and the prompt after that has its answer.
  const again = log.findIndex((l) => l["session/resume"] ?? l["session/load"]), main = heads.find((h) => h.sessionId === log.find((l) => l.new)?.new), of = log[again]?.["session/resume"] ?? log[again]?.["session/load"];
  so(again > 0 && of === main?.sessionId, `opened again was ${of}, not main, ${main?.sessionId}`);
  so(log.slice(again + 1).some((l) => l.of === main?.sessionId && !!l.prompt), "main had no prompt after it was opened again");
  const lines: Line[] = main?.lines ?? [], later = lines.slice(lines.findLastIndex((l) => l.type === "opened") + 1), said = later.find((l) => l.type === "prompt" && l.prompt === "text:words say");
  so(later.length < lines.length && !!said && later.some((l) => l.type === "result" && l.turnId === said.turnId && l.result?.status === "completed"), "main's record has no prompt with its answer after it was opened again");
}
console.log(wrong.length ? wrong.map((w) => `NOT SO: ${w}`).join("\n") : "the window went its way at both sizes");
Deno.exit(wrong.length ? 1 : 0);
