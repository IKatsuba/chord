// WHAT STANDS BETWEEN A MONITOR'S COMMAND AND THIS MACHINE.
// chord gives an agent's command to `$SHELL -c COMMAND`, unasked. In a run SHELL is `shell()` of here, a script of the run's own home, and it carries out no text but the ones of `commands`, compared whole. Anything else is written to `refused`, which fails the shot, and nothing of it is run.
// The agent has its half of it: `call:monitor?run=WORD` of agent.ts takes a word of this table and puts the text in its place; `command=` it takes only for what chord itself is to refuse, a blank one.
// Each command uses the shell's own words and `sleep`, and writes nowhere but in the run's home. None has an end that depends on another: what ignores TERM ends by itself after DEAF seconds, all others after LONG at most, should chord have failed to end it.
const DEAF = 20, LONG = 40, idle = (s: number) => `n=0; while [ $n -lt ${s * 5} ]; do n=$((n+1)); sleep 0.2; done`;
/** One budget for the whole of a command that waits for steps: a cue that never comes is written to `missed`, which fails the shot. The last wait, after all cues, just ends. */
const budget = `n=0; w=; tick() { n=$((n+1)); if [ $n -gt ${LONG * 5} ]; then [ -z "$w" ] || echo "$w" >> "$HOME/missed"; exit 75; fi; sleep 0.2; }; cue() { w=$1; while [ ! -f "$HOME/log.cue.$1" ]; do tick; done; w=; }; `;
export const commands: Record<string, string> = {
  one: "echo one",
  none: "true",
  three: "echo one; echo two >&2; echo three",
  merged: "echo out; echo err 2>&1",
  bad: "echo bad; exit 3",
  missing: "no-such-program-of-the-run",
  ticks: "i=0; while [ $i -lt 5 ]; do i=$((i+1)); echo tick $i; sleep 0.6; done",
  hold: `echo up; ${idle(LONG)}`,
  quiet: idle(LONG),
  // Lines when a step makes the file: so a shot says when an event comes.
  cued: `echo ready; ${budget}for c in a b c d; do cue "$c"; echo "line $c"; done; while :; do tick; done`,
  cueexit: `${budget}cue x; echo last words; exit 0`,
  // Ignores TERM: only KILL ends it.
  deaf: `trap '' TERM; echo deaf; ${idle(DEAF)}`,
  // The same without a word.
  heedless: `trap '' TERM; ${idle(DEAF)}`,
  // Starts others that ignore TERM, and waits for them.
  brood: `echo brood; (trap '' TERM; ${idle(DEAF)}) & (${idle(DEAF)}) & wait`,
  // Ends after three seconds and leaves one behind in its group that ignores TERM and holds its stdout; the seconds are for the run to see the group with its leader.
  leaves: `(trap '' TERM; ${idle(DEAF)}) & echo gone; sleep 3; exit 0`,
  killed: "echo hit; kill -9 $$",
  // Its last line has no end.
  open: "echo whole; printf half",
  flood: "i=0; while [ $i -lt 5000 ]; do i=$((i+1)); echo line $i; done; sleep 5",
  bytes: `l=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx; l=$l$l$l$l$l$l$l$l; l=$l$l$l; i=0; while [ $i -lt 900 ]; do i=$((i+1)); echo $l; done; sleep 5`,
  many: "i=0; while [ $i -lt 130 ]; do i=$((i+1)); echo line $i; done; sleep 3",
  long: `l=wide; for i in 1 2 3 4 5 6 7 8 9; do l=$l$l; done; echo "$l"; sleep 3`,
  shown: `printf '\\033[31mred\\033[0m *and* _plain_\\n\\n    four in\\n\\ttab\\n'; ${idle(DEAF)}`,
};
const quote = (s: string) => `'${s.replaceAll("'", `'"'"'`)}'`;
const editor = (home: string) => `if [ "$#" = 4 ]; then
  [ "$1" = -c ] && [ "$2" = 'editor "$1"' ] && [ "$3" = editor ] || no "no call of the editor: $*"
  at='${home}/tmp'; folder=\${4%/prompt.md}; name=\${folder#"$at/"}
  case "$name" in chord-prompt-*) ;; *) no "the editor for another file: $4" ;; esac
  case "$name" in */*|*..*) no "the editor for another file: $4" ;; esac
  [ "$4" = "$at/$name/prompt.md" ] && [ -d "$folder" ] && [ ! -L "$folder" ] && [ -f "$4" ] && [ ! -L "$4" ] || no "the editor for another file: $4"
  '${home}/run/guard' editor || no 'the guard of the run did not hold'
  [ -x '${home}/bin/editor' ] && [ ! -L '${home}/bin/editor' ] || no 'the editor is none of the run'
  exec '${home}/bin/editor' "$4"
fi
`;
/** The shell of a run in `home`. `guard` is the run's own check, which the start script asks through this shell as well. The command keeps the shell's pid and group; the pid is written to `monitors` with the word of the command and the start, so that what is left can be counted by the group.
 * With `edits`, for a run that brings an editor of its own, one more call is carried out: the one by which chord opens the person's editor on the draft that it has put in a folder of its own. It is compared whole too, and the run's `bin/editor` is started by its path. Without it the script is the same to the byte as before there was one. */
export const shell = (home: string, tools: string, less?: string, edits = false) => `#!/bin/sh
no() { echo "monitor: $1" >> '${home}/refused'; exit 9; }
unset ENV BASH_ENV
${edits ? editor(home) : ""}[ "$#" = 2 ] && [ "$1" = -c ] || no "called with $# words"
[ "$2" = ${quote(`'${home}/run/guard' shell`)} ] && exec '${home}/run/guard' shell
case "$2" in
${Object.entries(commands).filter(([w]) => w !== less).map(([w, c]) => `  ${quote(c)}) word=${w} ;;`).join("\n")}
  *) no "not one of commands.ts: $2" ;;
esac
'${home}/run/guard' monitor || no 'the guard of the run did not hold'
[ "$(command -v sleep)" = '${tools}/sleep' ] && [ '${tools}/sleep' -ef /bin/sleep ] || no 'sleep is none of the run'
[ "$(command -v ps)" = '${tools}/ps' ] && [ '${tools}/ps' -ef /bin/ps ] && [ "$(command -v grep)" = '${tools}/grep' ] && [ '${tools}/grep' -ef /usr/bin/grep ] || no 'ps or grep is none of the run'
[ "$(pwd -P)" = '${home}/work' ] || no "in $(pwd -P)"
at=$(LC_ALL=C TZ=UTC ps -o lstart= -p $$) || no 'ps does not say when it began'
case "$at" in [MTWFS][a-z][a-z]' '[JFMASOND][a-z][a-z]' '[' '0-9][0-9]' '[0-2][0-9]:[0-5][0-9]:[0-6][0-9]' '20[0-9][0-9]*) ;; *) no "it began '$at'" ;; esac
is="$$ $word $at"
echo "$is" >> '${home}/monitors' && grep -qxF "$is" '${home}/monitors' || no 'its pid could not be written down'
exec /bin/sh -c "$2"
`;
