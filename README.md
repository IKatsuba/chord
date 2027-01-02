<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.png">
    <img src="docs/images/logo-light.png" alt="chord" width="462">
  </picture>
</h1>

<p align="center">
  <strong>One terminal for every coding agent.</strong><br>
  Claude Code, Codex, Gemini CLI, Cursor, OpenCode and 31 more, in one
  keyboard-driven window, side by side, working as a team.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@chorded/chord"><img alt="npm" src="https://img.shields.io/npm/v/@chorded/chord?color=47e7a5&label=npm"></a>
  <a href="https://github.com/IKatsuba/chord/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/IKatsuba/chord/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-blue"></a>
  <img alt="macOS and Linux" src="https://img.shields.io/badge/platform-macOS%20%7C%20Linux-lightgrey">
</p>

<p align="center">
  <a href="https://chord.katsuba.dev"><strong>chord.katsuba.dev</strong></a>
</p>

<p align="center">
  <img src="docs/images/team.png" alt="chord handing an issue to a team: a lead, tester and reviewer on Claude, a coder on Codex, each with its state under the prompt" width="900">
</p>

chord brings Claude Code, Codex, Gemini CLI and other coding agents into one
terminal interface: the same transcript, diffs, permission prompts, slash
commands, `@` mentions and plans. It connects to agents through the
[Agent Client Protocol](https://agentclientprotocol.com).

Run agents side by side or give a task to a team. For example, have Codex
write a fix and Claude review it, each with its own model and role. Agents
exchange messages, permission requests come to you, and a saved team can
take on your next task.

```sh
npm install -g @chorded/chord
chord            # choose an agent, here
chord codex      # or any other agent
```

`chord` opens a title page with the logo, version and directory above the
agent picker. Smaller windows shrink the art, then leave just a line,
then the picker.

<img src="docs/images/start.png" alt="The start page with the CHORD logo above the agent picker and Claude highlighted" width="900">

## Why chord

- **Any agent, one interface.** Agents from the
  [ACP Registry](https://agentclientprotocol.com) and their own CLIs. Switch
  agents without relearning keys.
- **Agents that work together.** Open a second agent beside the one you talk
  to, hand a job to a saved team, and watch each of them in a list under the
  prompt. Messages go between them; permissions still come to you.
- **Every action has a key.** Nothing on screen needs a mouse. `?` lists them
  all, and a keybindings file moves them.
- **Nothing to set up.** One binary, no account, no daemon. chord starts the
  agent, keeps the session, and gives it back with `chord --continue`.
- **Open source.** MIT, built in [Blood](https://github.com/anomalyco/blood)
  on its `tui` and `terminal` packages.

## A tour

### Replies and diffs you can read

Edits arrive as whole, numbered, highlighted diffs, with long lines wrapped
under their code. Copied replies join wrapped text; code outside quotes
copies without its box. Blank lines between blocks stay.
Claude Code Remote Control prompts from the phone or claude.ai/code appear
like typed prompts, with their images, and stay on resume.

<img src="docs/images/edit.png" alt="An Edit tool call drawn as a coloured diff" width="900">

### You stay in charge

Each permission the agent asks for is a choice under the transcript, answered
with a number or the arrows. Proposed diffs scroll above the choices.
Between turns, it leaves your typing alone:
ctrl+x a moves into the box to answer. `shift+tab` cycles permission modes.
In Auto, Claude decides permissions.
[The guide](docs/guide.md#settings) explains how to set the starting mode.

<img src="docs/images/permission.png" alt="The permission prompt: Allow, Always allow, Deny" width="900">

### Agents beside the main one

`/new [agent] [--name <name>]` opens an idle agent beside main and goes to
it; `--name` names it. The list under the prompt shows agents and teams,
their state and unseen news.
`/fork [name]` continues the current conversation in a separate agent where
the runtime supports it. `/clear` starts the picked agent afresh.
`ctrl+x a` takes you to what waits.

<img src="docs/images/agents.png" alt="The agents list, with docs waiting on a permission" width="900">

### Subagents, folded

When the agent fans out, its subagents run as one tree; ctrl+o shows their
whole task and work. Claude launches and messages appear as
`→ to Agent(<title>)` and `← from Agent(<title>)` rows. Claude, Codex and Cursor subagents
join monitors and spawned tasks in the `background` summary under the
agents list. From an empty prompt, ↓ past the agents reaches it; Enter opens
a frame above the prompt, at most half the screen. Enter shows the item's
work or a monitor's command and latest output; `x` stops where offered.

<img src="docs/images/subagents.png" alt="Two subagents running in parallel under one block" width="900">

### Teams

Describe how you work and the agent proposes a team: a lead and its members,
each on the runtime, model and mode you want. Save it once, then hand it any
job with `/team run bugfix <job>` using its saved composition. In conversation,
its instructions can ask the launching agent to read provider limits and select
supported settings for that run, leaving the saved team unchanged. On macOS
and Linux (arm64 and x64), chord reads limits on request from official
Codex or native Claude Code. Linux checks used stand-ins only. We have
yet to try signed-in `claude` or `codex` on Linux or test on x64 hardware. See
[the guide](docs/guide.md#resource-facts-and-team-selection) for team selection.

<img src="docs/images/proposal.png" alt="A proposed team as a table of agents, with a box asking where to save it" width="900">

### Pick up where you left off

`chord --resume` opens a title page listing earlier sessions by the agent's
title, or the first prompt if untitled. `/rename <title>` changes the
session title; `/resume` opens the list. Long sessions draw their tail without
waiting to measure older history. Quitting prints main's resume command.

<img src="docs/images/resume.png" alt="The chord --resume title page with the logo above a framed list of earlier Claude sessions" width="900">

## Install

```sh
npm install -g @chorded/chord   # or bun, pnpm, yarn
# Or, for stable releases:
brew install ikatsuba/tap/chord
```

The package is a small shim around a prebuilt binary for arm64 and x64.
It requires macOS 15 or later, or Linux with glibc 2.34 or later and a
readable `/proc`. Linux with musl, including Alpine, is unsupported.
The macOS release binaries are signed with a Developer ID and notarised
by Apple.
`chord upgrade` uses the package manager that installed chord.

chord starts agents through `npx`, `uvx` or their own CLI; sign in to
Claude Code, Codex or Gemini as you normally would.

Build from source on an Apple silicon Mac with Blood 0.0.29.

```sh
git clone https://github.com/IKatsuba/chord.git
cd chord
blood pkg fetch
mkdir -p build
blood build chord.main -o build/chord
./build/chord
```

From the repository root, `blood run dev.main -- chord` builds and runs
chord from source. Add `--fake` for a scripted agent (requires Deno).
Run `blood run dev.main -- release --help` for packaging and publishing.

[The website](https://chord.katsuba.dev) runs chord screens and recordings
in WebAssembly, drawn by wterm. Build and preview it with Deno, `unzip` and `wasm-ld`. On a Mac,
Homebrew's `lld@21` provides `wasm-ld`. On Ubuntu, install `lld` and `unzip`
and skip the first line below.

```sh
export PATH="$(brew --prefix lld@21)/bin:$PATH"
export DENO_NO_UPDATE_CHECK=1
deno run --no-remote --no-lock -A site/tool/build.ts build
deno run --no-remote --no-lock -A site/tool/build.ts serve
```

Open `http://127.0.0.1:8080/`. F1 lists keys. Outside live frames, Ctrl+Q
and Ctrl+C return home. On `/chord`, press P for the
prompt, A for a permission, L for a plan or S for the start page. Ctrl+Q
leaves the live screen. The build writes `build/site/` by default. Use
`--base=/chord/` on both commands to preview a subpath. A static host
must serve `.wasm` as `application/wasm` and return `index.html` for page
paths so direct links and browser Back work.

## Use

```sh
chord                  # choose an agent in this directory
chord gemini -C .
chord agents           # agents, startup commands and own CLI availability
chord agents --json    # versioned agent list for scripts
chord acp codex         # serve ACP on stdin and stdout for another client
chord mcp              # let an MCP client open agents and read their replies
chord --continue       # the latest session here, again
chord --resume <id>     # a recorded session, on its own agent
chord --resume         # pick an earlier session
chord -p "Explain this project"          # one reply on stdout, for scripts
git diff | chord -p "Review this" --output-format json
```

Inside the window, completion lists, history search, `?` and command pickers
float over the transcript above the prompt, keeping its height and scroll.
Ctrl+P opens a searchable command palette and keeps the draft; Enter runs
the highlighted row, and Esc, ctrl+c or ctrl+p closes it.
The prompt, status and agents stay on their rows. `/model` shows the model's
settings; ←/→ changes its effort, waiting for Enter. `/effort` picks an
effort, `/fast` toggles fast mode where offered, and `/config` lists all
session settings except model and mode:

| Key               | Does                                         |
| ----------------- | -------------------------------------------- |
| `ctrl+p`          | search and run commands or window actions   |
| `?`               | every key, on an empty prompt                |
| `/`               | slash commands, chord's and the agent's      |
| `@`               | mention a file                               |
| `@@`              | complete an agent's name                      |
| `!`               | run a shell command, its output for the agent |
| `alt+←` / `alt+→` | move by word in the prompt                    |
| `cmd+←` / `cmd+→` | line start/end, where the terminal passes it  |
| `tab`             | send the oldest queued into the running turn  |
| `shift+tab`       | cycle the permission mode                    |
| `ctrl+o`          | expand Read output and subagents             |
| `ctrl+x a`        | go to what waits on you                       |
| `ctrl+x b`        | pick code; `c` copies, `r` puts in the prompt |
| `esc`             | interrupt the turn                           |

Settings live in `~/.config/chord/settings.json` and the project's
`.chord/settings.json`: the default agent (highlighted in the startup picker
when listed), each agent's model, effort and mode, MCP servers, theme
and notifications. Each new unnamed interactive start asks again; the pick
applies to that run and is not saved. Main's agent can read settings and
ask to change allowed keys through `settings`; each change needs your yes.
Reads return only checked settings, with `env`, `headers`, `command`,
`args` and `url` values masked. Unknown server fields such as `token` are
left out; values under real setting names and agent, server and `env` key
names can reach the model.

**[The guide](docs/guide.md)** covers flags, settings, keys,
saved teams, chord's MCP tools for agents, and how sessions are
recorded.

## Supported agents

Claude Code, Codex, Gemini CLI, GitHub Copilot, Cursor, OpenCode, Cline, Qwen Code,
Kimi Code, Kiro, Goose, Junie, Factory Droid, Auggie, Kilo, bob, Devin, fx,
[Cursor Cloud Agents](docs/guide.md#cursor-cloud) and more: `chord agents`
prints the full list. Any other ACP agent runs with
`chord my-agent --agent-command "my-agent --acp"`.

## Contributing

Issues and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) covers
bug reports and pull requests. Found a security issue?
See [SECURITY.md](SECURITY.md).

The screenshots show the Dart app. To record the Blood app for the website,
use tmux and the scripted agent. Check the build checksum as described
in [AGENTS.md](AGENTS.md#live-checks).

```sh
DENO_NO_UPDATE_CHECK=1 deno run --no-remote --no-lock -A tool/recordings.ts
```

Recordings at 120x36, 80x20 and 48x32 go in `site/recordings/`.

## Licence

chord's code is [MIT](LICENSE). The Chorded name and
chevron mark are trademarks of Igor Katsuba, outside the licence; a fork
should draw its own ([TRADEMARKS.md](TRADEMARKS.md)).

chord is the open sibling of [Chorded](https://chorded.app), a native macOS
workspace for agent sessions driven by key chords.

## Credits

The CHORD wordmark rows come from [OpenTUI](https://github.com/anomalyco/opentui)'s `block` and `tiny` fonts, under the MIT licence.

Release archives and platform npm packages include `NOTICES` with the
licences for Blood, its packages and code ported from other projects.
