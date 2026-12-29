// Who a process is, by what the kernel never gives out twice, and a signal that can reach no other.
// On macOS each process has an id that is never used again and a version, new at each exec; one call tells both and the id of the process that started it. The kernel compares the version in the same call that sends the signal, so a number that has gone to somebody else in between is refused. Both calls are private to macOS: where one is missing or answers less than it should, nothing is signalled.
// On Linux the id is what app/host/linux.blood has: when it began and its number in one, which stays over an exec. The folder /proc/PID, once open, belongs to the process and not to the number: what is read and signalled through it is that one or nobody.
// Needs --allow-ffi, and on Linux --allow-all, as /proc does.
import { linux, SIGNALS } from "./system.ts";
const INFO = 17, SIZE = 56;
const open = () => Deno.dlopen("/usr/lib/libSystem.B.dylib", {
  proc_pidinfo: { parameters: ["i32", "i32", "u64", "buffer", "i32"], result: "i32" },
  proc_pidpath: { parameters: ["i32", "buffer", "u32"], result: "i32" },
  proc_signal_with_audittoken: { parameters: ["buffer", "i32"], result: "i32" },
});
// Opened at the first question, so that a script which asks none needs no leave for it.
let opened: ReturnType<typeof open> | undefined;
const system = () => (opened ??= open()).symbols;
const libc = () => Deno.dlopen("libc.so.6", {
  open: { parameters: ["buffer", "i32"], result: "i32" },
  close: { parameters: ["i32"], result: "i32" },
  syscall: { parameters: ["i64", "i32", "i32", "pointer", "u32"], result: "i64" },
});
let loaded: ReturnType<typeof libc> | undefined;
const kernel = () => (loaded ??= libc()).symbols;
/** Read alone, and not left to what is started. The same on both processors, as are the numbers of the calls that came late. */
const CLOEXEC = 0o2000000, PIDFD_SEND_SIGNAL = 424n;
/** An id of Linux: the ticks since the start of the machine, as the kernel writes them, and the number, which has at most 22 bits. After some 250 days it is past what a number of JavaScript holds. */
export const idOf = (began: string, pid: number) => BigInt(began) << 22n | BigInt(pid);
type Stat = { id: bigint; parent: number };
/** Does something with the folder of a process, held open; nothing where there is none. */
function held<T>(pid: number, does: (folder: number) => T): T | undefined {
  const folder = kernel().open(new TextEncoder().encode(`/proc/${pid}\0`), CLOEXEC);
  if (folder < 0) return;
  try { return does(folder); } finally { kernel().close(folder); }
}
/** Who that is, or nothing once it has ended. Its name stands between brackets and may have any in it. */
function stat(pid: number, folder: number): Stat | undefined {
  let s: string; try { s = Deno.readTextFileSync(`/proc/self/fd/${folder}/stat`); } catch { return; }
  const f = s.slice(s.lastIndexOf(")") + 2).split(" ");
  // One whose first thread alone has ended still runs.
  if (f[0] === "X" || f[0] === "Z" && +f[17] < 2 || !/^\d+$/.test(f[19])) return;
  return { id: idOf(f[19], pid), parent: +f[1] };
}
export type Signal = keyof typeof SIGNALS;
export type Known = { readonly pid: number; readonly id: bigint };
/** `parent`: who started it. Linux tells of one whose parent is gone who took it on instead, and has no `version`. */
export type Now = Known & { readonly parent: bigint; readonly version: number };
/** Who has this number now. Nothing for a number that nobody has, for one that has ended and is not waited for, and for whatever the kernel does not tell in full. */
export function who(pid: number): Now | undefined {
  if (!Number.isSafeInteger(pid) || pid <= 1) throw new Error(`${pid} is no process of a run`);
  if (linux) {
    const is = held(pid, (folder) => stat(pid, folder)), by = is && held(is.parent, (folder) => stat(is.parent, folder));
    return is && { pid, id: is.id, parent: by?.id ?? 0n, version: 0 };
  }
  const b = new Uint8Array(SIZE), v = new DataView(b.buffer);
  if (system().proc_pidinfo(pid, INFO, 0n, b, SIZE) !== SIZE) return;
  const id = v.getBigUint64(16, true);
  return id ? { pid, id, parent: v.getBigUint64(24, true), version: v.getInt32(32, true) } : undefined;
}
/** Whether it is there still, and not another with its number. */
export const lives = (k: Known) => who(k.pid)?.id === k.id;
/** The process of this number, if the one that is known started it: asked while that one lives. */
export function childOf(parent: Known, pid: number): Known | undefined {
  const is = who(pid);
  return is && is.parent === parent.id && lives(parent) ? { pid, id: is.id } : undefined;
}
/** The file that it runs. */
export function path(k: Known | undefined): string {
  if (!k) return "";
  if (linux) { try { const f = Deno.readLinkSync(`/proc/${k.pid}/exe`); return lives(k) ? f : ""; } catch { return ""; } }
  const b = new Uint8Array(4096), n = system().proc_pidpath(k.pid, b, b.length);
  return n > 0 && lives(k) ? new TextDecoder().decode(b.subarray(0, n)) : "";
}
/** Sends it to this one alone. Empty once it was sent, else why it was not; nothing else is tried then. */
export function signal(k: Known, s: Signal): string {
  const gone = `${k.pid} is gone, and ${s} was not sent`, another = `${k.pid} is another now, and ${s} was not sent`;
  if (linux) return held(k.pid, (folder) => {
    const now = stat(k.pid, folder);
    if (!now) return gone;
    if (now.id !== k.id) return another;
    return kernel().syscall(PIDFD_SEND_SIGNAL, folder, SIGNALS[s], null, 0) ? `the kernel refused ${s} to ${k.pid}` : "";
  }) ?? gone;
  const now = who(k.pid);
  if (!now) return gone;
  if (now.id !== k.id) return another;
  // An audit token: the number stands in its sixth word, the version in its eighth.
  const token = new Uint32Array(8);
  token[5] = k.pid;
  token[7] = now.version >>> 0;
  const no = system().proc_signal_with_audittoken(new Uint8Array(token.buffer), SIGNALS[s]);
  return no ? `the kernel refused ${s} to ${k.pid}: ${no}` : "";
}
/** The window of a keeper: the one child of its that runs this very build as `chord --kept N,M`: of the socket and, as it has a terminal, of the pipe that its stderr is; without one, as under `-p` and `acp`, `chord --kept N`. `table` is what ps says, a line each: number, parent's number, command. Else what is wrong. */
export function windowOf(table: string, keeper: Known, build: string, has_terminal = true): Known | string {
  const its = table.split("\n").flatMap((l) => { const m = l.match(/^\s*(\d+)\s+(\d+)\s+(.*)$/); return m && +m[2] === keeper.pid ? [{ pid: +m[1], is: m[3] }] : []; });
  if (its.length !== 1 || !(has_terminal ? /^chord --kept \d+,\d+( |$)/ : /^chord --kept \d+( |$)/).test(its[0].is)) return `the keeper ${keeper.pid} has not its window alone below it, but ${its.map((p) => p.is.slice(0, 80)).join("; ") || "nobody"}`;
  const is = childOf(keeper, its[0].pid);
  if (!is) return `${its[0].pid} was not started by the keeper ${keeper.pid}`;
  return path(is) === build ? is : `${is.pid} runs ${path(is) || "what cannot be told"}`;
}
