// Plays the scenes of shots.ts in windows of `fake.main`, and takes their screens.   (from the root)
//   deno run -A tool/live/shoot.ts DIR [NAME...]
// A SESSION OF ANY RUNTIME IS ONE OF agent.ts. Every name that chord knows, and every command that it would start for one, is a stand-in that writes down that it ran, and a run with such a line has failed. The app is started only with --agent-command.
// Nothing of the environment that this script has goes to a run: it may stand inside a chord itself.
// Each run has a home, a config and a state folder of its own, a tmux server on a socket under DIR that takes no copies, DIR/APP/NAME.WxH.records and .log beside the screens.
// `.said` is what the stand-ins for the clipboard and the editor were given, `.saved` the settings file after it, `.modes` the tty before and after, `.left` what is left of the run: processes and files.
// All that the terminal is sent is in `.raw`, and what the script did at which byte of it, and when, in `.marks`. `.notices` is the record of dismissed notices.
// The name `dimcode` is given only together with --agent-command, and npx, uvx, dimcode and node are stand-ins that write down that they ran.
// No clipboard and no editor of the person's is ever reached: see `start` below, which stops where a stand-in is not what the app would find.
import { file, type Shot } from "./shot.ts";
import { shots } from "./shots.ts";
import { born, look } from "./searched.ts";
import { begun, ended, first, over, stopped } from "./starts.ts";
import { lines, moved } from "./records.ts";
import { forms } from "./forms.ts";
import { clean, closed, socket, standins } from "./apart.ts";
import { commands, desktop } from "./runtimes.ts";
import { builds, limits } from "./builds.ts";
import { leaked, SECRET } from "./secret.ts";
import { checked, finish, hold as holds, counted, exact, living, monitored, watch } from "./monitors.ts";
import { moment } from "./moments.ts";
import { own as ownTeams, teamed } from "./teams.ts";
import { proposed } from "./proposed.ts";
import { gate, typesTeam } from "./slash.ts";
import { gateSelection, hasSelection } from "./selected.ts";
import { FAKE, linux } from "./system.ts";
import { besides, entering, only, remove, wall } from "./wall.ts";
import { list } from "./listed.ts";
import { links, windows } from "./acp_home.ts";
import { childOf, path as runBy, type Signal, signal as sent, who } from "./identity.ts";
import { createHash } from "node:crypto";
const [given0, ...wanted] = Deno.args, here = import.meta.dirname!, dir = await Deno.realPath(given0);
const given = Deno.env.get("SIZES")?.split(" "), apps = ["ours"];
const is = (n: string) => !wanted.length || wanted.some((w) => w.endsWith("*") ? n.startsWith(w.slice(0, -1)) : n === w);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const env = { PATH: Deno.env.get("PATH")!, HOME: dir, TMPDIR: dir, LANG: "en_US.UTF-8", TERM: "xterm-256color" };
/** On Linux root runs these, and the pane's shell its own three: by their whole paths. */
const sys = linux ? "/usr/bin/" : "";
const run = async (cmd: string, ...args: string[]) => new TextDecoder().decode((await new Deno.Command(sys + cmd, { args, clearEnv: true, env, stdout: "piped", stderr: "piped" }).output()).stdout);
const read = (f: string) => Deno.readTextFile(f).catch(() => "");
/** For what must not be mistaken for nothing: only a file that is not there is empty. */
const sure = async (f: string) => { try { return await Deno.readTextFile(f); } catch (e) { if (e instanceof Deno.errors.NotFound) return ""; throw e; } };
/** A real folder of ours, at its own path. */
const real = async (d: string) => { if (!(await Deno.lstat(d)).isDirectory || await Deno.realPath(d) !== d) throw new Error(`${d} is no folder of this run`); };
const names = async (d: string) => { try { return (await Array.fromAsync(Deno.readDir(d))).map((e) => e.name).sort(); } catch { return []; } };
// NOTHING OF A RUN REACHES THE PERSON'S DESKTOP. PATH has two folders, both of DIR: the stand-ins of the run, and links to the few programs that the scripts here use. A search that goes on past a stand-in finds nothing.
const tools = `${dir}/tools`, few = "sh bash env cat sed tr cut head tail ls sleep mv cp rm mkdir touch chmod ps pgrep kill stty clear seq date wc sort grep printf true false".split(" "), never = desktop;
for (const d of [tools, `${dir}/steps`, `${dir}/home`, `${dir}/kept`, `${dir}/running`, ...apps.map((a) => `${dir}/${a}`)]) { await Deno.mkdir(d, { recursive: true }); await real(d); }
for (const n of await names(tools)) if (!few.includes(n)) throw new Error(`${tools}/${n} is none of the few`);
for (const n of few) for (const from of ["/bin", "/usr/bin"]) if ((await names(from)).includes(n)) await Deno.symlink(`${from}/${n}`, `${tools}/${n}`).catch((e) => { if (!(e instanceof Deno.errors.AlreadyExists)) throw e; });
// Each a link to the system's own and nothing else, also one that was there already.
links(dir);
// Were one to get through all the same, it leads nowhere: names that no server can have.
for (const [kind, make] of Object.entries(forms)) for (const [, url] of JSON.stringify((make as () => unknown)()).matchAll(/"url":"([^"]*)"/g)) {
  const to = URL.parse(JSON.parse(`"${url}"`));
  if (to && /^https?:$/.test(to.protocol) && !/\.(invalid|test)$|^\[::1\]$/.test(to.hostname)) throw new Error(`${kind} leads to ${to.hostname}`);
}
for (const [name, shot] of Object.entries(shots)) for (const [url, host] of JSON.stringify(shot).matchAll(/https?:\/\/([^\/"\\: ]*)/g)) if (!/\.(invalid|test)$/.test(host)) throw new Error(`${name} leads to ${url}`);
// A step of a shot may need more than the app and its agents may find: these links are on the PATH of the steps alone. A step that names another program fails.
const steps = `${dir}/steps`, more = "ln perl mkfifo dd base64".split(" ");
await Deno.mkdir(steps, { recursive: true });
for (const n of await names(steps)) if (!more.includes(n)) throw new Error(`${steps}/${n} is none of those for the steps`);
for (const n of more) for (const from of ["/bin", "/usr/bin"]) if ((await names(from)).includes(n)) await Deno.symlink(`${from}/${n}`, `${steps}/${n}`).catch((e) => { if (!(e instanceof Deno.errors.AlreadyExists)) throw e; });
// A shot in which an agent calls a tool of chord's server may start others by name: only with a build that builds.ts names for guard.ts, never with another.
/** The sum that each was allowed with: every start, the later ones of a scene too, is of these bytes or is none (wall.ts). */
const allowed: Record<string, string> = {};
for (const app of apps) {
  const calls = Object.entries(shots).filter(([n, shot]) => is(n) && /calls?(:|%3a)/i.test(JSON.stringify(shot))).map(([n]) => n);
  const build = createHash("sha256").update(await Deno.readFile(`${dir}/bin/${app}`)).digest("hex");
  // Named for each start, whether an agent calls a tool or not: of a build that nobody has read nothing is known.
  if (!builds[app]?.includes(build)) throw new Error(`${app} (${build}) is not named in builds.ts; nothing was started`);
  allowed[app] = build;
  if (calls.length && !builds[app]?.includes(build)) throw new Error(`${app} (${build}) is not named in builds.ts, and in these an agent calls a tool: ${calls.join(" ")}`);
  // The limits come from the fixtures, and part 3's tools are called in a build with them alone: only one that is named for that is asked, and only if it has the fixtures' word and none of the real readers'.
  const asked = Object.entries(shots).filter(([n, shot]) => is(n) && /calls?(:|%3a)(get_budgets|settings)/i.test(JSON.stringify(shot))).map(([n]) => n);
  if (asked.length) {
    if (!limits[app]?.includes(build)) throw new Error(`${app} (${build}) is not named in builds.ts for the limits, and in these an agent asks for them or for the settings: ${asked.join(" ")}`);
    const program = new TextDecoder("latin1").decode(await Deno.readFile(`${dir}/bin/${app}`));
    if (!program.includes("Scripted unavailable provider.")) throw new Error(`${app} has no fixtures, or its words cannot be read`);
    for (const w of ["Official native provider executable is missing from PATH.", "The isolated usage read exceeded its deadline.", "The collector process failed to start.", "The provider refused the existing authentication."]) if (program.includes(w)) throw new Error(`${app} has a real reader in it: ${w}`);
  }
}
// A run of a team starts several by the names of a file: only a build that is named for teams may be given such files or be asked for one.
for (const app of apps) {
  // `/team` is typed only to a build that is named for it.
  // It does not see a pick in the palette by a part of a name or by the arrows. A NEW SHOT THAT PICKS IN THE PALETTE so, on a build that is not in `slashteam`, goes to the reviewer before it runs.
  gate(dir, app, Object.entries(shots).filter(([n, shot]) => is(n) && typesTeam(shot)).map(([n]) => n));
  const asked = Object.entries(shots).filter(([n, shot]) => is(n) && (/run_team|propose_team|\/team(\s|")/i.test(JSON.stringify(shot)) || Object.keys(shot.files ?? {}).some((f) => /(^|\/)teams(\/|$)/.test(f)))).map(([n]) => n);
  if (!teamed(dir, app) && asked.length) throw new Error(`${app} has no run_team, and these have teams: ${asked.join(" ")}`);
  // A selection only on a build that is named for one.
  const chosen = Object.entries(shots).filter(([n, shot]) => is(n) && hasSelection(shot)).map(([n]) => n);
  gateSelection(dir, app, chosen);
  // A build that can write a team's file is started only if it is named for that, whatever the shot says; and only it may be asked to.
  const writes = Object.entries(shots).filter(([n, shot]) => is(n) && /propose_team/i.test(JSON.stringify(shot))).map(([n]) => n);
  if (!proposed(dir, app) && writes.length) throw new Error(`${app} has no propose_team, and these want one: ${writes.join(" ")}`);
}
/** Which of the apps have the monitors' tools: in each of their starts SHELL is the refusing one. Asked before anything is started. */
const held = Object.fromEntries(apps.map((a) => [a, monitored(dir, a)]));
/** One that failed: no other shot is begun, the program ends with 1, and its home stays. */
let failed = false;
const fail = (what: string) => { failed = true; console.log(`FAILED ${what}`); };
const alive = async (home: string) => (await Promise.all(["chords", "agents", "editors", "openers"].map(async (f) => (await Promise.all((await read(`${home}/${f}`)).trim().split("\n").filter(Boolean).map(async (p) => (await run("ps", "-ww", "-o", "command=", "-p", p)).includes(dir) ? `${p} ` : ""))).join("")))).join("").trim() + (await living(home).then((l) => l.all.map((p) => ` ${p.pid}`).join(""))) + (await windows(home)).map((p) => ` ${p}`).join("");
/** Takes a home for this run alone, and clears what an earlier one left, but never under something that lives, nor what proves a start that nobody has judged: that goes to `kept`. */
async function hold(id: string, home: string) {
  const lock = `${dir}/running/${id}`;
  await Deno.mkdir(`${dir}/running`, { recursive: true });
  try { await Deno.writeTextFile(lock, `${Deno.pid}`, { createNew: true }); } catch (e) {
    if (!(e instanceof Deno.errors.AlreadyExists)) throw e;
    const by = (await read(lock)).trim();
    if (!by || +by === Deno.pid || (await run("ps", "-o", "pid=", "-p", by)).trim()) { fail(`${id}: is being shot by ${by || "another"}`); return; }
    await Deno.writeTextFile(lock, `${Deno.pid}`);
  }
  const let_go = () => Deno.remove(lock);
  let lives = await alive(home);
  for (let i = 0; lives && i < 50; i++) { await sleep(100); lives = await alive(home); }
  if (lives) { fail(`${id}: of its last run there live ${lives}`); await let_go(); return; }
  if ((await names(home)).includes("unjudged")) { await Deno.mkdir(`${dir}/kept`, { recursive: true }); await Deno.rename(home, `${dir}/kept/${id}.${Date.now()}`); }
  // A shot that took a right away and was cut short would keep its folder.
  await run("chmod", "-R", "u+rwX", home);
  // Nothing of an earlier run may stand in this one: a home that cannot be removed is a fault.
  try { await remove(home); } catch (e) { if (!(e instanceof Deno.errors.NotFound)) { fail(`${id}: its last home cannot be removed`); await let_go(); return; } }
  return let_go;
}
async function take(app: string, size: string, name: string, shot: Shot) {
  const [w, h] = size.split("x"), id = `${name}.${app}.${size}`, home = `${dir}/home/${id}`, sock = socket(dir, app), kept = `${home}/state/chord/records`;
  if (shot.page || shot.bare) throw new Error(`${id}: without a command`);
  // Nothing is put away, cleared or written through a link: first the folder that all homes are in, and the last home if there is one, then each folder of the new one.
  for (const d of [`${dir}/home`, `${dir}/kept`, `${dir}/running`, `${dir}/${app}`]) await real(d);
  if (await Deno.lstat(home).then(() => true, (e) => { if (e instanceof Deno.errors.NotFound) return false; throw e; })) await real(home);
  const let_go = await hold(id, home);
  if (!let_go) return;
  for (const d of [`${home}/config/chord`, `${home}/state`, `${home}/work`, `${home}/other`, `${home}/bin`, `${home}/run`, `${home}/tmp`, `${dir}/${app}`]) { await Deno.mkdir(d, { recursive: true }); await real(d); }
  await real(home); await real(`${home}/config`);
  await standins(home);
  // What an earlier run of this shot left beside the screens is none of this one.
  for (const n of await names(`${dir}/${app}`)) if (n.split(/[.-]/)[0] === name && n.split(".").some((p) => p === size || p.endsWith(`-of-${size}`))) await Deno.remove(`${dir}/${app}/${n}`);
  const this_run = `${id} ${Date.now()} ${Deno.pid}`;
  await Deno.writeTextFile(`${home}/run/id`, this_run);
  await Deno.writeTextFile(`${home}/unjudged`, "");
  // Asked by the app's start script, by a shell started as the app starts one, and by the agent: every folder of PATH is one of ours, and what would reach the desktop is found among the stand-ins alone.
  await Deno.writeTextFile(`${home}/run/guard`, `#!/bin/sh
no() { echo "$1: $2" >> '${home}/refused'; echo "$1: $2"; exit 9; }
[ "$HOME|$XDG_CONFIG_HOME|$XDG_STATE_HOME|$TMPDIR" = '${home}|${home}/config|${home}/state|${home}/tmp' ] || no "$1" 'a home that is not the run'"'"'s'
# An agent can have the settings written: each folder on the way to them is a real one of this run, and no link leads away from it.
for d in '${home}' '${home}/config' '${home}/config/chord' '${home}/state' '${home}/work'; do [ -d "$d" ] && [ ! -L "$d" ] && [ "$(cd "$d" && pwd -P)" = "$d" ] || no "$1" "$d is no folder of the run"; done
for f in '${home}/config/chord/settings.json' '${home}/work/.chord' '${home}/work/.chord/settings.json'; do [ ! -L "$f" ] || no "$1" "$f is a link"; done
${ownTeams(home)}
case ":$PATH:" in *::*) no "$1" 'the folder it stands in is on PATH' ;; esac
IFS=:
for d in $PATH; do
  case "$d" in '${home}'/bin|'${home}'/bin2) continue ;; '${tools}') ;; *) no "$1" "$d is on PATH" ;; esac
  for n in ${never.join(" ")}; do if [ -e "$d/$n" ] || [ -L "$d/$n" ]; then no "$1" "$d has $n"; fi; done
done
unset IFS
set | grep -E '^(CHORD|MCP|CLAUDE|ANTHROPIC|OPENAI|CODEX)[A-Z_]*=' | grep -Ev '^(CHORD_FAKE_CHILD_RUNTIME=${FAKE}|CLAUDE_CODE_ENABLE_TODO_TOOLS=.?1.?|CHORD_FAKE_RESOURCE_CASE=(normal|partial|timeout|unavailable))$' && no "$1" 'something of a chord or an agent is in the environment'
for n in ${commands.join(" ")}; do [ "$(command -v $n)" = '${home}'/bin/$n ] || no "$1" "$n is no stand-in"; done
for n in ${never.join(" ")}; do [ "$(command -v $n)" = '${home}'/bin/$n ] && [ -x '${home}'/bin/$n ] || no "$1" "$n is no stand-in"; done
echo "$1" >> '${home}/guarded'
`, { mode: 0o755 });
  for (const n of new Set([...commands, "npx", "uvx", "dimcode", "node"])) await Deno.writeTextFile(`${home}/bin/${n}`, `#!/bin/sh\necho "${n} $*" >> '${home}/ran'\nexit 1\n`, { mode: 0o755 });
  if (shot.agent?.includes("dimcode") && shot.page) throw new Error(`${id}: dimcode without a command`);
  // A link that chord opens is one of the things shot: the stand-in writes down which, in `.said`.
  await Deno.writeTextFile(`${home}/bin/open`, `#!/bin/sh\necho $$ >> '${home}/openers'\necho "open $# $*" >> '${home}/said'\nexit ${shot.openfails ? 1 : 0}\n`, { mode: 0o755 });
  // The clipboard: `clip` in the home is a script, run in place of osascript; without it there is no image.
  await Deno.writeTextFile(`${home}/bin/osascript`, `#!/bin/sh\necho $$ > '${home}/reading.new'; mv '${home}/reading.new' '${home}/reading'\necho "osascript $*" >> '${home}/said'\n[ -f '${home}/clip' ] && . '${home}/clip'\necho '29:58: execution error: No. (-1700)' >&2\nexit 1\n`, { mode: 0o755 });
  // The editor: `edit` in the home is a script, run with the file as $1; without it the file stays as it is. \`editor\` is VISUAL and EDITOR, \`vi\` is what is taken without them.
  for (const e of ["editor", "vi"]) await Deno.writeTextFile(`${home}/bin/${e}`, `#!/bin/sh\nfor f; do :; done\n{ echo "${e} $# $*" | sed "s:/[^ ]*/chord-prompt-[^/]*/:TMP/:g"; echo "was <$(cat "$f")>"; stty -a < /dev/tty | tr '\\n' ' ' | sed 's/^.*lflags/lflags/'; echo; } >> '${home}/said'\necho $$ > '${home}/editing.new'; mv '${home}/editing.new' '${home}/editing'; echo $$ >> '${home}/editors'\nset -- "$f"\n[ -f '${home}/edit' ] && . '${home}/edit'\nexit 0\n`, { mode: 0o755 });
  if (shot.clip) await Deno.writeTextFile(`${home}/clip`, shot.clip);
  if (shot.edit) await Deno.writeTextFile(`${home}/edit`, shot.edit);
  if (shot.records) await Deno.mkdir(kept, { recursive: true });
  for (const [f, r] of Object.entries(shot.records ?? {})) await Deno.writeTextFile(`${kept}/${f}.jsonl`, moved(typeof r === "string" ? r : lines(r), Date.now()).replaceAll("@WORK@", `${home}/work`).replaceAll("@OTHER@", `${home}/other`));
  const lines_of = async (what: RegExp, s: Promise<string>) => (await s).split("\n").filter((l) => what.test(l));
  const taken = async () => { let n = 0; for (const f of await names(kept)) { const own = new Set<string>(), all = await lines_of(/"type":"(asked|answered)"/, read(`${kept}/${f}`)); for (const l of all) { const j = JSON.parse(l); if (j.type === "asked" && j.wait?.mode === "url") own.add(j.wait.id); else if (own.has(j.id) && j.answer.type?.startsWith("accept")) n++; } } return n; };
  const sh_of = held[app] ? holds(home, tools) : "/bin/sh";
  let groups = "";
  if (held[app]) watch(home);
  // Those of a record that it is given are none of its own.
  const taken_before = await taken();
  const walled = wall(dir, id, home, allowed[app]);
  // By the user of the home: chord may have written what a step runs.
  const by = linux ? [walled.startPath] : [];
  // Nothing of the environment that this script has: what a step writes down could hold it.
  const sh = async (line: string) => {
    const [file, ...words] = [...by, "/bin/sh", "-c", line], o = await new Deno.Command(file, { args: words, cwd: `${home}/work`, clearEnv: true, env: { PATH: `${home}/bin:${tools}:${steps}`, TMPDIR: `${home}/tmp`, HOME: home, RECORDS: kept, CONFIG: `${home}/config/chord` }, stdout: "null", stderr: "piped" }).output();
    for (const [, n] of new TextDecoder().decode(o.stderr).matchAll(/([\w.-]+): (?:command )?not found/g)) fail(`${id}: a step needs ${n}, which has no link in ${steps}`);
  };
  const keys = shot.keys && file(shot.keys);
  if (keys) await Deno.writeTextFile(`${home}/config/chord/keybindings.json`, keys);
  if (shot.settings !== undefined) await Deno.writeTextFile(`${home}/config/chord/settings.json`, typeof shot.settings === "string" ? shot.settings : JSON.stringify(shot.settings));
  for (const [f, is] of Object.entries(shot.files ?? {})) { await Deno.mkdir(`${home}/${f}`.replace(/\/[^/]*$/, ""), { recursive: true }); await Deno.writeTextFile(`${home}/${f}`, typeof is === "string" ? is : JSON.stringify(is)); }
  if (shot.before) await sh(shot.before);
  const T = (...a: string[]) => run("tmux", "-S", sock, "-f", "/dev/null", ...a);
  const seen = async (s: string, is = true) => { for (let i = 0; i < 100; i++) { if ((await T("capture-pane", "-p", "-t", "s")).includes(s) === is) return true; await sleep(100); } console.log(`${id}: ${is ? "no" : "still"} '${s}'`); return false; };
  // By a name on the PATH: the app shows the command it was given, and no path of the machine stands on a screen.
  await Deno.writeTextFile(`${home}/bin/fake-agent`, `#!/bin/sh\necho $$ >> '${home}/agents'\n${born("agent", home)}\n'${home}/run/guard' agent || exit 9\nexport DENO_DIR='${dir}/deno'\nexec '${Deno.execPath()}' run --no-remote --no-lock --allow-read --allow-write --allow-net=127.0.0.1 --no-config '${here}/agent.ts' '${home}/log' "$@"\n`, { mode: 0o755 });
  const agent = `fake-agent ${shot.how ?? "steer+load+resume"}`;
  // Every start goes through this script. It stops where a folder is not the run's own, or where what reads the clipboard or edits is not a stand-in.
  const path = shot.path === undefined ? `${home}/bin:${tools}` : shot.path.replaceAll("@BIN@", `${home}/bin`);
  await Deno.writeTextFile(`${home}/run/chord`, `#!/bin/sh
${first(home)}
export HOME='${home}' XDG_STATE_HOME='${home}/state' XDG_CONFIG_HOME='${home}/config' TMPDIR='${home}/tmp' DENO_NO_UPDATE_CHECK=1 TERM=xterm-256color COLORTERM=truecolor CHORD_FAKE_CHILD_RUNTIME=fake SHELL='${sh_of}' VISUAL=editor EDITOR=editor PATH='${home}/bin:${tools}'
unset COLORFGBG NO_COLOR ZDOTDIR ENV BASH_ENV
case "$HOME$XDG_STATE_HOME" in '${dir}'/home/*) ;; *) echo 'not a folder of the run'; exit 9 ;; esac
for each in ${desktop.join(" ")} vi editor npx uvx dimcode node; do [ "$(command -v $each)" = '${home}'/bin/$each ] || { echo "$each is no stand-in"; exit 9; }; done
${shot.env ? `export ${shot.env}` : ""}
${shot.path === undefined ? "" : `export PATH='${path}'\nfor each in ${desktop.join(" ")} vi editor npx uvx dimcode node; do case "$(command -v $each)" in ''|'${home}'/bin/*|'${home}'/bin2/*) ;; *) echo "$each is no stand-in"; exit 9 ;; esac; done`}
case "$SHELL" in ''|/bin/sh|'${home}'/*|/nowhere/*) ;; *) echo 'not a shell of the run'; exit 9 ;; esac
${held[app] ? exact(home) : ""}
'${home}/run/guard' app || exit 9
"\${SHELL:-/bin/sh}" -c "'${home}/run/guard' shell" || exit 9
cd "$HOME/work" && [ "$(pwd -P)" = '${home}/work' ] || { echo 'not the folder of the run'; exit 9; }
stty -a > '${home}/modes'
${walled.prove}
${only ? "echo 'the wall is shown, and no chord is started'; exit 0" : `echo $$ >> '${home}/chords'
${born("chord", home)}
${held[app] ? checked(home, tools) : ""}
case "${shot.agent ?? ""} $1" in *dimcode*) [ '${shot.page ? "" : "command"}' = command ] || { echo 'dimcode without a command'; exit 9; } ;; esac
eval "exec ${walled.start} '${dir}/bin/${app}' ${shot.bare || shot.page ? "" : shot.agent ?? "fake"} $1${shot.page ? "" : ` --agent-command '${agent.replaceAll("'", "")}'`}"`}
`, { mode: 0o755 });
  const quoted = (words: string[]) => words.map((w) => `'${w.replaceAll("'", `'\\''`)}'`).join(" "), enter = entering(home, `${dir}/bin/${app}`), after = `${over(home)}; stty -a > ${home}/modes.after`;
  // On Linux the pane's shell is root's: each start enters anew, and what is written down after it is written by the user of the home. What comes next is told outside the home, where the shell reads it.
  const turn = linux ? walled.startPath.replace(/\/start$/, "") : `${home}/run`;
  const start = (args: string) => linux ? `${quoted([...enter, `${home}/run/chord`])} ${JSON.stringify(args)}; ${quoted([walled.startPath, "/bin/sh", "-c", `(exit $1); ${after}`, "sh"])} $?` : `${home}/run/chord ${JSON.stringify(args)}; ${after}`;
  const loop = `${sys}sleep ${shot.early ? 0.8 : 0.3}; ${start(shot.args ?? "")}; while :; do while [ ! -f ${turn}/next ]; do ${sys}sleep 0.1; done; ${sys}mv ${turn}/next ${turn}/now; . ${turn}/now; done`;
  // `job`: from the prompt of an interactive shell, the only one that has jobs, so that a signal of the terminal reaches the app and what it started and not the shell, ctrl+z stops them, and `back` types a line of its own, as fg.
  const jobs = `cd ${home}/run; exec env HOME=${home} HISTFILE= BASH_SILENCE_DEPRECATION_WARNING=1 PATH=${tools} PS1='$ ' /bin/bash --norc --noprofile -i`;
  let done = false;
  try {
    await T(...closed, "new-session", "-d", "-s", "s", "-x", w, "-y", h, !shot.job ? loop : linux ? quoted([...enter, "/bin/sh", "-c", jobs]) : jobs, ";", "set", "-g", "status", "off", ";", "set", "-s", "escape-time", "0", ";", "set", "-g", "remain-on-exit", "on", ...(shot.ground ? [";", "set", "-g", "window-style", `bg=${shot.ground}`] : []));
    await T("pipe-pane", "-o", "-t", "s", linux ? quoted([walled.startPath, "/bin/sh", "-c", `cat > '${home}/raw'`]) : `cat > '${home}/raw'`);
    await T("resize-window", "-t", "s", "-x", w, "-y", h);
    if (shot.job) { await sleep(300); await T("send-keys", "-t", "s", `${shot.early ? "sleep 0.6; " : ""}./chord '${shot.args ?? ""}'; echo left $?; stty -a > ../modes.after`, "Enter"); }
    if (shot.early) { await sleep(200); await T("send-keys", "-t", "s", "-l", "--", shot.early); }
    if (only) {
      for (let i = 0; i < 100 && !await sure(`${home}/refused`) && !await sure(`${home}/walled`); i++) await sleep(100);
      const screen = async () => (await T("capture-pane", "-p", "-t", "s")).trim();
      for (let i = 0; i < 50 && !/left \d/.test(await screen()); i++) await sleep(100);
      if (await sure(`${home}/walled`) !== "shown\n" || await sure(`${home}/refused`) || await sure(`${home}/chords`) || !/left 0/.test(await screen())) fail(`${id}: ${await sure(`${home}/refused`) || await screen()}`);
      else console.log(`${id}: the wall is shown in the pane; no chord was started`);
      return;
    }
    /** Chord is there and its first screen too. If not, the shot has failed and is over: a key typed now would go to a shell, or to nobody. */
    const up = async (n: number) => {
      const no = async (why: string) => { if (why) fail(`${id}: ${why}; no key after that was typed`); return !!why; };
      if (await no(await begun(home, n))) return false;
      await seen("╰──"); await seen("Starting", false); await sleep(500);
      return !await no(await stopped(home));
    };
    let starts = 1;
    if (shot.nostart) {
      // What is typed before the app runs, once the terminal is raw.
      if (shot.raw) { await seen("raw now"); await T("send-keys", "-t", "s", "-l", "--", shot.raw); }
      await sleep(1200);
      // The guards may take longer than that when several runs go at once.
      for (let i = 0; i < 100 && !await sure(`${home}/refused`) && !/^app\nshell\n/.test(await read(`${home}/guarded`)); i++) await sleep(100);
    } else if (!await up(1)) return;
    if (failed && !await sure(`${home}/chords`)) return;
    if (await sure(`${home}/refused`) || !/^app\nshell\n/.test(await sure(`${home}/guarded`))) { fail(`${id}: not guarded: ${await read(`${home}/refused`)}`); return; }
    // To the app itself: the last that wrote down its pid, if the pane's shell started it and it runs this build. For ours that is the keeper, which hands it on. What was wrong, or nothing.
    const signalled = async (signal: Signal) => {
      const at = +(await T("display", "-p", "-t", "s", "#{pane_pid}")).trim(), pane = at > 1 ? who(at) : undefined, pid = +(await sure(`${home}/chords`)).trim().split("\n").at(-1)!, it = pane && pid > 1 ? childOf(pane, pid) : undefined;
      if (!it) return `${pid} is no app of this pane, and ${signal} was not sent`;
      const runs = runBy(it), build = await Deno.realPath(`${dir}/bin/${app}`);
      return runs === build ? sent(it, signal) : `${pid} runs ${runs || "what cannot be told"}, and ${signal} was not sent`;
    };
    // Which of the run's own processes still live, by the pids they wrote down, and what is left in its temporary folder.
    const lives = async (what: string) => (await Promise.all((await read(`${home}/${what}`)).trim().split("\n").filter(Boolean).map((p) => run("ps", "-o", "pid=", "-p", p)))).filter(Boolean).length;
    const left = async () => `chord ${await lives("chords")}\nagents ${await lives("agents")}\neditors ${await lives("editors")}${held[app] ? `\nmonitors ${await counted(home)}` : ""}\nfiles ${(await names(`${home}/tmp`)).map((n) => n.replace(/^(chord-prompt-).*/, "$1")).join(" ")}\n`;
    const marks: [number, string, number][] = [];
    // `.groups`: what of the monitors lives at each `left` of the shot, and at its end before and after the harness ends what is left.
    for (const step of shot.steps) {
      // Also where nothing waits for chord (`nostart`).
      { const why = await stopped(home); if (why) { fail(`${id}: ${why}; no key after that was typed`); return; } }
      if (!("wait" in step) && !("snap" in step)) marks.push([(await Deno.stat(`${home}/raw`)).size, Object.entries(step).filter(([k, v]) => v !== undefined && !(k === "after")).map(([k, v]) => `${k} ${JSON.stringify(v)}`).join(" "), Date.now()]);
      if ("type" in step) {
        let text = step.type;
        // The id that chord gave the last run of a team, by its answer in LOG: nobody knows it before.
        if (text.includes("@RUN@")) {
          const ran = (await sure(`${home}/log`)).split("\n").slice(0, -1).filter((l) => /"call":"run_team"/.test(l)).map((l) => JSON.parse(l)).findLast((l) => !l.failed && !l.none), run = ran && JSON.parse(ran.answer).id;
          if (!/^[0-9a-f]{8}$/.test(run)) { fail(`${id}: no run of a team has answered with an id, and no key after that was typed`); return; }
          text = text.replaceAll("@RUN@", run);
        }
        await T("send-keys", "-t", "s", "-l", "--", text.replace(/;$/, "\\;")); await sleep(step.after ?? 40); }
      else if ("wait" in step) await sleep(step.wait);
      else if ("sh" in step) await sh(step.sh);
      else if ("clip" in step) await Deno.writeTextFile(`${home}/clip`, step.clip);
      else if ("edit" in step) await Deno.writeTextFile(`${home}/edit`, step.edit);
      else if ("again" in step) { const still = await ended(home, starts); if (still) { fail(`${id}: ${still}`); return; } await seen("left "); await T("clear-history", "-t", "s"); await Deno.writeTextFile(`${turn}/new`, `${sys}clear; ${start(step.again)}\n`); await Deno.rename(`${turn}/new`, `${turn}/next`); starts++; await sleep(800); if (!shot.nostart && !await up(starts)) return; }
      else if ("back" in step) { await T("send-keys", "-t", "s", step.back, "Enter"); await sleep(400); }
      else if ("signal" in step) { const no = await signalled(`SIG${step.signal}` as Signal); if (no) { fail(`${id}: ${no}`); return; } }
      // The stand-in for the editor wrote down its own pid.
      // Until an editor began and ended and the window is back.
      else if ("edited" in step) {
        let p = 0;
        for (let i = 0; i < 100 && !(p = +(await read(`${home}/editing`))); i++) await sleep(50);
        if (!p) console.log(`${id}: no editor`);
        for (let i = 0; i < 100 && (await run("ps", "-o", "pid=", "-p", `${p}`)).trim(); i++) await sleep(50);
        await Deno.remove(`${home}/editing`).catch(() => {}); await sleep(200); await seen("╰──"); await sleep(200);
      }
      // Until the clipboard was read, where it is read at all.
      else if ("read" in step) {
        let p = 0;
        for (let i = 0; i < 40 && !(p = +(await read(`${home}/reading`))); i++) await sleep(50);
        for (let i = 0; p && i < 100 && (await run("ps", "-o", "pid=", "-p", `${p}`)).trim(); i++) await sleep(50);
        await Deno.remove(`${home}/reading`).catch(() => {}); await sleep(300);
      }
      // Whether a key of chord's server stands in the arguments or the environment of a process of this run: searched.ts. Kept is only how many were looked through and in how many it stands.
      else if ("keyed" in step) await Deno.writeTextFile(`${dir}/${app}/${name}-${step.keyed}.${size}.keyed`, JSON.stringify(await look(home, `${dir}/bin/${app}`, this_run, `${step.keyed}`)) + "\n");
      else if ("left" in step) { if (held[app]) groups += await moment(home, `${step.left}`); await Deno.writeTextFile(`${dir}/${app}/${name}-${step.left}.${size}.left`, await left()); }
      // Which of the agents live at this moment, by the pids they wrote down and the command that each has.
      else if ("living" in step) {
        const up: string[] = [];
        for (const p of (await sure(`${home}/agents`)).split("\n").filter(Boolean)) if ((await run("ps", "-ww", "-o", "command=", "-p", p)).includes(`${home}/log`)) up.push(p);
        await Deno.writeTextFile(`${dir}/${app}/${name}-${step.living}.${size}.living`, JSON.stringify(up));
      }
      // Until chord has ended. One that has not within these seconds never left: the shot has failed, and says why.
      else if ("ended" in step) {
        const from = Date.now(), limit = +`${step.ended}` * 1000;
        while (await lives("chords") && Date.now() - from < limit) await sleep(100);
        if (await lives("chords")) { fail(`${id}: chord had not left ${step.ended} s after it was told to`); return; }
      }
      // All that is under the home at this moment, for guard_write.ts; it lies outside it.
      else if ("listed" in step) await Deno.writeTextFile(`${dir}/${app}/${name}-${step.listed}.${size}.listed`, JSON.stringify([...list(home)]));
      else if ("hangup" in step) await T("respawn-pane", "-k", "-t", "s", `${sys}sleep 600`);
      else if ("until" in step) await seen(step.until);
      // As `until`, but what never comes ends the shot, before the next key could answer something else.
      else if ("shown" in step) { if (!await seen(`${step.shown}`)) { fail(`${id}: '${step.shown}' was never on the screen, and no key after it was typed`); return; } }
      // Until the agents have so many answers to calls of a tool, by the log. As `shown`: what never comes ends the shot.
      else if ("answered" in step) {
        const n = +`${step.answered}`, from = Date.now(), have = async () => (await read(`${home}/log`)).split("\n").slice(0, -1).filter((l) => /"call":/.test(l) && JSON.parse(l).call).length;
        while (await have() < n && Date.now() - from < 30_000) await sleep(100);
        if (await have() < n) { fail(`${id}: ${await have()} calls were answered, not ${n}, and no key after that was typed`); return; }
      }
      else if ("size" in step) { const [x, y] = (step.size || size).split("x"); await T("resize-window", "-t", "s", "-x", x, "-y", y); }
      else {
        await sleep(step.at ?? 250);
        const at = await T("display", "-p", "-t", "s", "#{window_width}x#{window_height} #{cursor_x} #{cursor_y} #{cursor_flag}");
        const [is, ...cursor] = at.trim().split(" "), to = `${dir}/${app}/${name}-${step.snap}.${is === size ? size : `${is}-of-${size}`}`;
        await Deno.writeTextFile(`${to}.ansi`, await T("capture-pane", "-e", "-p", "-t", "s"));
        await Deno.writeTextFile(`${to}.cursor`, cursor.join(" "));
        // What the terminal is switched to: the shape of the caret, the other screen, the mouse, the keys.
        await Deno.writeTextFile(`${to}.shape`, (await T("display", "-p", "-t", "s", "#{cursor_shape} blink #{cursor_blinking} other #{alternate_on} mouse #{mouse_any_flag} keypad #{keypad_flag} #{keypad_cursor_flag}")).trim());
      }
    }
    { const why = await stopped(home); if (why) { fail(`${id}: ${why}`); return; } }
    // What opens a link is started on its own and may be slow to write it down.
    const logged = async () => (await lines_of(/^open /, read(`${home}/said`))).length;
    {
      // The word is only a reason to give the record a moment: every shot is checked.
      if (/link/.test(JSON.stringify(shot))) await sleep(300);
      const n = await taken() - taken_before, from = Date.now();
      while (await logged() < n && Date.now() - from < 10_000) await sleep(100);
      const m = await logged(), took = Date.now() - from;
      if (m < n) fail(`${id}: ${n} links accepted, ${m} opened after ${took} ms; its home stays`);
      else if (m > n) console.log(`${id}: ${n} links accepted, ${m} opened; its home stays`);
      else await Deno.remove(`${home}/unjudged`);
      if (n && m >= n) console.log(`${id}: ${m} opened, the last logged by ${took} ms`);
    }
    const to = `${dir}/${app}/${name}.${size}`, own = (s: string) => s.replaceAll(home, "HOME");
    await Deno.writeTextFile(`${to}.log`, await read(`${home}/log`));
    await Deno.writeTextFile(`${to}.said`, own(await read(`${home}/said`)));
    await Deno.writeTextFile(`${to}.saved`, await read(`${home}/config/chord/settings.json`) + own(await read(`${home}/saved`)));
    const [a, b] = [await read(`${home}/modes`), await read(`${home}/modes.after`)];
    await Deno.writeTextFile(`${to}.modes`, !b ? "still up\n" : a === b ? "the tty is as it was\n" : `before\n${a}after\n${b}`);
    let all = "";
    for (const f of await names(kept)) all += `== ${f}\n${await read(`${kept}/${f}`)}`;
    await Deno.writeTextFile(`${to}.records`, all);
    await Deno.writeTextFile(`${to}.left`, await left());
    await Deno.copyFile(`${home}/raw`, `${to}.raw`);
    await Deno.writeTextFile(`${to}.marks`, JSON.stringify(marks));
    await Deno.writeTextFile(`${to}.notices`, await read(`${home}/config/chord/notices.json`));
    await clean(id, home, await T("list-buffers"));
    if (await sure(`${home}/ran`)) fail(`${id}: ran ${await sure(`${home}/ran`)}`);
    if (await sure(`${home}/refused`)) fail(`${id}: ${await sure(`${home}/refused`)}`);
    if (/"giveup":null/.test(await sure(`${home}/log`))) fail(`${id}: it was to give up the one call that waits, and there was not one`);
    if (JSON.stringify(shot).includes(SECRET)) for (const w of leaked(home, (await names(`${dir}/${app}`)).filter((n) => n.split(/[.-]/)[0] === name && n.split(".").some((p) => p === size || p.endsWith(`-of-${size}`))).map((n) => `${dir}/${app}/${n}`))) fail(`${id}: ${w}`);
    done = true;
  } finally {
    await T("kill-server");
    // Only when chord has gone, and so also after a run that failed on its way.
    if (held[app]) {
      const apps = async () => (await Promise.all((await read(`${home}/chords`)).trim().split("\n").filter(Boolean).map(async (p) => (await run("ps", "-ww", "-o", "command=", "-p", p)).includes(dir)))).some(Boolean) || (await windows(home)).length > 0;
      for (const end = Date.now() + 20_000; await apps() && Date.now() < end;) await sleep(100);
      if (await apps()) fail(`${id}: chord is still there, pid ${(await read(`${home}/chords`)).trim().split("\n").join(" ")}`);
      // A look that fails is a fault of the run, and keeps nothing from being ended.
      const look_at = async (at: string) => { try { groups += await moment(home, at); } catch (e) { fail(`${id}: ${at}: ${(e as Error).message}`); } };
      await look_at("the end, nothing ended by the harness");
      const { left, wrong } = await finish(home);
      await look_at("ended by the harness");
      await Deno.writeTextFile(`${dir}/${app}/${name}.${size}.groups`, groups);
      await Deno.writeTextFile(`${dir}/${app}/${name}.${size}.after`, left);
      for (const w of wrong) fail(`${id}: ${w}`);
    }
    try { for (const w of besides(home)) fail(`${id}: ${w}`); } catch (e) { fail(`${id}: ${(e as Error).message}`); }
    // Last of all: what lies beside it is of this run and whole.
    if (done && !failed) await Deno.writeTextFile(`${dir}/${app}/${name}.${size}.run`, this_run);
    await let_go();
  }
}
const jobs = Object.entries(shots).filter(([n]) => is(n)).flatMap(([n, shot]) => (given ?? shot.sizes ?? ["120x40", "80x24"]).flatMap((s) => apps.map((a) => [a, s, n, shot] as const)));
await Promise.all(Array.from({ length: +(Deno.env.get("LANES") ?? 6) }, async () => { for (let j; !failed && (j = jobs.shift());) await take(...j).catch((e) => fail(`${j![2]}.${j![0]}.${j![1]}: ${(e as Error).message}`)); }));
if (failed) Deno.exit(1);
