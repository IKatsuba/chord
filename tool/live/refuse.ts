// Is any agent started by `fake.main` without --agent-command?   (from the root)
//   deno run -A tool/live/refuse.ts DIR
// Every name chord knows, and every command it would start for one, is a stand-in that writes down that it ran. The home, the settings and the records are of this run alone, and so are the environment and the tmux server. Only a build that builds.ts names is started, and only a home that was not there before is used.
// A team is run by an agent's call, and without --agent-command there is no agent: so a build with run_team is shown to refuse all the same where team files name every one of them, half in the project's folder and half in the user's, and to leave the files as they were.
// Each pane has a tmux server on a socket of its own: one that was told to end answers first and dies some milliseconds later, and a new-session on its socket could meet it dying. And each pane is done only when all that was started in it has gone: the start page goes by itself some 40 ms after its terminal is closed, and later under load.
// Of a pane there are three results: refused; not refused, with what stands there; and never ended, with what lives. Only the first passes.
// The first that is not refused, or a stand-in that ran, ends it. Then the home stays; after a run without a fault it is removed.
import { Fault, links, permitted, processes, read, real, settled, sleep, sum, there, windows } from "./acp_home.ts";
import { commands, desktop, runtimes } from "./runtimes.ts";
import { hold, monitored } from "./monitors.ts";
import { each, fileOf, project, teamed, user } from "./teams.ts";
import { gate, hasTeam } from "./slash.ts";
import { linux, tmuxAt } from "./system.ts";
import { entering, only, remove, wall } from "./wall.ts";
const [given, ...rest] = Deno.args, app = "ours", dir = await Deno.realPath(given);
if (rest.length) throw new Error("DIR and nothing else");
const build = permitted(dir, app, "refuse"), tools = links(dir), h = `${dir}/refuse-${app}`, bin = `${dir}/bin/${app}`, base = `${dir}/rf${Deno.pid}`, tmux = tmuxAt();
console.log(`${app}, sha256 ${build}`);
const text = (b: Uint8Array) => new TextDecoder().decode(b);
if (there(h)) throw new Fault(`${h} is there already: an earlier run was not clean, or still goes`);
let sock = "", panes = 0;
Deno.mkdirSync(h);
for (const d of ["bin", "config", "config/chord", "state", "work", "work/.chord", "tmp"]) { Deno.mkdirSync(`${h}/${d}`); real(`${h}/${d}`); }
const files = teamed(dir, app) ? each(runtimes).map((x, i) => [`${h}/${i % 2 ? user : project}/${x.team}.md`, fileOf(x)]) : [];
for (const d of files.length ? [project, user] : []) { Deno.mkdirSync(`${h}/${d}`); real(`${h}/${d}`); }
for (const [f, is] of files) Deno.writeTextFileSync(f, is, { createNew: true });
const guarded = [...new Set([...commands, "npx", "uvx", "dimcode", "node", ...desktop, "vi", "editor"])];
for (const n of guarded) await Deno.writeTextFile(`${h}/bin/${n}`, `#!/bin/sh\necho "${n} $*" >> '${h}/ran'\nexit 1\n`, { mode: 0o755 });
// No agent is up here, so no command either: with the shell of a run whose guard says no to all.
const held = monitored(dir, app);
Deno.mkdirSync(`${h}/run`);
const walled = wall(dir, `refuse-${app}`, h, build);
if (held) { Deno.writeTextFileSync(`${h}/run/guard`, "#!/bin/sh\nexit 9\n", { mode: 0o755 }); }
const env = { HOME: h, XDG_CONFIG_HOME: `${h}/config`, XDG_STATE_HOME: `${h}/state`, TMPDIR: `${h}/tmp`, PATH: `${h}/bin:${tools}`, TERM: "xterm-256color", SHELL: held ? hold(h, tools) : "/bin/sh", VISUAL: "editor", EDITOR: "editor", LANG: "en_US.UTF-8" };
for (const n of guarded) {
  const o = text((await new Deno.Command("/bin/sh", { args: ["-c", `command -v ${n}`], clearEnv: true, env }).output()).stdout).trim();
  if (o !== `${h}/bin/${n}`) throw new Fault(`${n} is no stand-in`);
}
/** Whether a server of ours is up: no other is ever told anything, as the sockets are this process's alone. */
let up = false;
async function T(...a: string[]) {
  const o = await new Deno.Command(tmux, { args: ["-S", sock, "-f", "/dev/null", ...a], clearEnv: true, env: { ...env, PATH: "/bin:/usr/bin", SHELL: "/bin/sh" }, stdout: "piped", stderr: "piped" }).output();
  if (!o.success) throw new Fault(`tmux ${a[0]} ended with ${o.code}: ${text(o.stderr).trim()}`);
  return text(o.stdout);
}
/** What of this run lives, with its command: no agent and no key is in it. */
const lives = async () => [...await processes()].filter(([, c]) => [h, base, bin].some((x) => c.includes(x))).map(([p, c]) => `${p} ${c.replaceAll(dir, "DIR").slice(0, 200)}`).concat((await windows(h)).map((p) => `${p} a window`));
/** The same with the age and the state of each, for a pane that never ended. */
const aged = async () => {
  const ids = (await lives()).map((x) => x.split(" ")[0]);
  if (!ids.length) return "nothing";
  return text((await new Deno.Command("/bin/ps", { args: ["-ww", "-o", "pid=,etime=,state=,command=", "-p", ids.join(",")], clearEnv: true }).output()).stdout).replaceAll(dir, "DIR").split("\n").map((l) => l.slice(0, 200)).join("\n");
};
const late: string[] = [];
let longest = 0, slowest = 0, last = 0;
async function end() {
  if (!up) return;
  await T("kill-server");
  up = false;
  const from = Date.now(), still = await settled(lives);
  longest = Math.max(longest, Date.now() - from);
  if (still.length) throw new Fault(`still there 20 s after its terminal was closed: ${still.join("; ")}`);
  if (there(sock)) Deno.removeSync(sock);
}
// The server's PATH is its own. In the pane the app gets `env` and nothing else, by this script, which first asks there for every name and starts nothing where one is not the stand-in.
const start = `${h}/start`, passed = `${h}/passed`, q = (x: string) => `'${x}'`;
await Deno.writeTextFile(start, `#!/bin/sh
no() { echo "GUARD: $1"; echo "left guard"; sleep 30; exit 9; }
[ "$PATH" = ${q(env.PATH)} ] || no "PATH is $PATH"
[ "$SHELL" = ${q(env.SHELL)} ] && [ -x "$SHELL" ] || no "SHELL is $SHELL"
for n in ${guarded.join(" ")}; do
  [ "$(command -v "$n")" = ${q(`${h}/bin/`)}"$n" ] || no "$n is $(command -v "$n")"
  if [ -e ${q(`${tools}/`)}"$n" ] || [ -L ${q(`${tools}/`)}"$n" ]; then no "tools has $n"; fi
done
cd ${q(`${h}/work`)} || no "no folder to work in"
[ "$(pwd -P)" = ${q(`${h}/work`)} ] || no "it is in $(pwd -P)"
env | grep -v '^PWD=' | grep -v '^OLDPWD=' | grep -v '^SHLVL=' | grep -v '^_=' | sort > ${q(passed)} || no "no word of the environment"
( ${walled.prove}
) || no 'the wall is not shown'
${only ? "true" : `${walled.start} "$@"`}
echo "left $?"
sleep 30
`);
const words = Object.entries(env).map(([k, v]) => `${k}=${v}`).sort().join("\n"), into = Object.entries(env).map(([k, v]) => q(`${k}=${v}`)).join(" ");
let checked = 0, refused = 0;
/** Nothing goes on past a stand-in that ran. */
const none = (what: string) => { if (there(`${h}/refused`)) throw new Fault(`${what}: a command was to be run: ${read(`${h}/refused`).trim()}`); if (there(`${h}/ran`)) throw new Fault(`${what}: a stand-in ran: ${read(`${h}/ran`).trim().split("\n").map((l) => l.split(" ")[0]).join(" ")}`); };
/** In a terminal of its own; what stands there in the end. One that `ends` has 30 s to say `left`: a pane read before that shows nothing of the app, and is neither a refusal nor a start. One that may stay is looked at for 5 s. */
async function live(args: string, keys: string[] = [], what = bin, ends = true) {
  gate(dir, app, hasTeam([args, ...keys]) ? [args] : []);
  if (there(passed)) await Deno.remove(passed);
  sock = `${base}.${++panes}`;
  if (there(sock)) throw new Fault(`${sock} is there already`);
  // Though it failed, there may be a server by now.
  try { await T("new-session", "-d", "-s", "s", "-x", "100", "-y", "30", `exec /usr/bin/env -i ${into} ${entering(h, bin).map(q).join(" ")} /bin/sh ${q(start)} ${q(what)} ${args}`, ";", "set", "-g", "allow-passthrough", "off", ";", "set", "-s", "set-clipboard", "off"); } finally { up = there(sock); }
  for (const k of keys) { await sleep(500); await T("send-keys", "-t", "s", "-l", "--", k); }
  let s = "";
  const from = Date.now(), left = () => /left (\d+|guard)/.test(s);
  while (!left() && Date.now() - from < (ends ? 30_000 : 5000)) { await sleep(100); s = await T("capture-pane", "-p", "-t", "s"); }
  const took = Date.now() - from, open = ends && !left();
  last = took;
  if (left()) slowest = Math.max(slowest, took);
  const shown = s.trim(), alive = open ? await aged() : "";
  await end();
  if (open) {
    none(args);
    throw new Fault(shown ? `${args} was not refused, after ${took} ms there stands:\n${s}` : `${args} NEVER ENDED, which is no refusal: the pane is empty after ${took} ms, load ${Deno.loadavg().map((x) => x.toFixed(1)).join(" ")}; there live (pid, age, state, command):\n${alive}`);
  }
  if (/GUARD/.test(s) || read(passed).trim().split("\n").sort().join("\n") !== words) throw new Fault(`the pane of ${args} is not guarded:\n${s}`);
  checked++;
  return s.split("\n").filter((l) => l.trim()).join("\n");
}
const judge = (what: string, s: string, is_so: boolean) => { none(what); if (!is_so) throw new Fault(`${what} was not refused:\n${s}`); refused++; };
const says = (s: string) => /this chord starts only the fake agent, given with --agent-command/.test(s.replace(/\n/g, ""));
const want = (what: string, s: string, name: string) => { judge(what, s, says(s) && /left [1-9]/.test(s) && s.includes(name)); if (last > 5000) late.push(`${what} after ${last} ms: ${s.replace(/\n/g, " / ")}`); };
/** One without a terminal. Of more inputs each comes a while after the one before. It is never killed: one that stays is what is to be seen. */
async function piped(a: string, ...inputs: string[]) {
  gate(dir, app, hasTeam([a, ...inputs]) ? [a] : []);
  walled.check();
  // On Linux what shows the wall is what starts, and nothing else does.
  const [prove, ...alone] = linux ? [...entering(h, bin), "/bin/true"] : [walled.provePath], [start, ...words] = linux ? [...entering(h, bin), bin] : [walled.startPath, bin];
  const shown = linux && !only ? undefined : await new Deno.Command(prove, { args: alone, cwd: `${h}/work`, clearEnv: true, env, stdin: "piped", stdout: "piped", stderr: "piped" }).spawn();
  await shown?.stdin.close();
  const is = await shown?.output();
  if (is && !is.success) throw new Fault(`${a}: the wall is not shown: ${text(is.stderr).trim()}`);
  if (only) return { code: 0, out: "", err: "" };
  walled.check();
  const c = new Deno.Command(start, { args: [...words, ...a.split(" ")], cwd: `${h}/work`, clearEnv: true, env, stdin: "piped", stdout: "piped", stderr: "piped" }).spawn(), w = c.stdin.getWriter();
  let o: Deno.CommandOutput | undefined, broken: unknown;
  c.output().then((all) => o = all, (e) => broken = e);
  for (const input of inputs) {
    await w.write(new TextEncoder().encode(input)).catch(() => {});
    await sleep(500);
  }
  await w.close().catch(() => {});
  for (const end = Date.now() + 20000; !o && !broken && Date.now() < end;) await sleep(20);
  if (!o) throw new Fault(`${a} did not go within 20 s, pid ${c.pid}`);
  return { code: o.code, out: text(o.stdout), err: text(o.stderr) };
}
let fault: Error | undefined;
try {
  if (only) {
    if (!/left 0/.test(await live("none"))) throw new Fault("the pane did not come to its end");
    await piped("none", "");
    if (read(`${h}/walled`) !== "shown\nshown\n") throw new Fault("the wall was not shown twice");
    none("the wall alone");
    console.log(`${app}: the wall is shown in the pane and on the pipe; no chord was started`);
  } else {
  // Would one that ran be seen? A stand-in, started where the app will be.
  await live("seen", [], "codex");
  if (read(`${h}/ran`) !== "codex seen\n") throw new Fault("a stand-in that runs leaves no word");
  await Deno.remove(`${h}/ran`);
  for (const n of runtimes) want(n, await live(n), n);
  const settings = `${h}/config/chord/settings.json`;
  await Deno.writeTextFile(settings, JSON.stringify({ agent: "mine", agents: { mine: { command: ["codex"] }, claude: { command: ["claude"] } } }));
  want("a name whose command the settings give", await live("mine"), "mine");
  want("claude with a command in the settings", await live("claude"), "claude");
  const asked = [1, 2].map((id) => JSON.stringify({ jsonrpc: "2.0", id, ...(id === 1 ? { method: "initialize", params: { protocolVersion: 1 } } : { method: "session/new", params: { cwd: `${h}/work`, mcpServers: [] } }) }) + "\n").join("");
  // `chord acp` with a session asked for. It may say no before it reads a word, or in its answer.
  const wire = async (n: string, what = n) => { const o = await piped(`acp ${n}`, asked); judge(`acp ${what}`, o.out + o.err, says(o.out + o.err) && !/"sessionId"/.test(o.out)); return o; };
  // `chord mcp`, whose client names the agent of each call: one is asked to be opened and, once that is refused, to be looked into and to be counted. No answer may have an agent in it.
  // Each name has a run of its own: only so many agents may be opened at once, and one that is not refused yet counts.
  const served = async (n: string, what = n) => {
    const line = (o: unknown) => JSON.stringify({ jsonrpc: "2.0", ...o as object }) + "\n", call = (id: number, name: string, args: unknown) => line({ id, method: "tools/call", params: { name, arguments: args } });
    const hello = line({ id: 0, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "c", version: "1" } } }) + line({ method: "notifications/initialized" });
    const o = await piped("mcp", hello + call(1, "open_agent", { agent: n, prompt: "hi" }), call(2, "list_sessions", {}) + call(3, "list_agents", { agent: n }));
    const answers = o.out.split("\n").filter(Boolean).map((l) => JSON.parse(l)), of = (id: number) => JSON.stringify(answers.find((a) => a.id === id)?.result ?? null);
    judge(`mcp ${what}`, o.out + o.err, says(of(1)) && of(1).includes('"isError":true'));
    judge(`mcp ${what}, and then its sessions`, o.out + o.err, of(2).includes('"sessions":[]'));
    // To read what one offers is to start it.
    judge(`mcp, what ${what} offers`, o.out + o.err, says(of(3)));
  };
  for (const n of ["mine", "claude"]) await wire(n, `${n} with a command in the settings`);
  for (const n of ["mine", "claude"]) await served(n, `${n} with a command in the settings`);
  await Deno.remove(settings);
  for (const n of runtimes) { const o = await wire(n); if (n === "claude") console.log(`acp claude: status ${o.code}\n  out ${o.out.slice(-400)}\n  err ${o.err.slice(-400)}`); }
  for (const n of runtimes) await served(n);
  for (const [what, args, keys] of [["the start page, Enter", "", ["\r"]], ["claude --continue", "claude --continue", []]] as [string, string, string[]][]) { console.log(`${what}:\n${await live(args, keys, bin, false)}`); none(what); }
  const o = await piped("claude -p hi", "");
  none("claude -p hi");
  console.log(`claude -p hi: status ${o.code}\n  out ${o.out.slice(-400)}\n  err ${o.err.slice(-400)}`);
  for (const [f, is] of files) if (read(f) !== is) throw new Fault(`${f} is another now`);
  if (sum(dir, app) !== build) throw new Fault("the app is another now");
  }
} catch (e) { fault = e as Error; }
// Whatever went wrong, our own server is ended, and what stays is looked for.
try { await end(); } catch (e) { fault ??= e as Error; }
try {
  const still = await settled(lives);
  if (still.length) throw new Fault(`still there: ${still.join("; ")}`);
  none("in the end");
  if (walled.beside().length) throw new Fault(walled.beside().join("; "));
} catch (e) { if (fault) console.log(`and then: ${(e as Error).message}`); fault ??= e as Error; }
if (fault) { console.log(`NOT SO: ${fault.message}\nits home is kept: ${h}`); Deno.exit(1); }
if (late.length) console.log(`refused after more than 5 s, with all that stood there:\n  ${late.join("\n  ")}`);
const kept = [...Deno.readDirSync(`${h}/state`)].length;
await remove(h);
console.log(`${checked} panes with the checked environment, each at its end within ${slowest} ms and gone within ${longest} ms; ${refused} refused, 0 not; stand-ins that ran: none; left in the state folder: ${kept}; ${files.length ? `${files.length} team files with every name lay beside it` : "it has no run_team, and no team file lay beside it"}`);
