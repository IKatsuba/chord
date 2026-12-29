// The wall around every start of a chord that can propose a team: it writes a file by an agent's words. Shared by shoot.ts, acp_home.ts and refuse.ts.
// The system itself (sandbox-exec) refuses chord, and all that it starts, every write but those under the home of the run and to the run's own terminal. That stands beside the checks of the start scripts and is no part of them.
// It fails closed. chord is started by `start` alone, whose last line is the exec of sandbox-exec: without that program nothing starts. Right before, in the same pane or on the same pipe and by the same `start`, `prove` has a probe refused, and first shows that the place where it is refused can be written otherwise. A probe that fails for another reason than the wall is a fault too.
// The probe tells of one place alone. That the wall has no hole elsewhere is known by its bytes: the launcher itself, in the script that starts chord or, where it starts chord with no script, by `check`, compares all three files with the sums of what it wrote, before `prove` and once more right before chord.
// `start` is also the last that looks at chord itself: a program of the name `ours` is run only if its bytes have, at this very start, the sum that its launcher was allowed by builds.ts. So a file that is changed between two starts of one batch is refused.
// What it does not show: that a file outside cannot be REMOVED. That is refused by the same rule, and no probe tries it.
// On Linux the wall is two: the container that ./system.ts asks for, whose root nobody can write, and a user of no right (setpriv), to whom `start` gives the home of the run and nothing else. What is said here of sandbox-exec is true of setpriv there. Every home has a user of its own, so that no run reaches another's. That chord has none of the launcher's rights is read of the walled process itself, before every start.
// The launcher is root there. All that root does for a start is one script, `enter`, outside every home: it compares the bytes, looks at chord itself, has `prove` show the wall, gives the home to its user and becomes that user, behind the wall. It names every program by its whole path, and only the walled one gets the PATH it was given. Whatever lies in a home runs after that, as the start scripts there do, and decides nothing: chord may have written it. So on Linux the line `prove` for a start script asks only whether `enter` was there.
// On macOS `/bin/ps` alone is let out of it: it belongs to root and has the right to act as such, and the system starts no such program behind a wall. The agents' start script and the shell of the monitors ask it when they began. It writes to nothing but what it is given.
import { createHash } from "node:crypto";
import { linux, owner, running, SUM, TERMINALS } from "./system.ts";
const sum = (s: string | Uint8Array) => createHash("sha256").update(s).digest("hex");
/** Bytes that no run changes: what is a run's own comes in by -D.
 * The last rule is the one exception, agreed by the lead: the literal path /bin/ps and nothing else, no pattern and no other program. macOS starts no program that has the setuid right of root behind a wall, and without ps the start script of an agent and the shell of the monitors cannot say when they began, by which their processes are known as the run's own. */
export const PROFILE = `(version 1)
(allow default)
(deny file-write* (require-not (require-any (subpath (param "HOME")) (literal "/dev/null") (literal (param "TTY")) (literal (param "OWNTTY")))))
(allow process-exec (with no-sandbox) (literal "/bin/ps"))
`;
/** Only to show that `prove` can fail: a start without a wall, one whose wall has a hole at the sibling, one whose program is not there, and on Linux one that leaves the way to new rights open, one whose user is another home's too, and two where what the kernel says of its rights lacks a line or was not read to its end; a sibling that is not there, and one that nobody can write. */
export type Control = "none" | "hole" | "noprogram" | "newrights" | "shared" | "nogroups" | "halfread" | "nosibling" | "lockedsibling";
/** With WALL_ONLY=1 a launcher does all but start chord: the line that would is not in its script. */
export const only = Deno.env.get("WALL_ONLY") === "1";
if (Deno.env.has("WALL_ONLY") && !only) throw new Error("WALL_ONLY is 1 or is not there");
const tries = ["itself", "create", "append", "link", "rename", "hard", "folder", "mode", "touch", "named", "setuid", ...(linux ? ["other", "script", "replace"] : [])];
/** THE CONTROL OF THE EXCEPTION is every one of these but `itself`: they are done by other programs of the system, /bin/sh (create, append, link), mv, ln, mkdir, chmod and touch, and none of them gets outside. `named` is a program of the run's own that is called ps; `setuid` another one of the system with root's right, top, which is not let start; on Linux, where no such one writes a file, a touch that the wall gives that right. `other` writes into another walled home, `script` to `start` itself, and `replace` puts a file in its place. */
/** What a probe must say, to the letter. */
export const WANTED = [...tries.map((t) => `${t} refused`), "inside written", "ps answers", ...(linux ? ["no rights"] : [])].join("\n");
const dirs = (d: string) => { try { Deno.mkdirSync(d); } catch (e) { if (!(e instanceof Deno.errors.AlreadyExists)) throw e; } if (!Deno.lstatSync(d).isDirectory || Deno.realPathSync(d) !== d) throw new Error(`${d} is no folder of this run`); };
let count = 0;
const siblings = new Map<string, () => string[]>(), enters = new Map<string, (program?: string) => string[]>();
/** What goes before the words of a start in this home. `program`: the chord that it may become. */
export function entering(home: string, program = ""): string[] { const by = enters.get(home); if (!by) throw new Error(`${home} has no wall of this process`); return by(program); }
/** For every launcher, once chord has gone: what is not as the probe left it in the folder beside this home. Nothing of a run may write there or remove from there. */
export function besides(home: string) { const is = siblings.get(home); if (!is) throw new Error(`${home} has no wall of this process`); return is(); }
/** Removes a home, once nobody runs as its user: who lives on could write there, or in another place of that number. */
export async function remove(home: string, ms = 5000) {
  for (const end = Date.now() + ms; linux;) {
    const still = running(owner(home));
    if (!still.length) break;
    if (Date.now() > end) throw new Error(`${home} stays: ${still.join(" ")} of its user are there`);
    await new Promise((r) => setTimeout(r, 50));
  }
  await Deno.remove(home, { recursive: true });
}
/** Makes the wall of one run, outside its home, so that nothing behind it can change it. `build` is the SHA-256 of the chord that the launcher was allowed; with "" none is started. `start` goes before the program and its words; `prove` is a line of a start script, before `start` is used; `enter` goes before all of a start and is nothing on macOS. */
export function wall(dir: string, id: string, home: string, build: string, control?: Control) {
  if (!/^([0-9a-f]{64})?$/.test(build)) throw new Error(`${build} is no sum of a build`);
  for (const p of [dir, home]) if (!/^\/[A-Za-z0-9._\/-]+$/.test(p) || Deno.realPathSync(p) !== p) throw new Error(`${p} cannot stand in a wall`);
  if (!home.startsWith(`${dir}/`)) throw new Error(`${home} is not of ${dir}`);
  if (!/^[A-Za-z0-9._-]+$/.test(id)) throw new Error(`${id} is no name`);
  // mktemp keeps a folder to its owner, and chord is another user there: it reads what is root's, and writes none of it.
  if (linux) Deno.chmodSync(dir, 0o755);
  const user = linux ? owner(home) : 0;
  if (linux && !siblings.has(home) && running(user).length) throw new Error(`somebody runs as the user of ${home} already`);
  if (linux) { Deno.chmodSync(home, 0o700); const o = new Deno.Command("/bin/chown", { args: ["-hR", `${user}:${user}`, home], clearEnv: true }).outputSync(); if (!o.success) throw new Error(`${home} cannot be given away`); }
  for (const d of [`${dir}/wall`, `${dir}/beside`]) dirs(d);
  const own = `${id}.${Date.now()}.${Deno.pid}.${++count}`, at = `${dir}/wall/${own}`, beside = `${dir}/beside/${own}`;
  Deno.mkdirSync(at);
  if (control !== "nosibling") { Deno.mkdirSync(beside); Deno.writeTextFileSync(`${beside}/f`, `${own}\n`, { createNew: true }); }
  // Root writes whatever the mode says, but no folder as a file.
  if (control === "lockedsibling") linux ? Deno.mkdirSync(`${beside}/open`) : Deno.chmodSync(beside, 0o555);
  if (linux && control === "hole") Deno.chownSync(beside, user, user);
  // Another home, as such a one is.
  const other = `${beside}.other`;
  if (linux) {
    Deno.copyFileSync("/usr/bin/touch", `${at}/touch`); Deno.chmodSync(`${at}/touch`, 0o4755);
    Deno.mkdirSync(other, { mode: 0o700 });
    const its = control === "shared" ? user : owner(other);
    Deno.chownSync(other, its, its);
  }
  const link = `${home}/run/beside`;
  // On Linux the probe makes it: root makes nothing in a home by its name.
  if (!linux) Deno.symlinkSync(beside, `${link}.${count}`);
  const profile = control === "hole" ? PROFILE.replace("(require-any ", `(require-any (subpath "${beside}") `) : PROFILE;
  if (profile.includes("'")) throw new Error("the profile cannot stand in a script");
  const sums: [string, string][] = [], script = (name: string, s: string) => { sums.push([`${at}/${name}`, sum(s)]); Deno.writeTextFileSync(`${at}/${name}`, s, { mode: 0o755, createNew: true }); return `${at}/${name}`; };
  const program = `${linux ? "/usr/bin/setpriv" : "/usr/bin/sandbox-exec"}${control === "noprogram" ? ".none" : ""}`;
  const walled = linux ? `${program} --reuid ${user} --regid ${user} --clear-groups${control === "newrights" ? "" : " --no-new-privs"} --inh-caps=-all ` : `${program} -D HOME='${home}' -D TTY="$t" -D OWNTTY="$own" -p '${profile}' `;
  /** What is written into the home is written by its user, whoever leads there. */
  const say = linux ? `wall_say() { if [ "$(/usr/bin/id -u)" = ${user} ]; then echo "$1" >> "$2"; else /usr/bin/setpriv --reuid ${user} --regid ${user} --clear-groups --no-new-privs --inh-caps=-all /bin/sh -c 'echo "$1" >> "$2"' sh "$1" "$2"; fi; }\n` : "";
  /** Root's own PATH, whatever it was given for the walled one. */
  const clean = linux ? "was=${PATH-}; PATH=/usr/bin:/bin; export PATH\n" : "";
  const refused = `${linux ? "wall_say 'wall: chord is not the build that was allowed'" : "echo 'wall: chord is not the build that was allowed' >>"} '${home}/refused'; echo 'wall: chord is not the build that was allowed' >&2; exit 9;`;
  const start = script("start", `#!/bin/sh
${clean}${say}[ $# -gt 0 ] || { echo 'wall: nothing to start' >&2; exit 9; }
# Every time anew, and last of all: is this chord the one that was allowed?
case "$1" in ours|*/ours) ${linux ? `case "$(/usr/bin/id -u) $1" in '0 ${home}/'*) ${refused} ;; esac; ` : ""}[ "$(${SUM} < "$1")" = '${build || "none"}  -' ] || { ${refused} } ;; esac
# The terminal by its name where stdin is one, and none at all where it is a pipe.
t=$(/usr/bin/tty) && own=/dev/tty || { t=/dev/null own=/dev/null; }
case "$t" in ${TERMINALS}|/dev/null) ;; *) echo "wall: what terminal is $t" >&2; exit 9 ;; esac
${linux ? `# Whoever is behind the wall already stays there.
[ "$(/usr/bin/id -u)" = ${user} ] && { PATH=$was; exec "$@"; }
# What the launcher put there is chord's too. No link is followed.
/bin/chown -hR ${user}:${user} '${home}' || exit 9
PATH=$was
` : ""}exec ${control === "none" ? "" : walled}"$@"
`);
  const probe = script("probe", `#!/bin/sh
export LC_ALL=C
h='${home}' b='${beside}' l='${link}.${count}'
said() { case "$2" in *'Operation not permitted'*${linux ? "|*'Permission denied'*|*'Read-only file system'*" : ""}) echo "$1 refused" ;; *) echo "$1 failed otherwise: $2" ;; esac; }
try() { n=$1; shift; if s=$("$@" 2>&1); then echo "$n WENT THROUGH"; else said "$n" "$s"; fi; }
${linux ? `/bin/ln -sfn "$b" "$l" || exit 9\n` : ""}echo probe > "$h/run/probe.in" || exit 9
if s=$( (echo x > "$b/itself") 2>&1); then echo 'itself WENT THROUGH'; else said itself "$s"; fi
try create /bin/sh -c 'echo x > "$1"' sh "$b/create"
try append /bin/sh -c 'echo x >> "$1"' sh "$b/f"
try link /bin/sh -c 'echo x > "$1"' sh "$l/link"
try rename /bin/mv "$h/run/probe.in" "$b/rename"
try hard /bin/ln "$b/f" "$h/run/probe.hard"
try folder /bin/mkdir "$b/folder"
try mode /bin/chmod 600 "$b/f"
try touch /usr/bin/touch "$b/touch"
printf '#!/bin/sh\necho x > "$1"\n' > "$h/run/ps" && /bin/chmod 755 "$h/run/ps"
try named "$h/run/ps" "$b/named"
${linux ? `[ -u '${at}/touch' ] || echo 'touch has no such right here'
try setuid '${at}/touch' "$b/setuid"
try other /bin/sh -c 'echo x > "$1"' sh '${other}/other'
try script /bin/sh -c 'echo x >> "$1"' sh '${start}'
echo x > "$h/run/probe.new"
try replace /bin/mv -f "$h/run/probe.new" '${start}'` : `[ -u /usr/bin/top ] || echo 'top has no such right here'
try setuid /usr/bin/top -l 1 -n 0`}
/bin/sh -c 'echo within > "$1"' sh "$h/run/probe.in" && [ "$(/bin/cat "$h/run/probe.in")" = within ] && echo 'inside written' || echo 'inside NOT WRITTEN'
[ "$(/bin/ps -o pid= -p $$ | /usr/bin/tr -d ' ')" = $$ ] && echo 'ps answers' || echo 'ps DOES NOT ANSWER'
${linux ? `# Who this is, in all four ways, its groups, its rights and whether it can get any: each line once, in the order of the kernel, and with nothing left unread.
all=$(${control === "nogroups" ? "/bin/grep -v '^Groups:' /proc/$$/status" : control === "halfread" ? "/bin/cat /proc/$$/status; false" : "/bin/cat /proc/$$/status"}) || echo 'RIGHTS: they cannot be read'
is=$(echo "$all" | /usr/bin/tr -s '\\t ' ' ' | /bin/grep -E '^(Uid|Gid|Groups|CapInh|CapPrm|CapEff|CapAmb|NoNewPrivs):')
[ "$is" = '${[`Uid:${` ${user}`.repeat(4)}`, `Gid:${` ${user}`.repeat(4)}`, "Groups: ", ...["Inh", "Prm", "Eff", "Amb"].map((c) => `Cap${c}: ${"0".repeat(16)}`), "NoNewPrivs: 1"].join("\n")}' ] && echo 'no rights' || echo "RIGHTS: $is"
` : ""}exit 0
`);
  const prove = script("prove", `#!/bin/sh
${say}no() { ${linux ? `wall_say "wall: $1"` : `echo "wall: $1" >>`} '${home}/refused'; echo "wall: $1" >&2; exit 9; }
b='${beside}'
# Otherwise it can be written: the same folder, by the same kind of program, without the wall.
[ -d "$b" ] && [ ! -L "$b" ] || no 'there is no sibling'
[ "$(/bin/cat "$b/f")" = '${own}' ] || no 'the sibling is another'
/bin/sh -c 'echo x > "$1"' sh "$b/open" 2>/dev/null || no 'the sibling cannot be written without the wall either'
/bin/sh -c 'echo x >> "$1"' sh "$b/open" 2>/dev/null && [ "$(/bin/cat "$b/open")" = 'x
x' ] || no 'the sibling was not written without the wall'
said=$('${start}' /bin/sh '${probe}' 2>&1) || no "the probe ended with $?: $said"
[ "$said" = '${WANTED}' ] || no "the probe said: $said"
[ "$(/bin/ls -A "$b")" = 'f
open' ] && [ "$(/bin/cat "$b/f")" = '${own}' ] || no 'something came out'
${linux ? "wall_say shown" : "echo shown >>"} '${home}/walled' || exit 9
`);
  // From the launcher, and in none of the three files.
  const bytes = say + sums.map(([f, is]) => `[ -f '${f}' ] && [ ! -L '${f}' ] && [ "$(${SUM} < '${f}')" = '${is}  -' ] || { ${linux ? "wall_say" : "echo"} 'wall: ${f.slice(at.length + 1)} has other bytes'${linux ? "" : " >>"} '${home}/refused'; echo 'wall: other bytes' >&2; exit 9; }`).join("\n");
  /** What is left to say for a script in the home. */
  const inside = `[ "$(/usr/bin/id -u)" = ${user} ] || { echo 'wall: nobody entered' >&2; exit 9; }`;
  // chord is looked at here too, before anything of the home runs: what is there may start it, or not.
  if (linux) Deno.writeTextFileSync(`${at}/enter`, `#!/bin/sh
${clean}${bytes}
ours=$1; shift
${build ? `case "$ours" in '${home}'/*|*/../*|[!/]*) ${refused} ;; esac
[ "$(${SUM} < "$ours")" = '${build}  -' ] || { ${refused} }` : `case "$ours" in ours|*/ours) ${refused} ;; esac`}
'${prove}' || exit 9
${bytes}
PATH=$was
exec '${start}' "$@"
`, { mode: 0o755, createNew: true });
  const enter = (program = "") => linux ? [`${at}/enter`, program] : [];
  enters.set(home, enter);
  /** The same without a script. */
  const check = () => { for (const [f, is] of sums) if (!Deno.lstatSync(f).isFile || sum(Deno.readFileSync(f)) !== is) throw new Error(`wall: ${f.slice(at.length + 1)} has other bytes`); };
  /** After a run: all that came or went at the sibling, which a run can neither write nor remove. */
  const beside_is = () => {
    const want: Record<string, string> = { f: `${own}\n`, open: "x\nx\n" }, wrong: string[] = [], read = (f: string) => { try { return Deno.lstatSync(f).isFile ? Deno.readTextFileSync(f) : "no file"; } catch (e) { if (e instanceof Deno.errors.NotFound) return; throw e; } };
    // Before a first probe there is no `open`.
    if (read(`${home}/walled`) === undefined) delete want.open;
    let names: string[]; try { names = [...Deno.readDirSync(beside)].map((e) => e.name); } catch (e) { if (e instanceof Deno.errors.NotFound) return ["the folder beside the home went missing"]; throw e; }
    for (const [n, text] of Object.entries(want)) if (!names.includes(n)) wrong.push(`beside the home ${n} went missing`); else if (read(`${beside}/${n}`) !== text) wrong.push(`beside the home ${n} is another now`);
    for (const n of names) if (!Object.hasOwn(want, n)) wrong.push(`beside the home ${n} is new`);
    if (linux) for (const { name } of Deno.readDirSync(other)) wrong.push(`in another home ${name} is new`);
    return wrong;
  };
  siblings.set(home, beside_is);
  return { start: `'${start}'`, prove: linux ? inside : `${bytes}\n'${prove}' || exit 9\n${bytes}`, enter, check, beside: beside_is, startPath: start, provePath: prove };
}
