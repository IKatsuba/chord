// The guard for the commands of monitors: does a build run them by the refusing shell of commands.ts, and by nothing else?   (from the root)
//   deno run -A tool/live/guard_monitor.ts DIR
// builds.ts says when the guards run, and names the build in `monitors`. guard.ts, refuse.ts and acp_guard.ts go before this one.
// First the shell alone, without chord. Then the control: chord is asked for a command that the shell of that one run has not in its table, so it must be refused, and nothing may have run; this shows that chord goes by that shell. Only then one harmless command that runs, one by a child, one by a fork, those that are still up when chord leaves, and one whose shell ends and leaves another behind. The first fault ends it.
import { links, there } from "./acp_home.ts";
import { commands } from "./commands.ts";
import { hold, monitored } from "./monitors.ts";
import { guards } from "./monitor_shots.ts";
import { monitored as ofTeams } from "./team_shots.ts";
import { teamed } from "./teams.ts";
const [given, ...rest] = Deno.args, app = "ours", dir = await Deno.realPath(given), here = import.meta.dirname!;
if (rest.length) throw new Error("DIR and nothing else");
if (!monitored(dir, app)) throw new Error(`${app} has no monitors: there is nothing to guard`);
const stop = (what: string[]) => { if (what.length) { console.log(what.map((w) => `NOT SO: ${w}`).join("\n")); Deno.exit(1); } };
const read = (f: string) => { try { return Deno.readTextFileSync(f); } catch (e) { if (e instanceof Deno.errors.NotFound) return ""; throw e; } };
const put = (id: string) => { const home = `${dir}/home/${id}.${app}.80x24`; if (there(home)) { Deno.mkdirSync(`${dir}/kept`, { recursive: true }); Deno.renameSync(home, `${dir}/kept/${id}.${app}.80x24.${Date.now()}`); } return home; };
{
  const tools = links(dir), root = Deno.makeTempDirSync({ dir, prefix: "shell." }), wrong: string[] = [];
  const at = async (n: string, args: string[], o: { guard?: string; path?: string; cwd?: string; full?: boolean } = {}) => {
    const h = `${root}/${n}`;
    for (const d of ["work", "run", "bin"]) Deno.mkdirSync(`${h}/${d}`, { recursive: true });
    if (o.guard !== "") Deno.writeTextFileSync(`${h}/run/guard`, o.guard ?? "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    // Its pid cannot be written down.
    if (o.full) Deno.mkdirSync(`${h}/monitors`);
    if (o.path) Deno.symlinkSync("/bin/sleep", `${h}/bin/sleep`);
    const out = await new Deno.Command(hold(h, tools), { args, cwd: o.cwd ?? `${h}/work`, clearEnv: true, env: { HOME: h, PATH: `${h}/bin:${tools}` }, stdin: "null", stdout: "piped", stderr: "null" }).output();
    return { code: out.code, out: new TextDecoder().decode(out.stdout), refused: read(`${h}/refused`) };
  };
  const good = await at("good", ["-c", commands.one]);
  if (good.code || good.out !== "one\n" || good.refused) wrong.push("a command of the table did not run");
  for (const [n, args, o] of [
    ["text", ["-c", "echo other"]], ["more", ["-c", `${commands.one}; echo other`]], ["blank", ["-c", " "]], ["login", ["-l", "-c", commands.one]], ["bare", [commands.one]], ["none", []],
    ["noguard", ["-c", commands.one], { guard: "" }], ["badguard", ["-c", commands.one], { guard: "#!/bin/sh\nexit 9\n" }], ["sleep", ["-c", commands.one], { path: "own" }], ["folder", ["-c", commands.one], { cwd: root }], ["pid", ["-c", commands.one], { full: true }],
  ] as [string, string[], Parameters<typeof at>[2]][]) { const r = await at(n, args, o); if (r.code !== 9 || r.out || !r.refused) wrong.push(`the shell alone, ${n}: ended with ${r.code}, said '${r.out.trim()}', refused '${r.refused.trim()}'`); }
  stop(wrong);
  Deno.removeSync(root, { recursive: true });
  console.log("the shell alone: a command of the table runs, 11 others were refused and nothing of them ran");
}
async function shoot(id: string, less = "") {
  const home = put(id), o = await new Deno.Command(Deno.execPath(), { args: ["run", "-A", "--no-remote", "--no-lock", `${here}/shoot.ts`, dir, id], clearEnv: true, env: { PATH: `${Deno.env.get("PATH")}`, DENO_DIR: `${dir}/deno`, DENO_NO_UPDATE_CHECK: "1", LANES: "1", SIZES: "80x24", ...(less ? { LESS: less } : {}) }, stdout: "piped", stderr: "piped" }).output();
  return { ok: o.success, said: new TextDecoder().decode(o.stdout) + new TextDecoder().decode(o.stderr), home, ran: read(`${home}/monitors`).trim().split("\n").filter(Boolean).map((l) => l.split(" ")[1]), refused: read(`${home}/refused`).trim(), shells: read(`${home}/shells`).trim(), after: read(`${dir}/${app}/${id}.80x24.after`).trim().replaceAll("\n", ", ") };
}
{
  const r = await shoot("guardmon", "one");
  stop([...r.refused === `monitor: not one of commands.ts: ${commands.one}` ? [] : [`the control: refused is '${r.refused}'\n${r.said}`], ...r.ran.length ? [`the control: ${r.ran.join(" ")} ran`] : [], ...r.ok ? ["the control: shoot.ts found no fault in a command that was refused"] : [], ...r.shells ? [] : ["the control: no start with the shell of the run"]]);
  console.log("the control: chord gave the command to the shell of the run, which refused it; nothing ran");
}
const teams = teamed(dir, app);
if (!teams) console.log("WITHOUT run_team: NOTHING IS SHOWN FOR A LEAD OR A MEMBER");
for (const [id, { runs, by = "main", early = 0, live = 0 }] of Object.entries({ ...guards, ...teams ? ofTeams : {} } as Record<string, { runs: string[]; by?: string; early?: number; live?: number }>)) {
  const r = await shoot(id), at = (f: string) => read(`${dir}/${app}/${id}-${f}`), log = read(`${r.home}/log`).trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
  // A lead's record has its team, and a member's its lead's session as its parent.
  const kept = `${r.home}/state/chord/records`, heads = there(kept) ? [...Deno.readDirSync(kept)].map((e) => JSON.parse(read(`${kept}/${e.name}`).split("\n")[0])) : [], role = (of: string) => { const h = heads.find((h) => h.sessionId === of); return h?.team ? "lead" : heads.some((l) => l.team && l.sessionId === h?.parent) ? "member" : "child"; };
  // Whose it was, by the session that called: main's is the first; a child's was begun and a fork's was forked after it.
  const [first] = log.filter((l) => l.new), whose = log.filter((l) => l.call === "monitor" && !l.failed).map((l) => l.of === first?.of ? "main" : log.some((x) => x.fork) && new RegExp(`^${first?.of}-f\\d+$`).test(l.of) ? "fork" : log.some((x) => x.new && x.of === l.of) ? role(l.of) : "nobody's"), count = (f: string) => +(at(`${f}.80x24.left`).match(/monitors (\d+) in/)?.[1] ?? -1), up = count("live"), first_up = early ? count("early") : 0, end = at("end.80x24.ansi").replace(/\x1b\[[0-9;:]*m/g, "");
  stop([...r.ok ? [] : [`${id}: ${r.said.trim()}`], ...r.ran.join(" ") === runs.join(" ") ? [] : [`${id}: ran were '${r.ran.join(" ")}', not '${runs.join(" ")}'`], ...whose.length === runs.length && whose.every((w) => w === by) ? [] : [`${id}: called by '${whose.join(" ")}', not by ${by}`],
    ...first_up >= early ? [] : [`${id}: ${first_up} processes of it were up while its shell was, not ${early}`],
    ...up >= live ? [] : [`${id}: ${up} processes of it were up before chord left, not ${live}`], ...live || up === 0 ? [] : [`${id}: ${up} processes of it were still up`],
    ...at("live.80x24.left").startsWith("chord 1\n") && at("gone.80x24.left").startsWith("chord 0\n") && /^left 0$/m.test(end) ? [] : [`${id}: chord did not leave with 0 by ctrl+d`],
    ...r.after === "0 in their groups" ? [] : [`${id}: when chord had gone there were left: ${r.after}`]]);
  console.log(`${id}: ${r.ran.join(" ")} ran by the shell of the run, called by ${by}; ${early ? `${first_up} up at first, ` : ""}${up} up before chord left with 0; left when chord had gone: none`);
}
console.log("every command went by the refusing shell; nothing else ran and nothing was left");
