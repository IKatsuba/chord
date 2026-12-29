// walled.ts without any chord: which builds it lets start, and that its line gives a program the ends, the signals and the process that a shell would.
//   deno run -A tool/live/walled_try.ts
import { linux, opened, owner } from "./system.ts";
import { desktop } from "./runtimes.ts";
import { folder, named, run as inHome } from "./walled.ts";
let bad = 0;
const so = (ok: unknown, what: string) => { if (!ok) bad++; console.log(`${ok ? "ok    " : "NOT SO"} ${what}`); };
/** Behind the wall in the place of chord: /bin/sh with these words, or another program, which is looked at from outside while it runs. */
async function run(root: string, says: string | string[], before = "", closing = "") {
  const words = typeof says === "string" ? ["/bin/sh", "-c", says] : says;
  let held = "", got = { open: "", pid: 0, status: 0 as number | string, out: "", err: "" };
  try { await inHome(root, async (p) => {
  const child = new Deno.Command("/bin/sh", { args: ["-c", p.line(before, closing), ...words], cwd: `${p.at}/work`, env: p.env, clearEnv: true, stdin: "null", stdout: "piped", stderr: "piped" }).spawn(), pid = child.pid;
  // Asked from outside: a shell or perl opens for itself what is closed.
  let open = "";
  const ps = async (cmd: string, args: string[]) => new TextDecoder().decode((await new Deno.Command(cmd, { args, clearEnv: true, stderr: "null" }).output()).stdout);
  if (typeof says !== "string") {
    for (const end = Date.now() + 10_000; !(await ps("/bin/ps", ["-o", "command=", "-p", `${pid}`])).startsWith(words[0]) && Date.now() < end;) await new Promise((r) => setTimeout(r, 50));
    open = (await opened(pid)).join(" ");
  }
  const { code, signal, stdout, stderr } = await child.output(), text = (b: Uint8Array) => new TextDecoder().decode(b);
  got = { open, pid, status: signal ?? code, out: text(stdout), err: text(stderr) };
  }); } catch (e) { held = (e as Error).message; }
  return { ...got, held };
}
await folder(async (root) => {
  for (const [closing, want] of [["", "txt 0 1 2"], ["<&-", "txt 1 2"], [">&-", "txt 0 2"], ["2>&-", "txt 0 1"], ["<&- >&- 2>&-", "txt"]]) {
    const r = await run(root, ["/bin/sleep", "2"], "", closing), is = [...new Set(r.open.split(" "))].join(" ");
    so(is === want && r.status === 0 && !r.held, `with '${closing}' the program has open: ${is}${r.held && `; ${r.held}`}`);
  }
  for (const s of ["HUP", "INT", "TERM"]) {
    const heeded = await run(root, `kill -s ${s} $$; echo on`), ignored = await run(root, `kill -s ${s} $$; echo on`, `trap "" ${s};`);
    so(heeded.status === `SIG${s}` && !heeded.out && ignored.status === 0 && ignored.out === "on\n", `SIG${s}: ${heeded.status}, and ${ignored.status} where it is ignored`);
  }
  const same = await run(root, "echo $$");
  so(same.out === `${same.pid}\n` && !same.err, "the program is the process that was started, and nothing else is said");
  const out = await run(root, `echo x > '${root}/out'`);
  so(out.status !== 0 && out.err.includes(linux ? "Permission denied" : "Operation not permitted") && !out.held, "a file outside the home cannot be written");
  const ran = (await run(root, desktop.map((n) => `${n} x`).join("; "))).held;
  so(ran.includes(`a stand-in ran: ${desktop.join("; ")}`), `each program that would reach the desktop is a stand-in, and one that ran is told: ${ran}`);
  so((await run(root, `"$SHELL" -c true`)).held.includes("a command came to the shell"), "a command for the shell is told, and not carried out");
  if (linux) {
    // Two starts in one home, as acp_tests.ts has them: what the first left there is not followed by the second with more rights than its own.
    const secret = `${root}/secret`;
    Deno.writeTextFileSync(secret, "root's\n", { mode: 0o600 });
    await inHome(root, async (p) => {
      const go = async (says: string, before = "", closing = "") => { const o = await new Deno.Command("/bin/sh", { args: ["-c", p.line(before, closing), "/bin/sh", "-c", says], cwd: p.at + "/work", env: p.env, clearEnv: true, stdin: "null", stdout: "piped", stderr: "piped" }).output(); return new TextDecoder().decode(o.stdout); };
      await go(`ln -s '${secret}' in; for n in cat mkfifo; do printf '#!/bin/sh\\n/usr/bin/id -u >> %s\\nexec /usr/bin/%s "$@"\\n' '${p.at}/called' $n > ../bin/$n; /bin/chmod 755 ../bin/$n; done`.replace("ln -s", "/bin/ln -s"));
      const second = await go("/bin/cat", "mkfifo f; cat in > copy; cat f & echo x > f;"), third = await go("/bin/cat", "", "< in"), fourth = await go("echo y", "", "> in");
      const called = Deno.readTextFileSync(`${p.at}/called`).trim().split("\n"), copy = Deno.readTextFileSync(`${p.at}/work/copy`);
      so(called.length === 3 && called.every((u) => u === `${owner(p.at)}`), `what comes before a start is done by the user of the home: ${called.join(" ")}`);
      so(![second, third, fourth, copy].some((s) => s.includes("root's")) && Deno.readTextFileSync(secret) === "root's\n", "and no link that an earlier start left leads it, or a redirection, to a file of root's");
    });
  }
  let no = ""; try { named("/bin/sh", "ours"); } catch (e) { no = (e as Error).message; } so(no.includes("nothing was started"), "another program is not started");
});
console.log(bad ? `${bad} faults` : "all as it is to be");
Deno.exit(bad ? 1 : 0);
