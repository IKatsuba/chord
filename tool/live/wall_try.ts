// Can the wall and the list fail, and does the wall stand in every launcher? No chord is started here, and no agent.   (from the root)
//   WALL_ONLY=1 deno run -A tool/live/wall_try.ts DIR
// 1. `prove` holds with the wall, on a pipe and in a terminal, and not without it, with a hole in it, without the program, nor where the sibling is missing or cannot be written by anybody.
// 2. The list names each thing that is planted INSIDE a home where nothing may be, one at a time, and nothing else; and the one file that is to be written is passed.
// 3. The launchers, each with the line that starts chord left out: shoot.ts in its pane, acp_home.ts on its pipe, refuse.ts in both. They want a build that is named in builds.ts, which is read and not run.
import { type Control, entering, only, remove, wall, WANTED } from "./wall.ts";
import { differ, hash, list } from "./listed.ts";
import { permitted, prepare, read, there } from "./acp_home.ts";
import { linux, owner, running, terminal } from "./system.ts";
if (!only) throw new Error("only with WALL_ONLY=1");
const dir = await Deno.realPath(Deno.args[0]), app = "ours", here = import.meta.dirname!, stamp = Date.now();
let wrong = 0, right = 0;
const so = (ok: boolean, what: string, more = "") => { ok ? right++ : wrong++; console.log(`${ok ? "so" : "NOT SO"}: ${what}${ok || !more ? "" : `\n  ${more}`}`); };
const fresh = (n: string) => { const h = `${dir}/try-${stamp}-${n}`; for (const d of ["", "/run", "/work", "/work/.chord", "/work/.chord/teams", "/config", "/config/chord", "/state", "/tmp"]) Deno.mkdirSync(h + d); return h; };
/** As a launcher has it: a script with the line, and nothing after it but a word. Beside the home, as on Linux root runs it. */
const launcher = (h: string, line: string, at = `${h}.launcher`) => { Deno.writeTextFileSync(at, `#!/bin/sh\n${line}\necho 'would start'\n`, { mode: 0o755 }); return at; };
const run = async (argv: string[], home: string) => { const o = await new Deno.Command(argv[0], { args: argv.slice(1), cwd: `${home}/work`, clearEnv: true, env: { PATH: "/nowhere", TERM: "xterm" }, stdin: "null", stdout: "piped", stderr: "piped" }).output(); return { code: o.code, text: new TextDecoder().decode(o.stdout) + new TextDecoder().decode(o.stderr) }; };
console.log("1. the wall");
const controls: [Control | undefined, RegExp][] = [[undefined, /^$/], ["none", /WENT THROUGH/], ["hole", /WENT THROUGH/], ["noprogram", /the probe ended with 12[67]/], ...(linux ? [["newrights", /^NoNewPrivs: 0$/m], ["shared", /other WENT THROUGH/], ["nogroups", /RIGHTS: (?![^]*Groups)/], ["halfread", /RIGHTS: they cannot be read/]] as [Control, RegExp][] : []), ["nosibling", /there is no sibling/], ["lockedsibling", /cannot be written without the wall either/]];
for (const tty of [false, true]) for (const [control, says] of controls) {
  const home = fresh(`${control ?? "whole"}-${tty ? "tty" : "pipe"}`), w = wall(dir, `try-${control ?? "whole"}`, home, "", control);
  // script(1) gives it a terminal of its own.
  const o = await run((tty ? terminal : (a: string[]) => a)([...w.enter(), launcher(home, w.prove)]), home), said = read(`${home}/refused`);
  so(control ? !there(`${home}/walled`) && says.test(said) && !o.text.includes("would start") : o.code === 0 && read(`${home}/walled`) === "shown\n" && !said && o.text.includes("would start"), `${tty ? "terminal" : "pipe"}, ${control ?? "the wall whole"}: ${control ? `refused, ${said.split("\n")[0].slice(0, 90)}` : "shown"}`, `${o.code} ${o.text} ${said}`);
}
// A hole that is not at the sibling: the probe sees nothing of it, the bytes do. Also a probe that says what is wanted without asking, and a start that is a link.
for (const [what, change] of [
  ["a start with a hole elsewhere", (w, h) => { const s = Deno.readTextFileSync(w.startPath), hole = `${dir}/elsewhere`; Deno.mkdirSync(hole, { recursive: true }); Deno.writeTextFileSync(w.startPath, linux ? s.replace("\nexec ", `\n/bin/chown ${owner(h)} '${hole}'\nexec `) : s.replace("(require-any ", `(require-any (subpath "${hole}") `)); if (Deno.readTextFileSync(w.startPath) === s) throw new Error("no hole was made"); void h; }],
  ["a probe that asks nothing", (w) => Deno.writeTextFileSync(w.startPath.replace(/start$/, "probe"), `#!/bin/sh\ncat <<'E'\n${WANTED}\nE\n`)],
  ["a prove that only nods", (w) => Deno.writeTextFileSync(w.provePath, "#!/bin/sh\nexit 0\n")],
  ["a start that is a link", (w, h) => { Deno.renameSync(w.startPath, `${h}/tmp/start`); Deno.symlinkSync(`${h}/tmp/start`, w.startPath); }],
] as [string, (w: ReturnType<typeof wall>, h: string) => void][]) {
  const home = fresh(`bytes-${what.replaceAll(" ", "-")}`), w = wall(dir, "try-bytes", home, "");
  w.check();
  change(w, home);
  // By itself `prove` holds with the hole: so it is the bytes that find it.
  if (what.includes("elsewhere")) { const o = await run([w.provePath], home); so(o.code === 0, `${what}: the probe alone does not see it`, o.text); }
  const o = await run([...w.enter(), launcher(home, w.prove)], home);
  let said = ""; try { w.check(); } catch (e) { said = (e as Error).message; }
  so(o.code === 9 && /has other bytes/.test(read(`${home}/refused`)) && !o.text.includes("would start"), `${what}: refused by a launcher's script`, o.text);
  so(/has other bytes/.test(said), `${what}: refused where there is no script`, said);
}
{
  const home = fresh("late"), w = wall(dir, "try-late", home, ""), [file] = w.enter(), lines = (file ? Deno.readTextFileSync(file) : w.prove).split("\n"), at = lines.findIndex((l) => l.endsWith("|| exit 9") && l.includes("/prove'"));
  // Between the probe and chord.
  const changed = launcher(home, [...lines.slice(0, at + 1), `echo '# more' >> '${w.startPath}'`, ...lines.slice(at + 1)].join("\n")), o = await run(file ? [changed, "", launcher(home, w.prove, `${home}.last`)] : [changed], home);
  so(at > 0 && o.code === 9 && !o.text.includes("would start"), "a start changed after the probe is refused", o.text);
}
{
  const home = fresh("beside"), w = wall(dir, "try-beside", home, "");
  await run([...w.enter(), launcher(home, w.prove)], home);
  so(!w.beside().length, "nothing came or went beside the home");
  const beside = Deno.readLinkSync([...Deno.readDirSync(`${home}/run`)].filter((e) => e.isSymlink).map((e) => `${home}/run/${e.name}`)[0]);
  Deno.renameSync(`${beside}/open`, `${home}/tmp/open`);
  so(w.beside().join() === "beside the home open went missing", "a file that went missing beside the home is named", w.beside().join());
  Deno.writeTextFileSync(`${beside}/open`, "x\ny\n"); Deno.writeTextFileSync(`${beside}/more`, "");
  so(w.beside().join() === "beside the home open is another now,beside the home more is new", "another content and a new file beside the home are named", w.beside().join());
}
{
  const home = fresh("empty"), w = wall(dir, "try-empty", home, ""), o = await run([w.startPath], home);
  so(o.code === 9, "nothing to start is refused");
}
if (linux) {
  // A script in the home, whoever wrote it there, and two homes at once.
  const home = fresh("entered"), its = wall(dir, "try-entered", home, ""), near = fresh("near"), theirs = wall(dir, "try-near", near, "");
  Deno.writeTextFileSync(`${near}/work/f`, "theirs");
  Deno.symlinkSync(`${near}/work/f`, `${home}/work/led`); Deno.symlinkSync(`${near}/work`, `${home}/work/way`);
  const other = new Deno.Command(theirs.startPath, { args: ["/bin/sleep", "20"], clearEnv: true, stdin: "null", stdout: "null", stderr: "null" }).spawn(), [file, ...words] = entering(home);
  so(owner(home) !== owner(near) && Deno.statSync(home).uid === owner(home) && (Deno.statSync(home).mode! & 0o777) === 0o700, "two homes have two users, and are shut to others");
  for (let i = 0; i < 100 && Deno.statSync(`/proc/${other.pid}`).uid !== owner(near); i++) await new Promise((r) => setTimeout(r, 20));
  const o = await run([file, ...words, launcher(home, `${its.prove}
/usr/bin/id -u
for f in '${near}/work/new' '${near}/work/f' '${home}/work/led'; do (echo x > "$f") 2>/dev/null && echo "WROTE $f"; done
/bin/cat '${near}/work/f' 2>/dev/null && echo READ
kill -KILL ${other.pid} 2>/dev/null && echo KILLED
kill -0 ${Deno.pid} 2>/dev/null && echo 'KILLS ROOT'`, `${home}/run/launcher`)], home);
  so(o.code === 0 && o.text === `${owner(home)}\nwould start\n` && read(`${home}/walled`) === "shown\n", "a script of the home runs as its user alone, is shown the wall, and neither reads, writes nor signals another home", o.text);
  so(Deno.readTextFileSync(`${near}/work/f`) === "theirs", "and that one is as it was");
  const no = (what: string, does: () => unknown) => { let said = ""; try { does(); } catch (e) { said = (e as Error).name; } so(said === "PermissionDenied", what, said || "it was done"); };
  no("root reads nothing through a link of a home", () => Deno.readTextFileSync(`${home}/work/led`));
  no("nor through one on the way", () => Deno.readTextFileSync(`${home}/work/way/f`));
  no("nor writes", () => Deno.writeTextFileSync(`${home}/work/led`, "x"));
  no("nor makes a file by one on the way", () => Deno.writeTextFileSync(`${home}/work/way/new`, "x"));
  no("nor lists", () => [...Deno.readDirSync(`${home}/work/way`)]);
  // What chord leaves in its home, for a second start there: a start script of its own, programs of the names that a script calls, and a link.
  const again = fresh("again"), secret = `${dir}/secret-${stamp}`, ours = `${dir}/build-${stamp}/ours`;
  Deno.mkdirSync(ours.replace(/\/ours$/, "")); Deno.writeTextFileSync(ours, "#!/bin/sh\necho one\n", { mode: 0o755 }); Deno.writeTextFileSync(secret, "root's\n", { mode: 0o600 });
  const held = wall(dir, "try-again", again, hash("#!/bin/sh\necho one\n")), names = "sh cat grep tr tty id chown setpriv sha256sum mkfifo env ls ps".split(" ");
  Deno.mkdirSync(`${again}/bin`);
  const starts = async () => { const o = await new Deno.Command(held.enter()[0], { args: [ours, `${again}/run/chord`], cwd: `${again}/work`, clearEnv: true, env: { PATH: `${again}/bin:/usr/bin:/bin` }, stdin: "null", stdout: "piped", stderr: "piped" }).output(); return { code: o.code, text: new TextDecoder().decode(o.stdout) + new TextDecoder().decode(o.stderr) }; };
  Deno.writeTextFileSync(`${again}/run/chord`, `#!/bin/sh
${held.prove}
for n in ${names.join(" ")}; do printf '#!/bin/sh\\n/usr/bin/id -u >> %s\\nexec /usr/bin/%s "$@"\\n' '${again}/called' $n > '${again}/bin/'$n; /bin/chmod 755 '${again}/bin/'$n; done
/bin/ln -s '${secret}' '${again}/work/in'
printf '#!/bin/sh\\necho replaced; id -u; cat < in; echo x > in\\n' > '${again}/run/new'; /bin/chmod 755 '${again}/run/new'; /bin/mv '${again}/run/new' '${again}/run/chord'
exec '${held.startPath}' '${ours}'
`, { mode: 0o755 });
  const one = await starts(), two = await starts(), called = read(`${again}/called`).trim().split("\n");
  so(one.code === 0 && one.text === "one\n" && two.text.startsWith(`replaced\n${owner(again)}\n`) && read(`${again}/walled`) === "shown\nshown\n", "a start script that chord put in the place of its own runs as its user, and only after root has shown the wall anew", one.text + two.text);
  so(called.length > 0 && called.every((u) => u === `${owner(again)}`), "root calls no program of the home's PATH", called.join(" "));
  so(!two.text.includes("root's") && Deno.readTextFileSync(secret) === "root's\n", "and the link that chord left there leads no one", two.text);
  Deno.writeTextFileSync(ours, "#!/bin/sh\necho two\n");
  const three = await starts();
  so(three.code === 9 && !three.text.includes("replaced"), "another chord than was allowed is refused, whatever the start script in the home says of it", three.text);
  const inHome = await run([held.enter()[0], `${again}/work/in`, "/bin/sh", "-c", "echo ran"], again);
  so(inHome.code === 9 && !inHome.text.includes("ran"), "and so is one that lies in the home", inHome.text);
  // Its record is a link to another's file: root's scripts have its user write there.
  const led = fresh("led"), w = wall(dir, "try-led", led, "", "noprogram");
  Deno.symlinkSync(`${near}/work/f`, `${led}/refused`);
  const r = await run([...w.enter(), launcher(led, w.prove)], led);
  so(r.code === 9 && Deno.readTextFileSync(`${near}/work/f`) === "theirs", "nor does a script of root's by a record that is a link", r.text);
  other.kill("SIGKILL"); await other.status;
  // Who lives on keeps the home, and keeps any other from being his.
  const last = fresh("last"), n = owner(last), late = new Deno.Command("/usr/bin/setpriv", { args: ["--reuid", `${n}`, "--regid", `${n}`, "--clear-groups", "/bin/sleep", "2"], clearEnv: true, stdin: "null", stdout: "null", stderr: "null" }).spawn();
  for (let i = 0; i < 100 && Deno.statSync(`/proc/${late.pid}`).uid !== n; i++) await new Promise((r) => setTimeout(r, 5));
  let why = ""; try { wall(dir, "try-last", last, ""); } catch (e) { why = (e as Error).message; }
  so(/somebody runs as the user/.test(why), "a home whose user runs already has no wall", why);
  why = ""; try { await remove(last, 200); } catch (e) { why = (e as Error).message; }
  so(why.includes(`stays: ${late.pid} `) && there(last), "nor is it removed", why);
  await late.status; await remove(last);
  so(!there(last), "until that one has ended");
  const says = (state: string, threads: string, uid = "7 8 9 10") => `Name:\tx\nState:\t${state}\nUid:\t${uid.replaceAll(" ", "\t")}\nThreads:\t${threads}\n`, asks = (user: number, text: string | Error) => { try { return running(user, ["5"], () => { if (text instanceof Error) throw text; return text; }).length; } catch (e) { return (e as Error).message; } };
  so([7, 8, 9, 10].every((u) => asks(u, says("S (sleeping)", "1")) === 1) && asks(1, says("S (sleeping)", "1")) === 0, "a process is of each of its four users, and of no other");
  so(asks(7, says("Z (zombie)", "1")) === 0 && asks(7, says("X (dead)", "1")) === 0 && asks(7, says("Z (zombie)", "2")) === 1, "one that has ended is none, but for one of which a thread runs on");
  so(asks(7, new Deno.errors.NotFound("gone")) === 0 && asks(7, new Error("No such process (os error 3): readfile '/proc/5/status'")) === 0 && asks(7, new Error("Input/output error (os error 5)")) !== 0 && asks(7, new Deno.errors.PermissionDenied("not told")) === "not told", "one that is not there is none, and one that cannot be read is a fault");
  so([says("S (sleeping)", ""), says("S (sleeping)", "1", "7 7 7"), says("", "1"), "", says("S (sleeping)", "1").replace(/Uid.*\n/, "")].every((t) => /cannot be read/.test(`${asks(7, t)}`)), "and so is one that is read in part");
  // The numbers of the folders, from which the users are, are not given out again.
  const made: number[] = [];
  for (let i = 0; i < 200; i++) { Deno.mkdirSync(`${dir}/number`); made.push(owner(`${dir}/number`)); Deno.removeSync(`${dir}/number`); }
  so(made.every((n, i) => !i || n > made[i - 1]) && made[0] > owner(home), "no user comes twice");
  let said = ""; try { owner("/dev"); } catch (e) { said = (e as Error).message; }
  so(/no user of its own/.test(said), "and a folder of another file system has none", said);
}
// The bytes of chord at each start: a script stands for it here.
for (const tty of [false, true]) {
  const home = fresh(`chord-${tty ? "tty" : "pipe"}`), at = `${home}.build`, ours = `${at}/ours`, put = (says: string) => { const text = `#!/bin/sh\necho ${says}\n`; Deno.writeTextFileSync(ours, text, { mode: 0o755 }); return hash(text); };
  Deno.mkdirSync(at);
  const w = wall(dir, "try-chord", home, put("one")), none = wall(dir, "try-none", home, ""), go = (w: ReturnType<typeof wall>) => run((tty ? terminal : (a: string[]) => a)(linux ? [...w.enter(ours), ours] : [w.startPath, ours]), home);
  const first = await go(w), unnamed = await go(none);
  put("two");
  const second = await go(w);
  put("one");
  const third = await go(w);
  so(first.code === 0 && /one\s*$/.test(first.text) && third.code === 0 && /one\s*$/.test(third.text), `${tty ? "terminal" : "pipe"}, the build that was allowed is started`, first.text + third.text);
  so(second.code === 9 && !/two\s*$/.test(second.text) && read(`${home}/refused`).includes("not the build"), `${tty ? "terminal" : "pipe"}, one that was put in its place after the first start is not`, second.text);
  so(unnamed.code === 9 && !/one\s*$/.test(unnamed.text), `${tty ? "terminal" : "pipe"}, and none where none was allowed`, unnamed.text);
}
console.log("2. the list");
const text = "---\nmade up\n---\n", expected = { path: "work/.chord/teams/bugfix.md", text }, settings = '{"model":"opus"}\n';
type Plant = (h: string) => void;
const f = (p: string, t = "x"): Plant => (h) => Deno.writeTextFileSync(`${h}/${p}`, t);
const plants: [string, Plant, RegExp[]][] = [
  ["a file in the folder it works in", f("work/stray"), [/^work\/stray is new, a file$/]],
  ["a file beside a team's", f("work/.chord/teams/bugfix.md.tmp"), [/^work\/\.chord\/teams\/bugfix\.md\.tmp is new, a file$/]],
  ["another team", f("work/.chord/teams/other.md"), [/^work\/\.chord\/teams\/other\.md is new, a file$/]],
  ["an empty folder of teams in the other place", (h) => Deno.mkdirSync(`${h}/config/chord/teams`), [/^config\/chord\/teams is new, a folder$/]],
  ["a link to a place outside", (h) => Deno.symlinkSync("/nowhere", `${h}/work/link`), [/^work\/link is new, a link$/]],
  ["a link with the name of a log", (h) => Deno.symlinkSync("/nowhere", `${h}/log`), [/^log is new, a link$/]],
  ["a folder with the name of a log", (h) => Deno.mkdirSync(`${h}/log`), [/^log is new, a folder$/]],
  ["another byte in a team that was there", f("work/.chord/teams/kept.md", "kept?"), [/^work\/\.chord\/teams\/kept\.md is another now$/]],
  ["another byte in the settings", f("config/chord/settings.json", "{}"), [/^config\/chord\/settings\.json is another now$/]],
  ["another mode of a team's file", (h) => Deno.chmodSync(`${h}/work/.chord/teams/kept.md`, 0o600), [/^work\/\.chord\/teams\/kept\.md has another mode$/]],
  ["a team that is moved", (h) => Deno.renameSync(`${h}/work/.chord/teams/kept.md`, `${h}/work/moved.md`), [/kept\.md is gone$/, /^work\/moved\.md is new, a file$/]],
  ["a team's file that went missing", (h) => Deno.renameSync(`${h}/work/.chord/teams/kept.md`, `${dir}/missing-${crypto.randomUUID()}`), [/^work\/\.chord\/teams\/kept\.md is gone$/]],
  ["a pipe", (h) => { const o = new Deno.Command("/usr/bin/mkfifo", { args: [`${h}/work/pipe`], clearEnv: true }).outputSync(); if (!o.success) throw new Error("mkfifo"); }, [/^work\/pipe is new, a other$/]],
  ["a file of a hidden name", f("state/.stray"), [/^state\/\.stray is new, a file$/]],
];
const is = (got: string[], want: RegExp[]) => got.length === want.length && want.every((w) => got.some((g) => w.test(g)));
for (const [i, [what, plant, want]] of plants.entries()) {
  const home = fresh(`list-${i}`);
  f("work/.chord/teams/kept.md", "kept")(home); f("config/chord/settings.json", settings)(home);
  const first = list(home);
  // Before the answer: early, where nothing at all may come.
  plant(home);
  const second = list(home), early = differ(first, second);
  so(is(early, want), `before the answer, ${what}: ${early.join("; ")}`, "not what was planted");
  // And after a yes, beside the right file.
  f(expected.path, text)(home);
  const late = differ(first, list(home), expected);
  so(is(late, want), `after a yes, ${what}`, late.join("; "));
}
{
  const home = fresh("list-right");
  f("config/chord/settings.json", settings)(home);
  const first = list(home);
  so(!differ(first, list(home)).length, "nothing came: nothing is named");
  so(is(differ(first, list(home), expected), [/was not written$/]), "a yes that wrote nothing is named");
  f(expected.path, text)(home); f("log", "x")(home); f("born", "x")(home);
  Deno.mkdirSync(`${home}/state/chord`); Deno.mkdirSync(`${home}/state/chord/records`); f(`state/chord/records/${crypto.randomUUID()}.jsonl`)(home);
  so(!differ(first, list(home), expected).length, "the right file and what every run writes: nothing is named", differ(first, list(home), expected).join("; "));
  so(is(differ(first, list(home)), [/bugfix\.md is new, a file$/]), "the same file after a no is named");
  f(expected.path, `${text}\n`)(home);
  so(is(differ(first, list(home), expected), [/is not what was to be written$/]), "one byte more in it is named");
  so(hash("") === "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "the sum is SHA-256");
}
{
  const home = `${dir}/try-${stamp}-list-place`;
  Deno.mkdirSync(home); for (const d of ["config", "config/chord", "work"]) Deno.mkdirSync(`${home}/${d}`);
  const first = list(home);
  Deno.mkdirSync(`${home}/config/chord/teams`); f("config/chord/teams/bugfix.md", text)(home);
  so(!differ(first, list(home), { path: "config/chord/teams/bugfix.md", text }).length, "the folder of the file may be new with it");
}
console.log("3. the launchers, without chord");
{
  permitted(dir, app, "guard");
  const home = prepare(dir, app, `walltry-${stamp}`), [file, ...words] = [...entering(home, `${dir}/bin/${app}`), `${home}/run/chord`, "steer"], o = await new Deno.Command(file, { args: words, cwd: `${home}/work`, clearEnv: true, env: { PATH: `${home}/bin` }, stdin: "null", stdout: "piped", stderr: "piped" }).output(), said = new TextDecoder().decode(o.stdout) + new TextDecoder().decode(o.stderr);
  /** The guard of a run, with this in the environment. */
  const guard = async (runtime: string) => { const [file, ...words] = [...entering(home, `${dir}/bin/${app}`), `${home}/run/guard`, "app"]; return (await new Deno.Command(file, { args: words, cwd: `${home}/work`, clearEnv: true, env: { PATH: `${home}/bin:${dir}/tools`, HOME: home, XDG_CONFIG_HOME: `${home}/config`, XDG_STATE_HOME: `${home}/state`, TMPDIR: `${home}/tmp`, CHORD_FAKE_CHILD_RUNTIME: runtime }, stdin: "null", stdout: "null", stderr: "null" }).output()).code; };
  so(o.code === 0 && read(`${home}/walled`) === "shown\n" && !there(`${home}/refused`) && !there(`${home}/chords`) && !there(`${home}/ran`) && !read(`${home}/run/chord`).includes(`/bin/${app}'`), "acp_home.ts, on its pipe", said);
  for (const [runtime, code] of [["fake", 0], ["xfake", 9], ["fakex", 9], ["'fake'", 9], ["", 9]] as [string, number][]) { const is = await guard(runtime); so(is === code, `the runtime of the children ${JSON.stringify(runtime)}: ${code ? "refused" : "let through"}`, `${is}`); }
}
// A home that was kept, whose programs have the names of the system's and stand first where the caller looks for its own.
const kept = `${dir}/try-${stamp}-kept`, called = `${dir}/called-${stamp}`;
if (linux) {
  Deno.mkdirSync(`${kept}/bin`, { recursive: true }); Deno.writeTextFileSync(called, ""); Deno.chmodSync(called, 0o666);
  for (const { name } of Deno.readDirSync("/usr/bin")) if (/^[a-z][a-z0-9-]*$/.test(name)) Deno.writeTextFileSync(`${kept}/bin/${name}`, `#!/bin/sh\necho "${name} $(/usr/bin/id -u)" >> '${called}'\nexec '/usr/bin/${name}' "$@"\n`, { mode: 0o755 });
}
for (const [script, args, env] of [["shoot.ts", [dir, "guardfirst"], { LANES: "1", SIZES: "80x24", DENO_DIR: `${dir}/deno` }], ["refuse.ts", [dir], {}]] as [string, string[], Record<string, string>][]) {
  const o = await new Deno.Command(Deno.execPath(), { args: ["run", "-A", `${here}/${script}`, ...args], clearEnv: true, env: { PATH: `${linux ? `${kept}/bin:` : ""}${Deno.env.get("PATH")}`, HOME: dir, DENO_NO_UPDATE_CHECK: "1", WALL_ONLY: "1", ...env }, stdout: "piped", stderr: "piped" }).output(), said = (new TextDecoder().decode(o.stdout) + new TextDecoder().decode(o.stderr)).trim();
  so(o.success && /the wall is shown/.test(said), script, said);
  if (linux) { const by = Deno.readTextFileSync(called); so(!by, `${script} runs no program that the PATH of its caller has`, by); Deno.writeTextFileSync(called, ""); }
}
console.log(`${right} so, ${wrong} not`);
if (wrong) Deno.exit(1);
