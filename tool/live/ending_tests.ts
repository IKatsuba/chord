// After KILL of the window its keeper gives the terminal back and dies by KILL too: does every byte arrive where somebody reads, and does it end where nobody does?
//   blood build ending.main -o FILE && deno test --allow-run=/usr/bin/expect tool/live/ending_tests.ts -- FILE
// FILE is tool/ending, which starts nothing and is no chord. expect(1) gives it a terminal of its own, whose session it leads, as chord does where a terminal or ssh starts it and no shell.
const file = Deno.args[0];
const RESET = ["\x1b[?1000l", "\x1b[?1002l", "\x1b[?1006l", "\x1b[?2004l", "\x1b[?1004l", "\x1b[?2048l", "\x1b[<u", "\x1b[?1049l", "\x1b[?25h", "\x1b[0m"];
// The number is expect's own child, which it waits for only at the end, so it is no one else's before: a zombie if it has ended. A ps that fails is no answer.
const script = String.raw`
log_user 0
set timeout 10
set reads [lindex $argv 1]
set late [lindex $argv 2]
eval spawn -noecho [list [lindex $argv 0]] [lrange $argv 3 end]
set pid [exp_pid]
set from [clock milliseconds]
set ms -1
if {!$reads} {
  while {[clock milliseconds] - $from < 3000} {
    after 50
    if {[catch {exec /bin/ps -o stat= -p $pid} s]} { set ms "ps: [string map {| / \n { }} $s]"; break }
    if {[string match Z* $s]} { set ms [expr {[clock milliseconds] - $from}]; break }
  }
}
after $late
set all ""
expect {
  -re ".+" { append all $expect_out(buffer); exp_continue }
  eof {}
  timeout { append all TIMEOUT; catch {exec /bin/kill -KILL $pid}; catch {close} }
}
set how [wait]
binary scan $all H* hex
puts "$ms|$hex|[lrange $how 4 end]"
`;
/** `late`: how many ms the reader waits before it begins. */
async function end(reads: boolean, late = 0, fills = false) {
  const o = await new Deno.Command("/usr/bin/expect", { clearEnv: true, env: { PATH: "/usr/bin:/bin", TERM: "xterm-256color" }, args: ["-N", "-n", "-c", `set argv [list {${file}} ${reads ? 1 : 0} ${late}${fills ? " fills" : ""}]\n${script}`], stdin: "null", stdout: "piped", stderr: "piped" }).output(), text = new TextDecoder();
  const [ms, hex, how] = text.decode(o.stdout).trim().split("|");
  if (how === undefined) throw new Error(`expect: ${text.decode(o.stdout)} ${text.decode(o.stderr)}`);
  if (ms.startsWith("ps")) throw new Error(ms);
  return { ms: Number(ms), all: text.decode(Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16))), how };
}
const so = (ok: boolean, what: string) => { if (!ok) throw new Error(what); };

Deno.test("ending: every byte that gives the terminal back arrives where it is read, and is the last", async () => {
  for (const late of [0, 50, 300]) for (let i = 0; i < 20; i++) {
    const { all, how } = await end(true, late), from = all.indexOf(RESET[0]);
    so(from >= 0 && RESET.every((r) => all.slice(from).includes(r)) && all.endsWith(RESET.at(-1)!), `run ${i}, ${late} ms late: ${JSON.stringify(all)}`);
    so(how.includes("SIGKILL"), how);
  }
});

Deno.test("ending: where nobody reads it ends all the same, and soon", async () => {
  for (const fills of [false, true]) {
    const { ms, how } = await end(false, 0, fills);
    console.log(`${fills ? "full" : "not full"}: ${ms} ms`);
    so(ms > 0 && ms <= 2000 && how.includes("SIGKILL"), `${fills ? "full" : "not full"}: ${ms} ms (-1: not within 3 s), ${how}`);
  }
});
