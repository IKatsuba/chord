# Contributing to chord

Thanks for wanting to help. Bug reports, ideas and pull requests are all
welcome.

## Reporting a bug or asking for a feature

Open an [issue](https://github.com/IKatsuba/chord/issues/new/choose). For a
bug, say which agent you ran (`chord agents` names them), chord's version
(`chord --version`), your OS and terminal, and what you pressed. A copy of the
screen as text helps most: a terminal's own copy, or
`tmux capture-pane -p` if you run chord in tmux.

A security problem goes to [SECURITY.md](SECURITY.md) instead, not to an
issue.

## Running chord from source

On an Apple silicon Mac, use [Blood](https://github.com/anomalyco/blood)
0.0.29. Build from the repository root.

```sh
git clone https://github.com/IKatsuba/chord.git
cd chord
blood pkg fetch
mkdir -p build
blood build chord.main -o build/chord
blood build fake.main -o build/chord-fake
```

For isolated runs, follow [Safety](AGENTS.md#safety) and the
[live checks](AGENTS.md#live-checks). The fake requires a scripted
`--agent-command` and uses fixtures for usage limits.

The TypeScript adapter in `packages/cursor-cloud-acp/` uses Bun 1.4.4 or
newer. Bun is needed only for that adapter and its tooling. From the root,
run `bun install`, `bun dev quality cursor-cloud-acp` and
`bun test ./tests/scripts ./lint` for adapter changes.

## Before you open a pull request

For prose, review the diff and check formatting. For Blood changes, run
`blood test FILE` on each changed source file. Review any changes to saved
answers and screens. When finished, run `blood check` and `blood lint`.
Run the full suite once before merging with `blood test` in the foreground.
List the checks and results in your pull request.

- Keep a pull request to one change. For behavior changes, add a test that
  would have failed without it. Never test with a real model or agent.
- Give every action a key and list it in the shortcuts panel.
- Try Blood's `std` and packages first. If one falls short, discuss the
  options before writing a workaround.
- Commit messages use conventional prefixes (`feat:`, `fix:`, `docs:`,
  `chore:`) and carry no trailers.
- Everything in the repository is in English and names no private path.

`AGENTS.md` is how the code is written, for people and coding agents alike,
and `docs/decisions.md` is why the stack is what it is. Read them before a
larger change, or open an issue first to talk it through.

## Screenshots

Check screen changes at 120x40 and 80x24. Review the saved screens under
`app/ui/screens/`. For captures, use the scripted agent behind the
`tool/live/` wall as described in [AGENTS.md](AGENTS.md#safety).

## Code of conduct

Everyone taking part is expected to follow the
[code of conduct](CODE_OF_CONDUCT.md).
