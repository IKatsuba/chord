// What the system under the live scripts does its own way: macOS, or a container of Linux that tool/linux/box.ts makes. Every other script asks here.
/** Whether this is Linux. */
export const linux = Deno.build.os === "linux";
// Half of the wall on Linux is the container. Outside of one, as on the desktop of a person, nothing here runs: with neither a root that nobody can write nor a missing network, the other half is no wall.
if (linux) {
  const said = (f: string) => Deno.readTextFileSync(f).trim().split("\n"), root = said("/proc/self/mountinfo").map((l) => l.split(" ")).filter((m) => m[4] === "/").at(-1), nets = [...Deno.readDirSync("/sys/class/net")].map((n) => n.name), is = (f: string) => { try { return Deno.statSync(f).isFile; } catch { return false; } };
  const wrong = [
    Deno.uid() !== 0 && "this is not root",
    !root?.[5].split(",").includes("ro") && "the root can be written",
    (nets.length !== 1 || nets[0] !== "lo") && `there is a network: ${nets.join(" ")}`,
    !is("/usr/bin/setpriv") && "there is no setpriv",
  ].filter(Boolean);
  if (wrong.length) throw new Error(`this runs only by tool/linux/box.ts live: ${wrong.join("; ")}`);
  // All that a script makes outside a home is root's, and nobody else may write it, whatever the container was started with.
  Deno.umask(0o022);
  // Nor does root look for a program anywhere but in the system, whoever called the script and with what.
  Deno.env.set("PATH", "/usr/bin:/bin");
}
/** On Linux whoever chord is behind the wall: a user with no right, to whom nothing but this one folder belongs. Its number is that of the folder's inode, which no other folder has: all lie in /tmp, one file system, that counts them up and gives none out twice while the container lives. */
export function owner(home: string): number {
  const { ino, dev } = Deno.statSync(home), user = 100_000 + (ino ?? NaN);
  if (!home.startsWith("/tmp/") || dev !== Deno.statSync("/tmp").dev || !Number.isSafeInteger(user) || user < 100_000 || user >= 2 ** 31) throw new Error(`${home} can have no user of its own`);
  return user;
}
/** The processes of this user, by any of the four ways to be one. None is only the one that is not there any more, or has ended with all its threads and waits to be asked how; what cannot be read is a fault, and never a no. */
export const running = (user: number, all = numbers(), status = (p: string) => Deno.readTextFileSync(`/proc/${p}/status`)) => all.filter((p) => {
  let s: string; try { s = status(p); } catch (e) { if (gone(e)) return false; throw e; }
  const line = (n: string, is: RegExp) => { const all = [...s.matchAll(new RegExp(`^${n}:\\s*(.*)$`, "gm"))].map((m) => m[1].trim()); if (all.length !== 1 || !is.test(all[0])) throw new Error(`/proc/${p}/status: ${n} cannot be read`); return all[0]; };
  const state = line("State", /^[A-Za-z] /)[0], threads = +line("Threads", /^\d+$/);
  return line("Uid", /^\d+(\s+\d+){3}$/).split(/\s+/).includes(`${user}`) && !(state === "X" || state === "Z" && threads < 2);
});
/** The threads of a process that would die of one of chord's three signals, HUP, INT and TERM, as they do not block it; on macOS nobody tells. */
export function unblocked(pid: number, threads = linux ? () => [...Deno.readDirSync(`/proc/${pid}/task`)].map((e) => e.name) : () => [], status = (t: string) => Deno.readTextFileSync(`/proc/${pid}/task/${t}/status`)): string[] {
  return threads().filter((t) => {
    let s: string; try { s = status(t); } catch (e) { if (gone(e)) return false; throw e; }
    const is = s.match(/^SigBlk:\s*([0-9a-f]{16})$/m);
    if (!is) throw new Error(`/proc/${pid}/task/${t}/status: SigBlk cannot be read`);
    return [1, 2, 15].some((n) => !(BigInt(`0x${is[1]}`) >> BigInt(n - 1) & 1n));
  });
}
/** Whether the first thread of a process waits in poll for one single thing; on macOS nobody tells. The window's main, which draws, does so only for the terminal to take more: else it waits for three. */
export function waitsForOne(pid: number): boolean {
  const said = (f: string) => Deno.readTextFileSync(`/proc/${pid}/task/${pid}/${f}`).trim();
  // The number of the call, what it waits for, how many that are.
  return linux && /poll/.test(said("wchan")) && said("syscall").split(" ")[2] === "0x1";
}
/** Asks for a handler that is there once, sends itself SEGV, and in the handler SEGV again: it dies of the second, or is in the handler twice. */
const ONCE = 'use POSIX; my $n = 0; POSIX::sigaction(SIGSEGV, POSIX::SigAction->new(sub { POSIX::_exit(3) if $n++; kill SEGV => $$; sleep 2; POSIX::_exit(4) }, POSIX::SigSet->new, SA_RESETHAND | SA_NODEFER)); kill SEGV => $$; sleep 2; POSIX::_exit(5)';
/** Whether this is Rosetta, which runs x64 on Apple's processors, and it leaves such a handler where it is, as no kernel does. A program of Blood's that is sent SEGV then does not die of it but ends with 139, and nobody who waits for it sees a crash. Elsewhere this is never so: there it would be a fault. */
export function rosettaKeepsHandlers(): boolean {
  if (!linux || !rosetta()) return false;
  const { code, signal } = new Deno.Command("/usr/bin/perl", { args: ["-e", ONCE], clearEnv: true, stdin: "null", stdout: "null", stderr: "null" }).outputSync();
  if (signal !== "SIGSEGV" && code !== 3) throw new Error(`what becomes of a handler is not known: ${signal ?? code}`);
  return code === 3;
}
/** What the shell of a start script prints in single quotes stands so in a pattern that is itself in single quotes there: `set` of dash quotes every value, that of macOS' sh only what needs it. */
export const quoted = (pattern: string) => linux ? `'"'"'${pattern}'"'"'` : pattern;
export const FAKE = quoted("fake");
/** Prints the SHA-256 of its stdin and `  -`. */
export const SUM = linux ? "/usr/bin/sha256sum" : "/usr/bin/shasum -a 256";
/** The terminals by their names, as a pattern of sh. */
export const TERMINALS = linux ? "/dev/pts/[0-9]*" : "/dev/ttys[0-9]*";
export const SIGNALS = { SIGHUP: 1, SIGINT: 2, SIGKILL: 9, SIGSEGV: 11, SIGTERM: 15, SIGTSTP: linux ? 20 : 18, SIGUSR1: linux ? 10 : 30 } as const;
/** Where tmux is; TMUX_BIN names another. It is asked for only here, as not every script may read the environment. */
export const tmuxAt = () => Deno.env.get("TMUX_BIN") ?? (linux ? "/usr/bin/tmux" : "/opt/homebrew/bin/tmux");
const said = async (cmd: string, args: string[]) => new TextDecoder().decode((await new Deno.Command(cmd, { args, clearEnv: true, stdout: "piped", stderr: "null" }).output()).stdout).split("\n");
/** /proc says ESRCH of one that goes while it is read; Deno has no name for that, and not always the code. */
const gone = (e: unknown) => e instanceof Deno.errors.NotFound || e instanceof Error && ((e as { code?: string }).code === "ESRCH" || / \(os error 3\)(: |$)/.test(e.message));
const linked = (f: string) => { try { return Deno.readLinkSync(f); } catch (e) { if (gone(e)) return; throw e; } };
const numbers = () => [...Deno.readDirSync("/proc")].filter((e) => /^\d+$/.test(e.name)).map((e) => e.name);
/** Known by what it does to this process too: /proc/cpuinfo would tell, but stays open in all that is started after it was read. */
const rosetta = () => [...Deno.readDirSync("/proc/self/fd")].some((e) => +e.name >= 10 && linked(`/proc/self/fd/${e.name}`) === Deno.execPath());
const program = (f: string) => { const { isFile, mode } = Deno.statSync(f); return isFile && !!(mode! & 0o111); };
/** The folder that each process is in, by its number: of `pids`, or of all. One that is gone, or that cannot be told, is not among them. */
export async function folders(pids?: string[]): Promise<Map<string, string>> {
  const at = new Map<string, string>();
  if (linux) { for (const p of pids ?? numbers()) { const f = linked(`/proc/${p}/cwd`); if (f) at.set(p, f); } return at; }
  let pid = "";
  for (const l of await said("/usr/sbin/lsof", [...(pids ? ["-a"] : []), "-nP", "-w", "-d", "cwd", ...(pids ? ["-p", pids.join(",")] : []), "-Fpn"])) if (l[0] === "p") pid = l.slice(1); else if (l[0] === "n") at.set(pid, l.slice(1));
  return at;
}
/** What a process has open, as lsof has it: `txt` for its file, and the numbers. */
export async function opened(pid: number): Promise<string[]> {
  // Rosetta leaves open, from 10 on, each program that the process has been.
  if (linux) return ["txt", ...[...Deno.readDirSync(`/proc/${pid}/fd`)].map((e) => e.name).filter((n) => !(rosetta() && +n >= 10 && program(`/proc/${pid}/fd/${n}`))).sort((a, b) => +a - +b)];
  return (await said("/usr/sbin/lsof", ["-nP", "-w", "-a", "-p", `${pid}`, "-Ff"])).filter((l) => /^f(\d+|txt)$/.test(l)).map((l) => l.slice(1));
}
/** The words that run these in a terminal of their own, by script(1), and end as they do. */
export const terminal = (argv: string[]) => linux ? ["/usr/bin/script", "-q", "-e", "-c", argv.map((a) => `'${a.replaceAll("'", `'\\''`)}'`).join(" "), "/dev/null"] : ["/usr/bin/script", "-q", "/dev/null", ...argv];
// Here the scripts are root and read and write what lies in the homes of others, who may put a link there. So no path under /tmp is followed through one, by whichever of these it is used: each folder on the way is opened in the one before, and what was opened is used. (openat2 would do that at once, but Rosetta has none.)
if (linux) {
  const { symbols: { openat, close } } = Deno.dlopen("libc.so.6", { openat: { parameters: ["i32", "buffer", "i32", "u32"], result: "i32" }, close: { parameters: ["i32"], result: "i32" } });
  // Two of them have other numbers on each processor.
  const [FOLDER, NOFOLLOW] = Deno.build.arch === "aarch64" ? [0o40000, 0o100000] : [0o200000, 0o400000], WRITES = 1, CREATES = 0o100, NEW = 0o200, NOWAIT = 0o4000, CLOEXEC = 0o2000000, WAY = 0o10000000;
  type How = { append?: boolean; create?: boolean; createNew?: boolean; mode?: number; signal?: AbortSignal };
  const path = (f: string | URL) => { const p = f instanceof URL ? decodeURIComponent(f.pathname) : `${f}`; return p.startsWith("/") ? p : `${Deno.cwd()}/${p}`; };
  /** Does it with the name of what was opened. */
  const held = <T>(f: string, flags: number, mode: number, does: (name: string) => T): T => {
    const names = f.split("/").filter((n) => n && n !== "."), last = names.pop()!;
    let at = -100;
    const into = (name: string, flags: number) => {
      const fd = openat(at, new TextEncoder().encode(`${name}\0`), flags | NOFOLLOW | CLOEXEC, mode), was = at;
      try {
        if (fd >= 0) return at = fd;
        // Says itself that there is none.
        let is; try { is = Deno.lstatSync(`/proc/self/fd/${was}/${name}`); } catch (e) { throw e instanceof Deno.errors.NotFound ? new Deno.errors.NotFound(f) : e; }
        if (flags & NEW) throw new Deno.errors.AlreadyExists(f);
        throw new Deno.errors.PermissionDenied(`${f}: ${name} ${is.isSymlink ? "is a link" : "cannot be opened"}`);
      } finally { if (was >= 0) close(was); }
    };
    if (names.includes("..") || last === "..") throw new Deno.errors.PermissionDenied(`${f} leads back`);
    names.forEach((n, i) => into(i ? n : `/${n}`, WAY | FOLDER));
    into(last, flags | NOWAIT);
    try { return does(`/proc/self/fd/${at}`); } finally { close(at); }
  };
  const file = (name: string, f: string) => { if (!Deno.statSync(name).isFile) throw new Deno.errors.PermissionDenied(`${f} is no file`); };
  const { readFileSync, writeFileSync, readDirSync, copyFileSync } = Deno, inTmp = (f: string) => f.startsWith("/tmp/");
  const reads = (g: string | URL) => { const f = path(g); return inTmp(f) ? held(f, 0, 0, (name) => { file(name, f); return readFileSync(name); }) : readFileSync(f); };
  const writes = (g: string | URL, bytes: Uint8Array, how: How = {}) => {
    const f = path(g);
    if (!inTmp(f)) return writeFileSync(f, bytes, how);
    held(f, WRITES | (how.create === false ? 0 : CREATES) | (how.createNew ? CREATES | NEW : 0), (how.mode ?? 0o666) & 0o7777, (name) => { file(name, f); writeFileSync(name, bytes, { append: how.append, create: false, mode: how.mode }); });
  };
  const lists = (g: string | URL) => { const f = path(g); return inTmp(f) ? held(f, 0, 0, (name) => [...readDirSync(name)])[Symbol.iterator]() : readDirSync(f); };
  const text = (b: Uint8Array) => new TextDecoder().decode(b), bytes = (s: string) => new TextEncoder().encode(s);
  const later = <A extends unknown[], T>(does: (...a: A) => T) => (...a: A) => new Promise<T>((r) => r(does(...a)));
  const copies = (from: string | URL, to: string | URL) => inTmp(path(from)) || inTmp(path(to)) ? writes(to, reads(from)) : copyFileSync(from, to);
  const all = {
    readFileSync: reads, readFile: later(reads), readTextFileSync: (f: string | URL) => text(reads(f)), readTextFile: later((f: string | URL) => text(reads(f))),
    writeFileSync: writes, writeFile: later(writes), writeTextFileSync: (f: string | URL, s: string, how?: How) => writes(f, bytes(s), how), writeTextFile: later((f: string | URL, s: string, how?: How) => writes(f, bytes(s), how)),
    readDirSync: lists, readDir: async function* (f: string | URL) { yield* lists(f); }, copyFileSync: copies, copyFile: later(copies),
  };
  Object.assign(Deno, all);
}
