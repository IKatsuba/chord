// Ends chord between the start page and the window, where no loop listens: by a signal, a ctrl+c, a closed terminal.
//   deno run -A tool/live/picker_gap.ts CHORD   (from the root, CHORD whole; needs macOS's expect)
// It is not behind the wall. It starts the shipped `chord.main`, as the guarded build refuses a start by name, with a fresh home and the stand-in for `npx`
// alone on PATH: main only, never `/new` or `/fork`.
// chord leads the session of a terminal of its own. Its stderr is a full pipe, so that it stops there at the line it has to say until the way out has been taken. PATH has
// a stand-in for npx only, that notes its start. A line for each way: how chord ended, whether the window opened after it and whether an agent was started.
const [chord] = Deno.args, dir = await Deno.makeTempDir({ prefix: "chord-gap-" }), sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
await Deno.writeTextFile(`${dir}/one.exp`, String.raw`
log_user 0
set timeout 20
lassign $argv app home how
proc say {s} { puts $s; flush stdout }
spawn -noecho /bin/sh -c "stty rows 24 cols 80; exec /usr/bin/env -i PATH=$home/bin HOME=$home XDG_CONFIG_HOME=$home/config XDG_STATE_HOME=$home/state TERM=xterm-256color $app 2>$home/err"
set pid [exp_pid]
expect "Select agent" {} timeout { say "no page"; exit 1 } eof { say "no page, and an end"; exit 1 }
after 200
send "\r"
expect -ex "\x1b\[?1049l" {} timeout { say "the page stays"; exit 1 }
after 400
if {[catch {exec ps -p $pid -o stat=}]} { say "it did not stop between the two"; exit 1 }
switch $how {
  TERM - INT - HUP { exec kill -$how $pid }
  ctrl+c { send "\x03" }
  lost { close }
}
after 300
exec touch $home/release
set again no
if {$how ne "lost"} { expect -ex "\x1b\[?1049h" { set again yes; if {$how eq "none"} { after 800; send "\x04" }; exp_continue } eof {} timeout { say "still there after 20 s"; exec kill -9 $pid } }
set r [wait]
say "window: $again, end: [expr {[llength $r] > 4 ? [lindex $r 5] : "status [lindex $r 3]"}]"
`);
// Then a key held over from the page into the window: 1 picks the agent, a prompt makes it ask for a permission at once, and 1 comes again.
await Deno.writeTextFile(`${dir}/held.exp`, String.raw`
log_user 0
set timeout 20
lassign $argv app home
proc say {s} { puts $s; flush stdout }
proc ms {} { clock milliseconds }
spawn -noecho /bin/sh -c "stty rows 24 cols 80; exec /usr/bin/env -i PATH=$home/bin HOME=$home XDG_CONFIG_HOME=$home/config XDG_STATE_HOME=$home/state TERM=xterm-256color $app 2>$home/err"
expect "Select agent" {} timeout { say "no page"; exit 1 }
after 200
set from [ms]
send "1"
# Under the splash Enter sends nothing.
expect "for shortcuts" {} timeout { say "no window"; exit 1 }
send "x\r"
expect "Yes" {} timeout { say "no request"; exit 1 }
after 30
set at [expr {[ms] - $from}]
send "1"
after 300
set first [file exists $home/answered]
after 800
send "1"
after 300
say "[expr {$at < 700 ? "in time" : "too late: $at ms"}], held: [expr {$first ? "answers" : "nothing"}], rested: [expr {[file exists $home/answered] ? "answers" : "nothing"}]"
send "\x03"; after 100; send "\x03"; after 100; send "\x04"
expect eof
`);
const held = async () => {
  const home = `${dir}/held`;
  for (const d of ["config/chord", "bin"]) await Deno.mkdir(`${home}/${d}`, { recursive: true });
  await Deno.writeTextFile(`${home}/bin/npx`, `#!/bin/sh
while read -r line; do case "$line" in
  *'"initialize"'*) echo '{"jsonrpc":"2.0","id":0,"result":{"protocolVersion":1}}';;
  *'"session/new"'*) echo '{"jsonrpc":"2.0","id":1,"result":{"sessionId":"s"}}';;
  *'"session/prompt"'*) echo '{"jsonrpc":"2.0","id":7,"method":"session/request_permission","params":{"sessionId":"s","toolCall":{"toolCallId":"c","title":"Run"},"options":[{"optionId":"y","name":"Yes","kind":"allow_once"}]}}';;
  *optionId*) : > ${home}/answered;;
esac; done
`, { mode: 0o755 });
  await Deno.writeTextFile(`${home}/config/chord/settings.json`, JSON.stringify({ offeredAgents: ["claude"] }));
  const out = new TextDecoder().decode((await new Deno.Command("expect", { args: [`${dir}/held.exp`, chord, home] }).output()).stdout).trim();
  const end = "in time, held: nothing, rested: answers";
  console.log(`${out === end ? "ok " : "NOT"} a held 1: ${out}${out === end ? "" : `; and not ${end}`}`);
  return out === end;
};
const one = async (kind: string, how: string, end: string) => {
  const home = `${dir}/${kind}-${how}`;
  for (const d of ["config/chord", "bin"]) await Deno.mkdir(`${home}/${d}`, { recursive: true });
  await Deno.writeTextFile(`${home}/bin/npx`, `#!/bin/sh\necho started >> ${home}/agent\nexec /bin/cat > /dev/null\n`, { mode: 0o755 });
  await Deno.writeTextFile(`${home}/config/chord/settings.json`, JSON.stringify({ offeredAgents: [kind === "missing" ? "goose" : "claude"] }));
  await Deno.writeTextFile(`${home}/config/chord/keybindings.json`, JSON.stringify({ bindings: [{ context: "Select", bindings: { "ctrl+c": "select:cancel" } }] }));
  await new Deno.Command("mkfifo", { args: [`${home}/err`] }).output();
  const pipe = new Deno.Command("/bin/sh", { stderr: "null", args: ["-c", `cd ${home}; exec 3<>err; yes >&3 & y=$!; sleep 0.5; kill $y; touch full; until [ -e release ]; do sleep 0.05; done; cat <&3 > said & c=$!; until [ -e over ]; do sleep 0.05; done; sleep 0.2; kill $c`] }).spawn();
  while (!(await Deno.stat(`${home}/full`).catch(() => null))) await sleep(30);
  const out = new TextDecoder().decode((await new Deno.Command("expect", { args: [`${dir}/one.exp`, chord, home, how] }).output()).stdout).trim();
  for (const f of ["release", "over"]) await Deno.writeTextFile(`${home}/${f}`, "");
  await pipe.status;
  const has_agent = !!(await Deno.stat(`${home}/agent`).catch(() => null)), has_said = (await Deno.readTextFile(`${home}/said`)).includes("chord: ");
  const got = `${out}, agent: ${has_agent ? "started" : "none"}, words: ${has_said ? "said" : "none"}`;
  console.log(`${got === end ? "ok " : "NOT"} ${kind} ${how}: ${got}${got === end ? "" : `; and not ${end}`}`);
  return got === end;
};
const ways: [string, string][] = [["TERM", "SIGTERM"], ["INT", "SIGINT"], ["HUP", "SIGHUP"], ["ctrl+c", "SIGINT"], ["lost", "SIGHUP"]];
const jobs = [held, ...["keys", "missing"].flatMap((kind) => [
  () => one(kind, "none", kind === "keys" ? "window: yes, end: status 0, agent: started, words: said" : "window: no, end: status 1, agent: none, words: said"),
  ...ways.map(([how, by]) => () => one(kind, how, `window: no, end: ${by}, agent: none, words: said`)),
])];
let right = true;
await Promise.all(Array.from({ length: 6 }, async () => { for (let j; (j = jobs.shift());) right = (await j()) && right; }));
await Deno.remove(dir, { recursive: true });
Deno.exit(right ? 0 : 1);
