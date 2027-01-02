# AGENTS.md

This repository holds chord, a terminal app written in Blood, its website
and the Cursor Cloud ACP adapter. Read `README.md` for the tour and
`docs/guide.md` for commands and settings. For reference only, the Dart app,
its framework chord_tui and its site are at the tag `dart-final`, and the
TypeScript app is at `ts-final`.

Chord is its own specification. What it does today is right. Its tests
and saved screens hold that behaviour. Change them only when the behaviour
changes on purpose. `docs/design/` is history. Keep adding decisions and
their reasons to `docs/decisions.md`. Leave earlier entries intact.

## The board and Git

Use `board status`, `board next` and `board show CHD-n` for project CHD.
Every write takes `--actor` with your own name. See `board skill`.

Work on a branch per task, `git switch -c <key> main`. Never work on main.
Stage only your paths. Make signed conventional commits without trailers.
Use plain `git commit` and check for `gpgsig` in `git cat-file commit HEAD`.
If signing fails, stop and report it. Never push or publish.

## Code

- Write in English. Keep private paths, keys and machine names out of the
  tree. Comments explain why. Match the layout nearby. Blood has no formatter.
- Write tools kept in the repository in Blood. Use Deno for temporary scripts
  and scripts outside the repository. CHD-863 moves the remaining Deno tools
  to Blood.
- Try `std` and Blood's packages first. If one falls short, take the options
  to the owner before writing a workaround. Keep copyright and licence
  notices at the head of every file derived from another source.
- Build on Blood's `tui` and `terminal`. Put reusable terminal features in
  packages that know nothing of chord or agents. Split text only with
  `cells.grapheme_end` and draw it through `cellkit.Rows`.
- `core` and `cellkit` share `cells` and never import each other. `cells`
  uses only `std`. `core` also uses `cells`, `regex`, `semver` and `yaml`.
  Check both `cells` and `core` for `needs` outside tests. It is forbidden
  even though the compiler accepts it with `caps: []`.

## Build

Run from the repository root with Blood 0.0.29 on an Apple silicon Mac.
See `targets()` in `tool/dev/targets.blood` for the minimum system versions.
`build` and `pack` refuse binaries that require a newer system.

- macOS 15 or later on arm64 and x64, with Blood's default processor
  for each.
- Linux on any arm64 or x86-64 processor, with a readable `/proc` and
  glibc 2.34 or later by symbol versions. Both binaries started on
  Ubuntu 22.04 (2.35) and Debian 12 (2.36). No musl build.

**Always build with -o. Never overwrite the owner's binary, `chord`.**
Throughout this file add `--no-remote --no-lock` after `deno run` or
`deno test`. Disable Deno's update check too.

```sh
export PATH="$HOME/.blood/bin:$PATH"
export DENO_NO_UPDATE_CHECK=1
blood pkg fetch                       # restore missing packages
mkdir -p build
blood build chord.main -o build/chord
blood build fake.main -o build/chord-fake
blood check && blood lint             # when the unit is finished
```

After a manifest change, build each entry because `blood check` and `blood lint`
miss the build failure when a package others depend on holds an entry that
needs system access.

Run the project's `dev` CLI with `blood run dev.main -- <command>`.

- `chord [--fake] [--qa [name]] [args...]` builds in `build/dev/` and runs
  chord from source. Put these options before chord's own arguments.
  `--fake` uses the scripted agent in `tool/live/agent.ts` (needs Deno)
  and keeps state and settings in `/tmp/chord-fake.state` and
  `/tmp/chord-fake.config`.
  `--qa` recreates the working folder `/tmp/chord-qa` or
  `/tmp/chord-qa.<name>` and its siblings with `.state` and `.config`
  appended, even with `--fake`. An empty name disables `--qa`.
  **Plain `--qa` starts a real agent and reads the provider's real limits.**
  Teams use `--fake` and still need the wall for live checks. A later
  `--agent-command` overrides the scripted agent. A later `-C` or `--cwd`
  overrides the QA working folder.
- **`release chord` alone publishes.** Teams use `--only` with local stages.
  See Release below and `blood run dev.main -- release --help`.

To build darwin-x64 on Apple silicon put Homebrew's `lld@21` on PATH.
The binaries run under Rosetta.

```sh
export PATH="$(brew --prefix lld@21)/bin:$PATH"
blood build chord.main --target x86_64-apple-darwin -o build/chord-darwin-x64
blood build fake.main --target x86_64-apple-darwin -o build/chord-fake-x64
```

Teams use these Docker commands for their own Linux builds and tests.
A release needs none of them. `up` fetches the packages, then disconnects the
network. Nothing of the Mac is mounted in the build container. `sync`
copies the working tree, including uncommitted changes. `run`, `build`
and `cross` sync first. Run only one of these four at a time.

```sh
linux_box() { deno run --no-remote --no-lock -A tool/linux/box.ts "$@"; }
linux_box up
linux_box build chord.main fake.main hosting.main ending.main
linux_box cross chord.main fake.main hosting.main ending.main
```

Both build on arm64. `build` writes `chord`, `fake`, `hosting` and `ending`
in `build/linux-arm64/`. `cross` writes them in `build/linux-x64/`.
Each uses a separate store and sets `BLOOD_CPU=generic` and
`BLOOD_NO_RELR=1`. When done use `linux_box down` or `linux_box down x64`.
Each removes both containers for that processor.

Keep the compiler's normal home. Blood keeps a store per workspace in its
shared cache and refuses a store inside the workspace. Before deleting a
copy, find its default store from inside that copy.

```sh
grep -lF "\"physical_path\":\"$(pwd -P)\"" ~/.cache/blood/v1/ws/*/origin
```

Remove only the store folder containing the single matching `origin`.
Stop if there is no match or more than one. Never run `blood cache prune`.

## Website

`site/` is chord's website, a Blood package of its own. One Wasm program
lives between calls from the page. It draws through `cellkit.Hosted` and
`tui`. The page's script carries bytes between wterm and the program and
handles its browser requests.

On `/install`, select a command with the arrows. Press c or Enter to copy
it. With GitHub focused, Enter opens the link. Tap COPY to copy a command.
A tap elsewhere on a card only selects it.

`/chord_tui` and paths under it open home and replace the address.
Other unknown paths show PAGE NOT FOUND.

On `/chord`, press P for the prompt, A for permission, L for the plan or S
for start. Ctrl+Q leaves the screen. Keep these screens in `chord.ui`.
They run without an agent, a process, files or the network. The build test
compiles `site.wasm` and checks that it imports nothing.

The index on `/chord` says ENTER PLAYS or, for a still, ENTER SHOWS.
On `/chord/<name>` a still says STILL, with no clock or play controls.
A moving recording plays once and shows elapsed and total time. Space
or a tap pauses or plays, ← and → step and R restarts. On the home page
tap FIG. 1 to play or pause and give it focus for the step and pan keys.

On a recording's page R retries a failed load. P and N open the previous
and next recordings. Esc returns to the recording's row in the index.
Below 51 columns Shift+← and Shift+→ pan. On a phone the arrows on the
key row step through a moving recording. Swipe sideways on a cut recording
to pan and up or down to scroll the page.

After a stable release make the ten recordings again. Requires tmux.
Set model names in `tool/recordings/scenes.ts`
and `tool/recordings/bugfix.md`. The prompts and settings are in `scenes.ts`.

```sh
deno run -A tool/recordings.ts [--build=FILE] [--out=DIR] [NAME...]
```

By default this builds `fake.main` as `build/chord-fake` and records every
scene at three sizes in `site/recordings/`. Give FILE to use an existing
build, DIR to write elsewhere and names to record just those scenes.

If the SHA-256 is missing from `tool/live/builds.ts`, the tool prints the
line to add to `BUILDS` and starts no session. Commit that line and run
again. The sum for `build/chord-fake` holds only when built under that
name. The signature includes the file name.

The tool names the files it writes. It leaves a recording alone if only
clocks and pulsing marks differ. Set the lengths in `site/flows.blood` to
the times it reports. Check the recordings on the site.

The build and its test need `/usr/bin/unzip` and `wasm-ld`. Homebrew's
`lld@21` provides `wasm-ld` on a Mac. On Ubuntu, install `lld` for `wasm-ld`
and `unzip` separately.
`site/tool/build.ts` pins wterm and JetBrains Mono by checksum and caches them
in `build/site_cache/`. It runs the `notices` stage and copies
`build/release/NOTICES` to the site as `NOTICES.txt`. It replaces
`build/site/`. Any other output folder must be new or empty.
Build with the base the host serves, e.g.
`--base=/docs/chord/`. Preview with the same base and folder. Serve files
as they are, Wasm as `application/wasm`. For other paths under the base
return `index.html` with status 200 if the last part has no extension,
otherwise 404.

```sh
deno run -A site/tool/build.ts build [--base=/] [--out=DIR]
deno run -A site/tool/build.ts serve [--base=/] [--port=8080] [--out=DIR]
deno test -A tool/recordings_tests.ts
blood test site
deno test -A site/tool/build_tests.ts site/tool/space_tests.ts
```

Use only ego-browser for browser checks. Run one driver at a time in the
task space `chord blood site`, on the loopback preview alone. Never touch
the owner's spaces, tabs, cookies, cache, storage or clipboard. Replace
`window.open` and clipboard writes in the page. Never use `keyboard.paste()`.

`look.ts` serves an existing build at `/`. Give steps in order, e.g.
`key:F1 text size:390x844 text`. Keys take `ctrl+` or `shift+`, as in
`key:shift+Left`. Other steps are `click:COL,ROW` (from zero),
`wheel:ROWS` (positive down), `wait:MS` and `shot:/FILE.png`.
`swipe:COL,ROW,RIGHT,DOWN` starts at a cell (from zero) and moves by
pixels. Use `0,0` for the last two numbers to tap. The browser tests
build and serve their own copies. At both `/` and `/docs/chord/`,
`browser_tests.ts` checks keys, clicks, touch, Back and Forward, old paths
and reloads on inner pages. At `/` it also checks resize and copying.

```sh
deno run -A site/tool/look.ts [--dir=build/site] [--path=/] \
  [--size=1440x900] STEP...
deno test -A site/tool/browser_tests.ts site/tool/browser_tester_tests.ts \
  site/tool/film_tester_tests.ts
```

Only the owner, or main on the owner's word, publishes the site. It is at
https://chord.katsuba.dev, Vercel's project `chord` in the team `katsubadev`.
Build it for `/` from `main` and send a copy of the folder, as the CLI leaves
files in it. `site/web/vercel.json` answers inner pages. Then open an inner
page, and one that is not there with an extension, which has to give 404.

```sh
D=$(mktemp -d) && cp -R build/site/. "$D" && cd "$D" &&
vercel link --yes --project chord --scope katsubadev &&
vercel deploy --prod --yes --scope katsubadev
```

## Tests

Use incremental `blood check` and `blood test` in this checkout. Keep its
store warm and verdict caching on. A fresh copy starts cold. Use
`BLOOD_NO_VERDICT_CACHE=1` only if you doubt a cached verdict.

While working, run `blood test FILE` on the changed file. Blood picks the
sibling tests and callers. Run saved screen tests when the drawing changes.
Before a merge run the whole suite once with `blood test` in the foreground.
A background job can inherit an ignored SIGINT.

Put `@tag("clock")` before a test that bounds elapsed time from above or
depends on what falls into one frame or window; a mere guard against hanging
needs no tag. Both Linux jobs run these tests one at a time. GitHub's Mac
skips them. The release's `quality` stage runs them on the Mac with
`BLOOD_JOBS=1 blood test --tag clock`. Plain `blood test` runs all.

`blood test` has no `--target`. On Apple silicon it tests arm64 only.
For Intel Macs check `app/host` with this probe and the live checks below.
The probe starts `/bin/sleep` and itself as `claude` in a private
temporary directory. It signals only the processes it starts.

```sh
F=build/hosting-x64
blood build hosting.main --target x86_64-apple-darwin -o "$F" &&
  deno test --allow-run="$F" --allow-read="$F" \
    tool/live/hosting_tests.ts -- "$F"
```

On Linux arm64 use the build container above.

```sh
linux_box run blood test app/host/linux_tests.blood
linux_box run blood check
linux_box run blood lint
linux_box run blood test
linux_box run sh -ec 'mkdir -p build
  blood build hosting.main -o build/hosting
  deno test --no-remote --no-lock --allow-run=build/hosting \
    --allow-read=build/hosting tool/live/hosting_tests.ts -- build/hosting
  blood build gating.main -o build/gating
  d=$(mktemp -d)
  build/gating "$d"'
```

Every line from `build/gating` must start with `ok`.

The x64 compiler needs x86-64-v3 and cannot run under Rosetta. Follow
`tool/linux/qemu.md` to run `blood check && blood test FILE` in the x64
Linux guest. Read the result printed by `qa`. QEMU can exit with 0
after a failed test. The whole suite can exceed the two-hour timeout.

Tests of suspended starts and signalling by token run only on macOS.
Tests of Linux system calls, the gate and the keeper's Linux signal mask
run only on Linux. A test that returns early on the other system counts
as a pass there. Take system constants from `app/host/numbers.blood`.

Run the live checks when their subject changes. If agent launching or the
wall has changed since the five guards last passed, run them first on
each build. A new build alone needs a new SHA-256 entry, no repeat of
the guards.

### Safety

- Never reach a real agent, model, provider or package manager. Use invented
  teams and MCP entries and only the run's own loopback servers. Never use
  the enclosing chord's server. Keep tokens out of logs and captures.
- Give every chord run, even `--help`, a fresh temporary working folder,
  HOME, XDG_CONFIG_HOME, XDG_STATE_HOME and TMPDIR. Verify them before
  writing. Never read or change the person's settings or records.
- Start with an empty environment. Use the live scripts' wall and private
  PATH with stand-ins for runtimes, launchers, editors, links and clipboard
  tools. On Linux include `xdg-open`, `powershell.exe`, `wl-paste`, `wl-copy`,
  `xclip` and `xsel`. Run only harmless commands. Use only monitor commands
  from `tool/live/commands.ts` behind the refusing shell. Keep the desktop
  and clipboard untouched.
- Use `fake.main` with a scripted `--agent-command`. It refuses agent starts
  without one and uses fixtures for limits. Only the picker check below
  starts the shipped program.
- Capture in a private pty or detached tmux with passthrough off. Escape
  control characters before printing. Stop on failure. Check that no
  process, monitor or tmux session of the run remains.

### Saved answers

Add one line per input to `PACKAGE/cases/NAME.cases`. Use `blood test` on
the neighbouring `NAME_tests.blood` except in two cases.

- For `core/cases/spent.cases` run `blood test core/cases/reopened_tests.blood`.
- For `cellkit/cases/asked.cases` run `blood test cellkit/loop_tests.blood`.
  It reports differences directly and writes no file. Review the result
  and edit `cellkit/cases/asked.txt` by hand.

Except for `asked`, a mismatch writes `build/cases/PACKAGE/NAME.txt`.
Review it before replacing `PACKAGE/cases/NAME.txt`.

The server and release tests write `build/cases/core/serving/server.txt`
and `build/cases/release.txt` for `core/serving/server.txt` and
`tool/dev/cases/release.txt` respectively.
Agent pins appear in `core/cases/agents.txt` and `app/cases/cli.txt`.
Changing chord's version leaves the answers and saved screens alone.
The screens keep `SAVED_VERSION` in `app/ui/shots_tests.blood`.
For a version of another length set it to that version and review the
screens again.

After an intended screen change run `blood test app/ui/NAME_tests.blood`
on the test that reads it. Review each new `build/screens/GROUP/SHOT.golden`
and copy the right ones to the same paths under `app/ui/screens/`. Omit
GROUP for ungrouped screens. A test may stop at the first difference.
Rerun until it passes.

Start a screen with just the first line saying what stays fixed. Add steps
in `steps.jsonl` where used. Edit the group's `carets.txt`, `line/rows.txt`,
`line/held.txt`, `keys/panel.txt` and `crash/rows.jsonl` by hand.

### Live checks

Never start chord by hand in a container except to run a release binary
with `--version` alone, directly or through its npm launcher. Use
`--network none`. Start with an empty environment and fresh, empty HOME
and XDG folders. Mount neither a home directory nor the Docker socket.

On Linux run the live scripts only through `linux_box live` or
`linux_box live x64` (Rosetta). Each creates a separate container on
first use. Only loopback is available.
The root and checkout are read-only. Keep the scripts and builds unchanged
during a run. Each home has its own unprivileged uid. The scripts check
both halves of the wall before each start.

Use a fresh short absolute directory D for each run. Commit the SHA-256
of `$D/bin/ours` as one line in `BUILDS` in `tool/live/builds.ts` before
starting it. The scripts check the bytes at each start.

On macOS substitute `build/chord-fake-x64` for an Intel build.

```sh
L=tool/live
D=$(mktemp -d /tmp/chord.XXXXXXXX) || exit 1
D=$(cd "$D" && pwd -P) || exit 1
mkdir "$D/bin" && cp build/chord-fake "$D/bin/ours" || exit 1
shasum -a 256 "$D/bin/ours"
```

On Linux use this instead. For x64 change `live` to `live x64` and
`linux-arm64` to `linux-x64`. Prefix each Deno command below with
`linux_box live` or `linux_box live x64`. For the first control put
`env WALL_ONLY=1` after that prefix. Use `-A` for `identity_check.ts`
in the container. For the last three commands use `$B/fake`, `$B/chord`
and `$B/ending` and skip the build.

```sh
L=tool/live
B=build/linux-arm64
# First use prints Docker's IDs. Keep them out of D.
linux_box live true || exit 1
D=$(linux_box live mktemp -d /tmp/chord.XXXXXXXX) || exit 1
linux_box live chmod 755 "$D" || exit 1  # The run's user must read the build.
linux_box live mkdir "$D/bin" || exit 1
linux_box live cp "$B/fake" "$D/bin/ours" || exit 1
linux_box live sha256sum "$D/bin/ours"
```

Controls for the wall, launcher and process identity start no chord.

```sh
WALL_ONLY=1 deno run -A "$L/wall_try.ts" "$D"  # confinement and file list
deno run -A "$L/walled_try.ts"                 # build and shell checks
deno test -A "$L/walled_tests.ts"              # launcher failures
deno run --allow-ffi --allow-run=/bin/bash,/bin/ps,/bin/sleep,/usr/bin/expect \
  "$L/identity_check.ts"                       # signal only the known child
```

When the guards are due, run the controls first, then these in order.

```sh
deno run -A "$L/guard.ts" "$D"          # agents start only scripted children
deno run -A "$L/refuse.ts" "$D"         # no command means no agent, even in mcp
deno run -A "$L/acp_guard.ts" "$D"      # client starts only scripted agents
deno run -A "$L/guard_monitor.ts" "$D"  # only the refusing shell runs
deno run -A "$L/guard_write.ts" "$D"    # only the agreed file and bytes
```

Choose the checks that reach the change. Window checks need tmux and expect.

```sh
deno run -A "$L/window_path.ts" "$D"    # start through resume at two sizes
deno run -A "$L/shoot.ts" "$D" NAME     # capture a scene from shots.ts
deno run -A "$L/leaving.ts" "$D"        # team exits, records and cleanup
deno run -A "$L/crash.ts" "$D" trap kill  # keeper after a crash or KILL
deno test -A "$L/print_tests.ts" -- "$D"  # -p pipes, signals and closed fds
deno test -A "$L/acp_tests.ts" -- "$D"    # acp streams and stalled clients
deno test -A "$L/mcp_tests.ts" -- "$D"    # mcp replies, asks, guard and exit
deno run --allow-read "$L/readers.ts" build/chord-fake build/chord
blood build ending.main -o build/ending
deno test --allow-run=/usr/bin/expect "$L/ending_tests.ts" -- build/ending
```

On both systems, `readers.ts` checks that all provider reader strings it
looks for occur only in the shipped binary and all fixture strings only in
the fake. It runs neither binary. `ending_tests.ts` checks terminal
restoration after KILL.

For Intel Macs replace the last three commands with these.

```sh
deno run --allow-read "$L/readers.ts" \
  build/chord-fake-x64 build/chord-darwin-x64
blood build ending.main --target x86_64-apple-darwin -o build/ending-x64
deno test --allow-run=/usr/bin/expect "$L/ending_tests.ts" -- build/ending-x64
```

**macOS picker.** `picker_gap.ts` starts the shipped chord outside the wall.
It checks signals, terminal loss and held keys between picking and opening
the window. Only main may start, with a fresh home and a scripted `npx`
alone on PATH. **Never add /new or /fork.** Each line must say `ok`.

Before any run, isolate the script and get a review because it is untried
since the move to `tool/live`, with `expect` inheriting the caller's HOME
and PATH, no TMPDIR for the shipped child and no quoting for shell paths
containing spaces.

## Tables and notices

Edit these tables by hand. Keep each file's format and licence.

- `core/agents.blood` — ACP registry IDs, packages and pinned versions.
  Keep one `KnownAgent { name:` line per agent for `tool/live/runtimes.ts`.
- `core/price_data.blood` — @pydantic/genai-prices 0.4.2, one line per model.
- `core/currency_signs.blood` — copy en-US signs from ICU 78.1 (CLDR 48).
- `cells/width.blood` — sort chord's wide and zero-width range pairs.
- `cellkit/letters.blood` — add fzf-for-js letter runs as ordered pairs.
- `cells/graphemes.blood` — characters 1.4.1, update with Unicode (now 16).
- `cellkit/gfm/tables.blood` — markdown 7.3.1, update only with HTML entities
  or Unicode case folding (now 14).

NOTICES uses this tree and Blood's own files. List licences for ported code
under `ported` in `tool/notices.json`. If a header changes, check the file
and sum reported by the notices test before updating the sum there.

```sh
blood test tool/dev
```

## Release

**`release chord` publishes to npm, pushes a tag and makes a GitHub draft.**
Only the owner, or main on the owner's word, may run `sign`, `notarise`,
`publish` or use `--bump`, `--channel` or `--dry-run`.

Teams may run the other stages locally with `--only`. If a release is
unfinished, even a local selection resumes it. Run only `--only notices`
in that case. Local Mac builds are signed ad hoc.

For local packaging use an Apple silicon Mac with `lld@21` and Docker.

```sh
blood run dev.main -- release chord --only build,notices,pack,formula &&
ruby -c build/release/chord.rb
```

Before npm sign-in and the version commit, the release starts Docker
(OrbStack or Docker Desktop) and the Linux container as needed for
`build` and `selftest`. At the end, even after a failure or Ctrl+C, it
removes a container it made or stops one it started. It leaves an already
running container alone. Docker stays on and the image stays.

Under `blood run`, Ctrl+C returns the prompt before cleanup finishes.
After a closed terminal or KILL, run `docker rm -f chord-blood-arm64`
if the release made the container, or `docker stop chord-blood-arm64`
if it started a stopped one.

Stages in order, with output in `build/release/`.

- `install` fetches the pinned Blood packages.
- `quality` runs lint and clock tests, plus check and suite unless CI passed.
- `build` builds and checks all four binaries.
- `sign` signs both Mac binaries with the Developer ID and hardened runtime.
- `selftest` starts each binary with `--version` alone.
- `notarise` submits both Mac binaries to Apple and records their checksums.
- `notices` checks `tool/notices.json` and writes `NOTICES` on any system.
- `pack` checks archives and npm tarballs and writes `SHA256SUMS`.
- `formula` writes `chord.rb` from the checked archives for stable versions.
- `publish` sends npm packages (platforms first), the tag and a GitHub draft.

Local `pack` takes `--without-npm` to skip npm tarballs. Packing them needs
the reviewed Node and npm in isolation. The only Homebrew command allowed
is `brew --prefix lld@21`.

For a release you also need Rosetta, one Developer ID Application identity and
the `roost-notary` keychain profile. Start in a terminal with
`gh` signed in and a clean `main` level with `origin`
(`IKatsuba/chord`), or the matching branch for `--channel`. npm runs
`npm login` if needed and asks for browser approval five times. `--bump`
commits and pushes `core/version.blood` before the stages. Enable
`commit.gpgsign`.

`--dry-run` takes the release lock, signs with the Developer ID and packs
the tree's current version. It only previews the bump, npm login, Apple
submission and publication. Only `build/` and tool caches keep changes.

After a break rerun `blood run dev.main -- release chord` without `--bump`.
To abandon a stopped release, `rm -r .release/chord` discards its state.
This undoes no push or publication. Once npm has any package, finish the run.

Write the notes and publish the GitHub draft to make the archives public.
For a stable release, then put `build/release/chord.rb` in the tap (CHD-852)
and remake the site's recordings (Website above).

Get separate reviewer approval before the Node control on a Mac.

```sh
blood build walling.main -o build/walling && build/walling
```

## Changing chord

With an empty draft, ? shows shortcuts. Ctrl+P opens the palette. Type /
to list commands. Tab fills in a name and Enter takes the highlight. Chord's
own names win ties. Keep keys, help, completions and the palette together.

Main owns the session list and handles `/team`. `/new` opens a child.
`/fork` branches from idle main or an idle fork. Down from an empty prompt
enters the agent list. Ctrl+X A visits requests and unseen replies. Each
agent keeps its draft, queue, transcript and scroll position across switches.
For a permission request, grant access only when the person explicitly
chooses an option that allows it.

Project files in `.chord/teams/` hide same-named teams beside user settings.
`/team run` uses saved roles. A selection in `run_team` applies to one run
and can change permission mode. Check constraints before starting the lead
and again when opening a member.

`-p` reads piped input before starting an agent and saves no record. It
runs no local commands. `acp` and `mcp` speak one JSON-RPC message per line
on stdio. Keep diagnostics on stderr. Each session has its own agent process.
`acp` takes the agent at startup. With `mcp` each `open_agent` names one.

## Cursor Cloud ACP adapter

The TypeScript adapter has its own npm release. See `scripts/AGENTS.md`.
Run from the root with Bun. Only the owner releases.

```sh
bun install
bun dev quality cursor-cloud-acp
bun test ./tests/scripts ./lint
bun dev release cursor-cloud-acp --help
```

## Layout

```text
README.md             the npm package's README
workspace.blood       packages and grants
package.lock          pinned dependencies
blood-lint.json       allows sleep in tests of threads and processes
cells/                graphemes, widths, escapes and screen cells
cellkit/              terminal drawing, input and layout
cellkit/hosted.blood  a program without a tty of its own
cellkit/display.blood block letters
cellkit/flood.blood   liquid running down over the old screen
cellkit/scroll.blood  visible rows and scrollbar
cellkit/gfm/          Markdown
core/                 settings, agents, records, teams and commands
core/acp/             agent protocol and requests
core/background/      background work
core/client/          turns and replies for ACP clients
core/forms/           questions and answers
core/roster/          agent names and reach
core/serving/         server protocol and tools
core/serving/stdio.blood MCP requests and answers on stdio
core/session/         session state and events
core/telling/         terminal notifications
core/transcript/      transcript entries
app/                  running sessions, teams and tasks
app/main.blood        shared command line and exit status
app/cli/              arguments and help
app/host/             processes, keeper, files and terminal
app/host/above.blood  checks for chord mcp among parent processes
app/host/gating.blood the window waits for a Linux start
app/host/linux.blood  Linux processes, signals and gate
app/host/numbers.blood system constants
app/limits/           Claude and Codex limits on macOS and Linux
app/print.blood       one prompt
app/serving.blood     ACP server
app/fronting.blood    MCP server on stdio
app/fronted.blood     MCP calls, sessions and replies
app/fronted_asks.blood permissions, forms and links for MCP clients
app/upgrading/        upgrades
app/ui/               window, prompt, keys and dialogs
app/ui/alone.blood    prompt, permission and plan without a window
app/ui/blood.blood    blood mode, the drop and the working line
app/ui/play/          recorded agents and shots.txt
app/ui/screens/       saved screens and steps
app/ui/mark.txt       chord mark
cases/                inputs and answers in cells, cellkit, core and app
site/                 website, routes, shell and pages
site/chord_page.blood the chord page
site/install_page.blood install commands and copying
site/live.blood       four live screens
site/flows.blood      index of recordings
site/recording_page.blood one recording, its bar and buttons
site/recordings/      ten sessions at three sizes each
site/tool/            build, preview and browser checks
site/web/             page and script for wterm and Wasm
tool/chord/           chord.main entry for source builds
tool/command/         dev.main entry for the project CLI
tool/dev/             commands to run chord from source and publish releases
tool/ending/          keeper exit fixture
tool/fake/            chord with scripted agents and fixture limits
tool/gating/          Linux gate probe
tool/hosting/         system calls, limits and upgrade archive probe
tool/links/           restricted PATH for test scripts
tool/linux/           Linux builds and test containers
tool/live/            isolated runs, guards and captures
tool/live/mcp_tests.ts chord mcp with a scripted client and agent
tool/live/system.ts   system calls and checks for the live scripts
tool/licences/        licence texts for ported code
tool/notices.json     versions, pins and licences checked for NOTICES
tool/recordings.ts    make the website recordings
tool/recordings/      scenes, team and frame checks
tool/release/         entry of the shipped binary
tool/walling/         Node control for the npm launcher and wall
docs/decisions.md     decisions and reasons
docs/design/          historical designs
packages/cursor-cloud-acp/ TypeScript ACP adapter
scripts/              Bun workspace tooling
tests/scripts/        tooling tests
lint/                 lint rules and tests
build/                local binaries and test output
```
