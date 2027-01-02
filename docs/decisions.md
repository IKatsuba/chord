# Decisions

A log. An entry is added when something is decided and is not rewritten
later; a decision that changes gets a new entry that names the old one.

## State is `setState`

README's open question "`setState` or signals". `setState`, `InheritedWidget`
and `Listenable` come first, because they are the Flutter way and the one
people know. Signals may come later as an option beside them; nothing in the
element tree rules them out.

## Actions are bound at run time, for now

README's open question "How actions are generated". Until the code generator
exists, keys are bound with the `Actions` widget and `Binding('ctrl+o',
'Toggle details', fn)`. Two bindings of one scope that claim one key, and a
chord that starts with another binding's key, throw when the scope is
mounted, which is the run-time form of "the build fails". The `@Action`
annotation and the generated rebinding file are a task of their own; when
they land they sit on top of `Actions`, not beside it.

## With ctrl, the case of a letter means nothing

A terminal without the kitty keyboard protocol sends one byte for ctrl+o and
ctrl+O, so `ctrl+O` in a binding is read as `ctrl+o`. Without ctrl, an
upper-case letter is shift plus the lower one: `G` is `shift+g`.

## The whole tree is laid out and painted every frame

A terminal has a few thousand cells, and what reaches it is only the cells
that changed, so the cost that matters, bytes written, is already bounded by
the diff. Marking render objects dirty one by one is left until a profile
shows that layout is what a frame spends its time on. Long lists do not wait
for that: they are virtualised.

## Render children are synced from the element tree

Flutter inserts and moves render objects one by one as elements change.
Here, when an element was mounted or unmounted since the last frame, every
render object's child list is read again from the element tree before
layout. It is one walk of a small tree and has no slot bookkeeping to get
wrong.

## Raw mode through `stty`

Dart's `stdin.lineMode = false` leaves signals, flow control and CR
translation on, so ctrl+c, ctrl+s and ctrl+q never arrive as keys and Enter
arrives as a line feed. `stty raw -echo` on `/dev/tty` turns all of that
off, and the saved `stty -g` puts it back. Where `stty` fails, Dart's own
modes are the fallback.

## Windows is out of the first version

README's open question. Raw mode, SIGWINCH and the process groups the port
needs are POSIX. The `Terminal` interface is the seam a Windows terminal
would go behind.

## The tester depends on `test_api` and `matcher`, not `test`

`lib/testing.dart` gives `testWidgets` and `shows`, so it needs `test` and a
matcher base class. `test_api` and `matcher` are what `flutter_test` builds
on too, and are much lighter than `test` as a dependency of every app.

## The port is a package of its own, under `example/chord/`

The port needs packages the framework must not carry (an ACP client, YAML,
process handling), and it must use the framework only through what
`package:chorded_tui` exports, as any app would. A package with a path
dependency gives both.

## The port's fake agent is the original's, run with bun

CTUI-13 asked the owner to choose between running the original's fake agent
(`../chord/tests/fixtures/fake_agent/main.ts`) with bun and porting it to
Dart. The owner left it to main's recommendation: run the original's. Every
scenario exists at once, and the port is checked against the very agent the
original is checked against, which is the point of a port. The cost is that
the port's tests and `--fake` need bun and `../chord`; a test that finds
neither is skipped with a message saying so, never failed silently. A
scenario the port needs and the original lacks is not added under
`../chord`: it is raised with the owner.

## Each team run works in its own git worktree

Several team runs go at once, and runs that switched branches in one working
tree would trample each other. A run for task `<key>` works in
`../chorded-tui-worktrees/<key>`, a worktree of this repository on branch
`<key>` made from `main` (`git worktree add ../chorded-tui-worktrees/<key>
-b <key> main`). main merges the branch into `main` when the lead reports it
ready and removes the worktree.

## CTUI-1: no scrollbar in the first list

The task asked for a scrollbar drawn in one column; the original draws none
(every scrollbox in `../chord/src` hides its own, and the transcript and the
logs say what is hidden with a rule row). Options: a `Scrollbar` widget the
port does not use, or none. The owner, through main, chose none.
`ScrollController` exposes `contentRows`, `viewRows` and `offset`, so one
can be added later without changing it.

## CTUI-1: the port does not port `mount.ts`

The original mounts only a tail of the transcript's entries and loads older
ones in chunks as the view nears the top (`src/ui/transcript/mount.ts`),
because OpenTUI lays out and keeps every mounted renderable. A virtualised
list builds only what is in sight, so the port passes every entry to
`ListView.builder` and needs no mount window and no insert-above contract.
Options were not porting it, or porting it with an `insertedAbove(n)` on the
controller. The owner, through main, chose not to. A deliberate difference:
home reaches the first entry in one press, where the original stops at the
top of the mounted window and then loads more.

## CTUI-1: a list builds its items during layout

How heights are known is decided by laying items out, so which items are in
sight is known only in layout. Options: lay the whole list out every frame
(the reason virtualisation exists); the original's shape, a mounted window
laid out whole with culled paint; choosing the range in build from cached
heights (a wrong guess shows a gap for a frame); Flutter's slivers whole;
and Flutter's child manager alone. Chosen: the last. `ListViewportElement`
is the render object's child manager and mounts items from inside
`performLayout` under `BuildOwner.buildDuringLayout`, which syncs the new
item's subtree and leaves `structureChanged` alone. "Render children are
synced from the element tree" still holds for everything else. Only the
items in sight stay mounted; no keep-alive.

## CTUI-1: every item's height is measured exactly

chord's rule says "12 lines below" and the log box "155 lines above", and
the follow rule decides fits and the bottom from the content's height, so an
estimate can resume following and lose the reader's place. Options:
estimates refined by a background measurer (Flutter's way); exact below the
view and estimated above it; every height measured exactly, in the frame,
when it is unknown. Chosen: the last, as the simplest and the original's own
result. Heights are cached by index at one width and dropped by a width
change or by `itemVersion(i)`, a value the app gives that changes with
anything that changes the item's height, global inputs included; without it
every rebuild drops every height. Consequence: a width change or the first
frame of a resumed session measures every item once. The ship task
benchmarks 10 000 entries under `dart compile exe`; if that frame is too
slow, the fallback (exact below, estimated above) is a new entry here.
Items built only to be measured run `initState` and `dispose`, and items in
a list take no focus.

## CTUI-1: the follow rule is the original's reducer, in the framework

`reduceScroll` (`src/ui/transcript/scroll.ts`) is ported case by case into
`lib/src/foundation/scroll_state.dart`, plain Dart, with the original's
tests, because following the bottom is what any log or chat view needs and
README promises it as `Follow.bottom`. The drag hold is left out (no mouse).
`Follow.none` is the same state with following never set, for pickers.
News is set only by `markNews()`, never inferred from growth, because a
relayout also changes the content's height and the original does not call
that news. The controller's counts are plain geometry; the rule's wording
and its count, which includes the row the rule covers, are the port's.

## CTUI-1: a frame lays out at most twice

Layout sets the scroll state; what draws from it (the transcript's rule, a
log box's rules) was built before. Options: draw it a frame late, as the
original does; give the list a footer built inside its layout; or build and
lay out once more when layout's notifications dirtied anything. Chosen: the
last, once, in `AppHost.drawFrame`, so one `pump()` shows a settled screen;
what a second layout changes is drawn next frame, never in a loop.
Listeners are never called during layout, mutations made while a controller
notifies are applied after the round, and `ChangeNotifier` gains a disposed
flag.

## CTUI-1: scroll keys are the app's, through `Actions`

`ListView` binds no keys and takes no focus. `scrollBindings(controller,
keys: ScrollKeys(...))` returns plain `Binding`s with descriptions; the
defaults are pageup, pagedown, home and end, and no line keys, because
plain up/down belong to a prompt's history and a picker's highlight. The
port passes chord's keys (`shift+up`/`shift+down` for lines, a shifted twin
for each). A widget layer over it (`ScrollActions`) was dropped as a second
keymap API with no need. `TextInput` takes home and end itself; whether it
can leave them to an outer scope is the text area task's question.

## CTUI-1: no package for scrolling

Scrolling, virtualisation and the follow rule are about the terminal's
layout, so the rule "a maintained package before our own code" does not
apply. No package was tried.

## Until the picker, `chord` opens an interim window

CTUI-11 builds the port's CLI before its ACP client and its start page.
`chord <agent>` refuses an unknown name and a start command missing from
PATH as the original does, word for word; `chord` with no name starts
`claude`, the original's default, until the start page (M1) asks. Past
the refusals it opens one line, `chord v<version> · <agent title> ·
<directory>`, with a key hint; ctrl+c and ctrl+d quit at once, bound
through `Actions`. It shows the port starts on the framework, and the
tasks that start the agent and draw the start page replace it.

## The port has a version of its own

`chord --version` prints `chord <version>` as the original's Cliffy does,
with the port's version from `example/chord/pubspec.yaml`, starting at
0.0.1, not the original's: the port does not do yet what that release
does.

## The port's help is the original's wording in `args`' layout

The original's help is Cliffy's. The port parses with `package:args`,
whose usage text is laid out differently, and copying Cliffy's layout by
hand would be a printer of our own beside the package. So the help keeps
the original's words (the description, the commands, the options and the
examples for what exists) in a plain layout built from `args`' usage.

## The port finds commands on PATH with `process_run`

The original refuses an agent whose command PATH lacks, through
`@david/which`. pub.dev's `which` does not fit: its last release, 0.1.3, is
from 2015, before null safety, and Dart 3 will not resolve it.
`process_run`'s `which` does fit: it is maintained, pure Dart, so it builds
under `dart compile exe`, and checks the file is executable as the
original's does. By default it also lays its own user env files (and the
running Dart's directory) over PATH, which would find commands the person's
shell does not; the port calls it with `Platform.environment` and
`includeParentEnvironment: false`, so the real PATH alone is read, and a
test holds that. `process_run` needs Dart 3.12, so the port's SDK
constraint rose to `^3.12.0`; the framework's stays where it was.

## The port refuses a call as the original's Cliffy does, but for `--nope`

A call chord cannot take (an unknown agent, an unknown option, too many
arguments, an argument to `chord agents`) prints the help on stdout, then
`  error: <message>` between blank lines on stderr, and exits 2, as the
original's Cliffy does. `args` words its failures differently, so the port
words the ones in scope as Cliffy does, without Cliffy's "Did you mean"
suggestion. As in the original, `chord -V` prints the bare version and
`chord --version` prints `chord <version>` ("The port has a version of its
own"). One difference is deliberate: the original's Cliffy hands an unknown
option on the main command, `chord --nope`, to `[agent]` and says
`Unknown agent "--nope"`; the port says it is an unknown option, as that is
an accident of Cliffy's, not something chord means.

## CTUI-13: `chord --agent-command x agents` runs `chord agents`

The original's Cliffy reads `chord --agent-command x agents` as a window on
an agent named `agents`, started with `x`; the port's `args` runs the
`agents` command, as it does for `chord agents` alone. The owner, through
main, chose to leave it: like `--nope` above, it is an accident of Cliffy's,
not something chord means, and copying it would take a special case in the
parse.

## The theme's roles are styles, and the terminal is asked once at start

CTUI-3. `ThemeData`'s roles are `Style`s, not colours, so `dim` stays the
attribute and the plain theme (NO_COLOR) can still mark focus and the
selection with `bold` and `inverse`; plain and dim text are never painted,
as in the original. `runApp` asks the terminal for its background with OSC
11 at start and waits at most 100 ms, then reads `COLORFGBG`, then takes
dark, which is the original's order and wait. The input parser reads OSC
replies as events of their own, so an answer that comes late is dropped
instead of arriving as typed keys; the original needed a filter in front
of its input for that. A reply's code has at most nine digits and a reply
at most 1024 characters; past either, its bytes are given back as keys.
NO_COLOR outranks every theme, an app's own included, and the framework's
demo shows it. Text that hides itself whole when it does not fit
(a `TextOverflow` mode, or `LayoutBuilder`) was left out of CTUI-3: the
demo's label ends in an ellipsis instead.

## CTUI-1: a resize frame of about 110 ms at 10 000 entries is accepted

The design made exact heights depend on a benchmark: if the frame that
measures every item after a width change is too slow, the fallback (exact
below the view, estimated above it) is a new decision.
`benchmark/list_view.dart`, 10 000 markdown-like entries (63 002 rows), no
terminal, under `dart compile exe`: first frame 112 ms, a resize to 80x24
116 ms and back 110 ms, a steady frame 0.11 ms, 16 appends per frame
(about 1 000 a second at 60 frames) 0.44 ms median and 1.1 ms at most
while following, 0.48 ms median and 1.5 ms at most while scrolled back.
Under `dart run` the resizes took 67 and 64 ms. Options: accept the one
hitch per resize and per resumed session, or build the fallback now. The
owner, through main, chose to accept. The fallback comes only when a real
session shows the resize hitch; the benchmark stays in the tree to be run
again.

## CTUI-35: the switch frame, measured

The design keeps one transcript keyed by the shown session over that
session's retained `ScrollController`, so every switch builds a new
viewport whose item heights start cold; if that frame is too slow, the
fallback is per-session extents kept outside the viewport (open question 2
of the framework draft). `benchmark/list_view.dart` gains a switch run:
two sessions of 10 000 markdown-like entries (62 999 rows each at
120x40), one following and one scrolled back to entry 5 000, the list
keyed per session as the window keys its transcript, 40 round trips, no
terminal. Under `dart compile exe`: a switch to the following session
425 ms median, 445 ms at most; to the scrolled-back one 432 ms median,
450 ms at most; a round trip 856 ms median, 894 ms at most; a switch back
after a resize to 80x24 469 ms. The scrolled-back session landed on entry
5 000 at its row in 40 of 40 round trips, and on entry 5 000 after the
resize. Under `dart run`: 379 and 382 ms median, 550 and 634 ms at most,
a round trip 765 ms median. The run was at the lowest priority on a busy
machine, and the same binary's first frame took 433 ms and its resizes
449 and 427 ms where CTUI-1 recorded 112, 116 and 110, so the absolute
figures are about four times what CTUI-1's conditions give. The finding
holds either way: a switch costs what the first frame of a resumed
session or a resize costs, one measurement of every entry, so on CTUI-1's
terms about 110 ms. It does not fit a 16 ms frame at 60 fps; each switch
to a long session is a visible hitch. Not built: per-session extents kept
outside the viewport, the fallback, which would make a switch a steady
frame. Accepting the hitch, as CTUI-1 accepted it for resize and resume,
or building the fallback is the owner's call; the benchmark stays in the
tree to be run again.

## CTUI-12: the port serves no fs and no terminal requests

The task asked for "fs and terminal requests"; the original's
`clientCapabilities()` declares neither, on purpose, so agents use their
own tools, and draws command output from the tool call's `_meta`. Options:
follow the original (declare neither, answer -32601); handlers left
undeclared; handlers declared, differing from the original. The owner,
through main, chose to follow the original and said the task's wording was
wrong. Serving them later is a feature of its own (file access inside the
session's directory, a terminal manager), not a change to the wire.

## CTUI-12: chord's requests through `json_rpc_2`, the agent's through a dispatcher of ours

`json_rpc_2` 4.1.0 builds under `dart compile exe`, answers -32601 and
-32700, and fails every pending request when the stream ends; it frames
nothing and never gives a handler its request's id, so the agent's
`$/cancel_request`, how it withdraws a permission request, cannot reach the
handler through `Peer`. `jsonrpc2` 3.0.1 is Dart 2 only. Options: `Peer` as
it is, with no withdrawal; `json_rpc_2`'s `Client` for chord's requests and
about a hundred lines of our own for the agent's; all our own. The owner,
through main, chose the second. The framing (newline-delimited, the SDK's
32 MiB cap, -32700 and -32600 untapped) is ours below both.

## CTUI-12: no Dart ACP package; the types are views over the decoded maps

Tried: `dart_acp_sdk` 0.1.1 (drops unknown update kinds, enum values and
fields; lacks 2.6's notices, compaction, subagents), `acp_dart` 0.5.0
(tracks TS SDK 1.5.0; loses a tool call with an unknown kind and prints the
error to the console), `acpd` 1.0.0 (stable v1 only), `acp` 0.1.0-rc.3
(ACP v0.12, unlisted), `dart_acp` 0.1.1 (an early spec). None follows the
schema the original pins (SDK 2.6.0), and the typed ones drop what the
original keeps. Generating: `dart_acp_sdk`'s generator stops on 2.6's
`x-deserialize-default-on-null`; quicktype was not run (its install was not
allowed in the trial); `json_serializable` reads no schema. Options:
generated classes, hand-written classes, maps with hand-written extension
types as views. Chosen: the last, about thirty views for M0/M1, with a
library-private representation, kinds dispatched on their string, enum
values as strings, so unknown kinds, values and fields are kept as the
original keeps them. A generator of our own may be weighed when M2 and M3
grow the set.

## CTUI-12: an agent's process group through a re-exec launcher

Dart's `Process.start` cannot `setsid`; `setpgid` from the parent is
refused after exec; `detachedWithStdio` loses the exit code; `setsid(1)` is
missing on macOS; `butcher_process` 0.1.0 takes no environment, sends only
SIGKILL and needs perl on macOS. Options: chord re-executing itself as a
launcher that calls `setsid` and `execv` through `dart:ffi`; a
setsid-then-perl shim of our own; `butcher_process` after upstream changes.
The owner, through main, chose the launcher. It also resets SIGPIPE, which
Dart's children inherit ignored, and tells chord the group exists with a
nonce frame on stderr the agent cannot forge. Cost: about 12 ms per agent
compiled, about 170 ms under `dart run` and `dart test`. `posix_spawn`
through ffi was set aside for needing our own pipes and reaping.

## CTUI-12: M0 and M1 declare no client capabilities

The original declares elicitation, `plan`, `session.compaction`,
`session.notices`, `subagents` and `_meta.terminal_output_delta`, and each
changes what agents send. M1 draws none of them. Options: declare nothing
until each is drawn; declare as the original and hide what is not drawn;
bring the drawing forward into M1. The owner, through main, chose the first,
a staged difference from the original: until each lands, agents send their
fallbacks (reply text, tool calls; Codex sends no subagent work and its plan
as reply text). M1's plan checklist is the base `plan` update, which needs
no capability. Each capability is declared by the task that draws it,
listed in `docs/design/CTUI-12.md`. `elicitation/create` is answered
`cancel` and cursor's and grok's plan requests `cancelled` meanwhile, never
-32601, which cursor reads as accepted.

## CTUI-12: the agent's command line is split by a port of shell-quote's parse

The original splits a settings file's command with shell-quote 1.12.0,
keeping `$NAME` literal and refusing operators, globs and comments. Tried
on 16 lines: `io` 1.1.0's `shellSplit` and `shlex` 2.0.2 refuse none of
those, differ on `${X}y`, and throw on an unclosed quote that shell-quote
accepts. Options: a port of the parse; `io` with a check of our own in
front; `io` alone. The owner, through main, chose the port, with
shell-quote's results on the 16 lines as its tests.

## CTUI-12: cancellation through `cancellation_token`

The client needs a token many listeners share, an "any" of several, and a
cancel that runs its callbacks synchronously, so `close()` can enqueue every
`cancelled` answer ahead of stdin's end. `cancellation_token` 2.0.1 does all
three (`MergedCancellationToken`, synchronous `onCancel`).
`package:async`'s `CancelableOperation` cancels one operation and has no
merge. Taken; no token of our own.

## CTUI-12: the client follows the original where the schema or caution would differ

Decided without the owner, since the port follows the original: the
protocol version an agent answers is kept and not acted on (the schema says
a client should disconnect); no timeout on `initialize` or any request, only
the stop is bounded; the connection ends at stdout's end, not at the exit;
chord's writes to an agent are not bounded (a non-reading agent is a hung
agent the person closes; a bound that treats it as gone was proposed and
not taken); chord closes its agents on SIGTERM, SIGINT and SIGHUP and kills
their groups before it exits. A permission withdrawn by `$/cancel_request`
is tested in unit tests only, as no scenario of the original's fake agent
plays it; the owner, through main, chose that over asking for a scenario.

## CTUI-12: relative PATH entries are the agent's directory's, laid over `process_run`

`process_run` 1.4.4's `whichSync` joins each `PATH` entry with chord's own
current directory and takes no other, so a relative or empty entry (`bin`,
`.`, `::`) found a program beside chord rather than beside the agent, or
refused one the agent's directory holds. The original starts agents through
node's `spawn` with a `cwd`, and libuv looks the program up with `execvp`
after the child's `chdir`, so relative entries are the agent's. Options:
make every relative or empty entry absolute against the agent's directory
before calling `whichSync`; a lookup of our own; accept the difference. The
owner, through main, chose the first: `resolveProgram` rewrites the agent's
`PATH` for the lookup alone, an empty entry meaning the directory itself.

## CTUI-12: a malformed answer to a waiting request fails it, laid over `json_rpc_2`

The SDK's `Connection.handleResponse` fails a request of chord's when the
agent answers its id with a malformed response (no `result` and no
`error`, both, no `jsonrpc`, an error without an integer code or a string
message): -32600 "Invalid request", the response as data. `json_rpc_2`
4.1.0's `Client` drops such a response, so the request would wait until
the person cancelled or closed. Options: accept the difference; turn such
a response, in our router, into a well-formed -32600 error for the id the
`Client` waits on. The owner, through main, chose the second, so a person
sees the failure as in the original. A malformed response to an id nobody
waits on is dropped, as both do. An error code written as an integral
double (`1.0`), which the SDK reads as the integer it is and `json_rpc_2`
would drop, is read as that integer first, as the lead settled within
that choice; a code that is not integral is malformed.

## CTUI-13: the dev runner reads and quotes its own arguments

`example/chord/tool/dev.dart chord [--fake] [args…]` follows the original's
`bun dev chord`, a Cliffy command with `stopEarly` and `[args...]`: its one
option comes first, chord's own options pass through untouched, an empty
word is dropped before the first `--`, and what follows `--` goes to chord
as it is. `args` 2.7 was tried: with `allowTrailingOptions: false` and a
`fake` flag on a `chord` command, `chord --fake -p hi` and `chord --fake
--unknown x` throw on the option it does not know, where Cliffy hands them
to chord, and it keeps the empty words Cliffy drops. Fitting it would take
splitting the argv ahead of it, a workaround, so the owner, through main,
chose a parse of our own of about twenty lines, held by tests on the six
cases checked against Cliffy itself. The fake's command line, which the
port splits back with its port of shell-quote, is quoted by a few lines of
our own too: a word of `[A-Za-z0-9_@%+=:,./-]` alone as it is, any other
in single quotes with `'` written `'\''`. `shlex` 2.0.2 (last published
2021) was set aside as unmaintained. `process_run`'s `shellArguments`,
already a dependency, was tried and quotes only for whitespace, quotes and
backslashes, so a path holding `;`, `|`, `&`, `(`, `*` or another
operator came out bare and chord's split refused it; the owner, through
main, chose our own quote over a workaround around it. Tests round-trip
every operator through chord's split.

## CTUI-15: the session keeps the original's three layers

Considered: one session object for M1 holding turns and the queue, or the
original's `Session` (one agent, one ACP session), `Conversation` (turns,
queue, delivery) and the window's `reduceApp`. Chosen: the three, with the
early buffer and routing as a pure `SessionInbox` in `inbox.dart` and
`ui/app/state.dart` in CTUI-15. Merging would be undone in M2, when clear
and resume swap a `Session` under one `Conversation`. Consequence:
`Session` keeps ten of the original's forty members, `withdraw()` not among
them; routing is an exact session-id comparison until subagents bring
`routed`; `Conversation` emits events and holds no state. Events wrap
transcript actions (`Transcribed`), since a sealed class's direct subtypes
must share its library and the reducer must not import `Conversation`.

## CTUI-15: transcript state is sealed classes, and identity is the change signal

Considered: sealed classes, extension-type views as CTUI-12 chose for the
wire, records. Chosen: sealed classes with final fields, ACP data inside
them kept as CTUI-12's views; no `==` overrides, no `copyWith`, no code
generation. Reducers return the identical object for what they did not
change, so CTUI-1's per-item version check is a pointer compare and "news"
is a new entries list, as the original's `withNews`. Tests compare by value
through an exhaustive `described()`. Lists are core `List`s copied on write
behind `entries.dart`'s three writers. Packages tried under
`dart compile exe`: `fast_immutable_collections` 12.0.0, `built_collection`
6.0.0, `collection` 1.19.1; all build, none is cheaper on the hot write
(replacing the last entry: 11 µs copied, 20 µs with FIC, at 10 000
entries), so none is taken. The benchmark carries an AOT budget; missing it
changes the writers' backing, as a new decision.

## CTUI-15: a reply's text is a `TextRun` over a shared `StringBuffer`

A literal port of `appendText` copies the whole reply per chunk, since Dart
strings are not ropes: the fake's `flood` folds in 3 632 ms against 6 ms
with the parts kept. Chosen: an immutable snapshot over a core
`StringBuffer` its successors share, appending in place from the latest
snapshot and forking from an older one, its joined text cached. No package:
the core library is the rope. What the transcript holds and shows is the
original's; the owner, through main, agreed.

## CTUI-15: enrichers run as a relay on CTUI-12's connection

The original runs the enricher chain on the transport, before the tap,
routing and the permission handler. Options: (a) run it in the session
layer twice, on updates and in the permission bridge, CTUI-12 untouched;
(b) an optional `relay` on `openAgent`/`connectAgent` at the original's
place; (c) no chain in M1. The owner chose (b). It is additive: no relay is
CTUI-12's behaviour and every one of its tests stands; a throwing relay
fails open, the raw message passed on. `docs/design/CTUI-12.md` is amended
in place with a pointer to CTUI-15. Consequence: the tap, the inbox and
`onPermission` see enriched messages, so a permission request's title is
filled before the bridge sees it; the record will keep enriched traffic, as
the original's; CTUI-13's `AgentOpener` gives way to `SessionOpener`, which
takes env and the relay.

## CTUI-15: M1 takes four enrichers

Of the original's fourteen: `toolCallFacts` and `rawOutputContent` (a
permission's title, output sent only as `rawOutput`), and, by the owner's
choice (option a over deferring them as recorded differences),
`codexMcpCall` and `codexGuardianReview`, with `ToolCall.mcp` and
`guardian`, since both change tool calls CTUI-16 draws. The other ten join
with subagents, mode setting, costs and elicitation.

## CTUI-15: command output under `_meta` is folded without declaring the capability

CTUI-12 said command output arrives as text once while
`_meta.terminal_output_delta` is undeclared. Runtime's captures show that
holds for Claude, droid and autohand only: Codex and pi send output only
under `_meta` (`terminal_output_delta`, `terminal_output`, `terminal_exit`)
to every client, and the original's reducer folds those keys whatever was
declared. Options: (a) accept no output for those agents until M3; (b) port
the fold now without declaring; (c) declare the capability in M1. The owner
chose (b), as its own last unit, with a package trial for the VT parser
(`terminal_text.ts`) before any of our own; a package that does not fit
goes back to the owner. Declaring stays the M3 task's.

## CTUI-15: the status line shows what the agent reports, read-only

CTUI-19 asks for model, effort, mode and context; the brief had left them
out. The owner chose read-only facts: `AgentState` seeded from
`session/new`'s answer and folded on `config_option_update` and
`current_mode_update`, the transcript's `mode` and `usage` (`used`, `size`)
as the original's reducer keeps them. No setters, no `windowFromModel`
estimate, no cost.

## CTUI-15: after the agent exits, send stays enabled, as the original

The interface draft proposed disabling send once the agent is gone. The
original's `canSend` reads only that the session was ready, and its
conversation draws the next prompt and fails it with `The agent exited…`.
Chosen: the original's; the owner, through main, agreed. The window learns
of the exit through a `Gone` event carrying CTUI-12's bounded stderr tail;
an idle exit adds no transcript notice, as in the original.

## CTUI-15: a permission's review reason and deadline are carried

`_meta["chord/permission"]`'s `review` and `deadlineAt` reach the state
through a port of `permission_review.ts`, as the original's `waitFor`
spreads them, because CTUI-18 must show the reason at 80x24. Generic
permission metadata, apart from Codex's Guardian tool. The deadline is the
agent's; chord never computes one.

## CTUI-15: a permission's deadline is carried as the agent's number

The design typed `PermissionWait.deadlineAt` as `int?`, which would have
truncated a fractional deadline and clamped one past 2^63. The original's
`permission_review.ts` keeps any finite, non-negative number the agent sent,
unchanged. Options: truncate to `int`; read a non-integral or out-of-range
number as no deadline; carry a `num?` unchanged. Main chose the last:
`deadlineAt` is `num?`, kept as the agent sent it, fractions included, with
the original's finite, non-negative check. The design is amended in place.

## CTUI-15: a malformed field of a permission request is left out

CTUI-12 checks a permission request's session id, tool call id and options;
the tool call's title, kind, locations and content arrive unchecked. The
original's `waitFor` spreads whatever arrived and never drops or answers a
request for its fields, but a Dart wait holds typed fields and the screens
read them. Options: drop the whole request, answer it `cancelled` at once,
or leave out the malformed field. Chosen, with main's agreement: `waitFor`
leaves out a title or kind that is no string and locations or content whose
fields do not read, and keeps the request, so the person can still answer
it and the agent is not left waiting.

## CTUI-15: terminal output is parsed by our own port of terminal_text.ts

Command output Codex and pi send only under `_meta` is folded as the
original's `terminal_text.ts` folds it: a streaming VT500 parser whose state
between deltas is a small value (the escape it ends inside), over a screen
with no width or height, cut to the last 30 000 characters from a line's
start. Tried first under `dart compile exe`, against its 23 fixtures read
whole and split at every position:
- `xterm` 4.0.0 (last released 2024-02, declares Flutter; `core.dart` builds
  AOT): a full emulator with a fixed geometry and a mutable whole-screen
  state; 10 of 23 fixtures as the original, as it takes C1 bytes for text,
  `\v` and `\f` for line feeds, and reads nF escapes, intermediates and CAN
  otherwise.
- `xterm2_core` 1.0.0 (pure Dart, one release, 2026-10): the same model; 11
  of 23, a line feed keeps the column, lines scroll and wrap by its
  geometry, and an nF escape filled a line with `E`.
- `termparser` 0.5.0: a parser of a terminal's input (keys, mouse,
  reports); `CSI 2 A` came out a key, `CSI K` was swallowed, an OSC ate what
  followed.
- `ansi_escape_codes` 4.0.1: reads a whole string for its styles; no
  stream, no cursor or erase, no state between deltas.
- `ghostty_vte` 0.1.3 (FFI to libghostty-vt): `dart compile exe` refuses its
  build hooks, and it needs Zig or a prebuilt library.
Both emulators read every fixture the same whole and split; the misfit is
the model. Main chose our own port, in `example/chord/lib/session/
terminal_text.dart`, graphemes by the `characters` package and cell widths
by the framework's `graphemeWidth`. Where Dart's grapheme breaks differ from
the original's `Intl.Segmenter`, a lone high surrogate (a delta ending
between a pair's halves) is kept with the cluster before it, as ICU does,
so a split there folds as the whole.

## CTUI-15: numbers the agent sends are carried as num?, unchanged

The design typed some of the agent's numbers as `int`, which in Dart turns
a float the agent sent into a type error or a truncation where the original
keeps the number as it came. Main set the rule: any number the agent sends
is carried as `num`, unchanged, without asking each time. Applied to
`PermissionWait.deadlineAt` (already, by its own entry above) and
`Terminal.exitCode`, and to the views the slice reads: `UsageUpdate.used`
and `size` (so `Usage`), and `ToolCallLocation.line`. A number that is no
finite number, where the original's schema refuses it, still makes its own
field malformed. The JSON-RPC error code stays an `int`, as `json_rpc_2`
reads it, and chord's own clock readings are `int`. The design is amended in
place.

## CTUI-4: code blocks in Markdown wrap, unlike chord's

chord's code boxes cut a long line at the box's edge, and with no
horizontal scroll the rest of it cannot be reached. Markdown's code blocks
go through Code, which wraps long lines and marks each continuation with
`↪`; `Code` takes `softWrap`, on by default, as `Text` does. A deliberate
difference from the original, decided by main for the owner: the keyboard
comes first, and clipped code cannot be read. Copying is not affected, since
a copy takes the source, not what is drawn.

## CTUI-4: a new link reference definition re-parses the whole reply

Markdown keeps the top-level blocks before the last one frozen while a
reply grows. A link reference definition can change how earlier blocks
read, so when appended text adds one (a line that starts `[label]:` as
CommonMark allows), the frozen blocks are dropped and the reply is parsed
whole. Definitions are rare in replies, and this stays exactly equal to a
full parse without tracking which block uses which label.

## CTUI-6: one shared number gutter, as chord's

A diff row carries one number: the old line's on a removed row, the new
line's on every other row, as chord's `DiffRows` and `docs/images/edit.png`
draw it. That is what the task's "old and new line numbers" means here; two
columns would take cells from the code and differ from the original.

## CTUI-5: code is highlighted by `highlighting`, pinned

chord colours code with emphasize 7, that is lowlight over highlight.js
11.9 and its `common` set of 35 languages. Tried under `dart compile exe`:
- `highlighting` 0.9.0+11.8.0 (a Dart port of highlight.js 11.8, pure Dart,
  last released 2023-05, not maintained since): builds AOT, has every
  language of the common set among 192, and its classes, character by
  character, matched chord's own lowlight on twelve languages (TypeScript,
  Python, bash, JSON, Rust, Go, YAML, CSS, C++, diff, XML, SQL). It is
  slower than linear on long input: under `dart run`, 50 lines 2 ms, 500
  lines 15 ms, 5 000 lines 385 ms; AOT, 7 500 lines 800 ms. Its `parse`
  takes a grammar's id and throws on an alias, so names are resolved
  through each grammar's own `aliases` list, as emphasize's `registered`
  does.
- `highlight` 0.7.0 (highlight.js 10, 2021): builds AOT and is fast
  (62 ms for 7 500 lines), but lacks php-template, python-repl and wasm,
  and its classes matched lowlight's on 58 to 100 per cent of characters.
- `val_highlight` 0.1.1 (2026-10, maintained): builds AOT and is the
  fastest (6 ms for 7 500 lines), but its grammars and scope names are its
  own, so colours would differ from chord's, and it lacks arduino,
  php-template, python-repl, vbnet and wasm.
- `re_highlight` 0.0.3 (2024-02): its library imports Flutter; the AOT
  build fails on `dart:ui`.
- `syntax_highlight` 0.5.0: Flutter only (its grammars are Flutter assets).
Main chose `highlighting`, pinned to the exact version, for being the only
one that draws as chord draws, accepting that it is unmaintained and slow
on long files. The 64-result cache, as chord's, absorbs repeats. It sits
behind `highlightLines`, `fenceLanguage` and `pathLanguage`, which name no
package type, so a swap stays inside `lib/src/text/highlight.dart`. Its
other grammars beyond the common set (Dart among them) are kept: no alias
is claimed by two grammars, so every name chord knows means the same here.
CTUI-4's streaming benchmark measured the cost: a reply that is one open
50 KB code block takes 82 ms a frame at 50 KB (30 ms median over the
stream), almost all of it highlighting the whole block again on every
chunk, since its text changes each time and the cache cannot hold it. The
lead accepted it for this slice; later options are highlighting an open
fence only up to its last complete line, or not until it closes.

## CTUI-4: Markdown is parsed by `markdown`, its block ends noted by subclassed syntaxes

chord lexes replies with marked (GitHub's flavour). `markdown` 7.3.1
(dart-lang, 2026-03) was tried under `dart compile exe`: its GitHub set
gives tables with alignment, task lists, strikethrough and fenced code; an
unclosed fence is code to the end; with `encodeHtml: false` text stays
literal. A 50 KB reply parses in 17 ms AOT (20 ms under `dart run`). The
document is configured as marked reads GitHub's flavour: no footnotes, no
emoji codes and no inline HTML, so raw HTML stays text. No other Dart
Markdown parser was weighed beside the language team's own.

The design re-parses an appended reply from its last top-level block, so
the parse needs where each top-level block ends in the source; the
package's nodes carry no source positions and `BlockParser` keeps its line
position private. Options taken to main: (a) note the boundaries through
the package's public extension point, its block syntax list; (b) a scan of
our own for block boundaries; (c) re-parse the whole reply on every update.
Main chose (a). Each of the package's block syntaxes is subclassed with a
mixin whose `parse` calls the package's and notes, for the top-level parser
only, the line after the block; subclasses rather than wrappers, so the
package's own `is` checks between syntaxes still hold. A tail is parsed by
the same `Document`, so references defined above it still resolve; an
appended line that starts a reference definition re-parses the whole text,
as the design says, since it can change links above. A test checks that
every prefix of two fixtures parses as a whole parse of it does.

## CTUI-4: definitions are blocks, and a changed set of them re-parses

This supersedes the last part of "CTUI-4: Markdown is parsed by
`markdown`, its block ends noted by subclassed syntaxes", and the trigger
in "CTUI-4: a new link reference definition re-parses the whole reply":
invalidating on an appended line that starts `[label]:` misses a definition the package
accepts only lines later (a destination or a label continued on the next
line), after its label line was frozen. The lead, following chord, settled
that definitions show as written where they stand, so the package's
definition syntax is subclassed too and a definition comes back as a block
carrying the label it registered. Each tail parse starts from a fresh
`Document` holding the frozen blocks' definitions; when an append changes
the text's set of definitions (one arrives, or the one being typed
changes), the whole text is parsed again. A test checks every prefix of
three fixtures against a whole parse.

## CTUI-4: a definition left at its opening `<` is caught from the package

`markdown` 7.3.1, the latest release, throws a `RangeError` when a
reference definition's text ends right after the `<` that opens its
destination (`[a]: <`, `[a]:\n<`, inside a list or a quote too): its link
parser reads past the end. A plain `Document().parse` crashes the same way,
so a one-shot parse of such a reply throws, and a streamed reply throws
whenever a chunk ends on that `<`. CommonMark reads an unclosed `<`
destination as no definition. Options taken to main: (a) in our
definition-syntax subclass, catch the package's `RangeError`, step the
parser back to where the definition began with the public `retreatBy`, and
return no definition, so the next syntax (a paragraph) takes the lines, as
the package does for any text that is not a definition; (b) skip the
package's parse when the text ends on `<` after the colon, duplicating its
grammar; (c) a fork of the package under a dependency override. Main chose
(a). Tests cover the shapes above and an every-prefix fixture holding an
angle-bracketed destination. An upstream issue draft for dart-lang/tools
is in `docs/design/evidence/CTUI-4/markdown-rangeerror-issue.md`, for the
owner to file.

## CTUI-6: line diffs by `dartdiff`, a port of the jsdiff chord uses

chord diffs an edit with jsdiff 9's `structuredPatch` (context 3,
`stripTrailingCr`). Tried under `dart compile exe`: `dartdiff` 1.0.0
(2026-02, pure Dart, one release so far) ports jsdiff: its
`structuredPatch` and `parsePatch` gave output identical to chord's
`diff` 9.0.0 on eight fixtures (CRLF, empty old and new, no change, a
reorder, tabs, two hunks), and a 2 000-line file with 40 edits diffs in
2 ms AOT. `diff_match_patch` 0.4.1 (2021) keeps its line mode
(`linesToChars`) private and makes character patches, not unified ones;
`diff` 0.1.1 is Dart 1 and does not resolve; `deviation` 0.1.0 is
experimental and parses no unified text. Main agreed on `dartdiff`. The
unified parser is its `parsePatch`, whose errors become `FormatException`;
a patch of several files, or text with no hunk, is refused by us, and so
are hunks out of order.
Its port has one bug met here: a hunk whose counts promise more lines than
follow, in a patch ending with a line break, indexes the empty last line
and throws a `RangeError` where jsdiff throws its own error; the lead
settled mapping it to `FormatException` with the package's other errors.
Its parser is as lenient as jsdiff's, and the lead kept that, as the
original's behaviour: a count of 1 with no such line reads as 0, an empty
line in a hunk is a blank context line, and any line starting with `\` is
metadata, dropped.

## CTUI-8: fuzzy matching is a port of fzf-for-js, the matcher chord uses

chord filters its `/` commands and `@` files with fzf-for-js 0.5.2: basic
(not extended) matching, its FuzzyMatchV2 scoring, a stable score sort,
`byLengthAsc` and a limit of 100 for files, case-insensitive. Tried under
`dart compile exe`, against a bun oracle over chord's command names and the
22 424 paths `git ls-files` lists in its checkout: `fuzzy` 0.5.2 and
`fuse_dart` 1.0.2 (Bitap, from Fuse.js) are typo-tolerant, so they return
items that do not hold the query's letters in order (`rev` finds `rename`)
and rank by edit distance; `fuzzywuzzy` 1.2.0 and `rapidfuzz` 0.1.1 rank by
Levenshtein ratios over the whole string (`co` puts `pr-comments` first) and
take 3–6 s over the paths; `fuzzy_bolt` 2.0.2 (Jaro-Winkler with
thresholds) drops real matches (`rev` loses `security-review`); `ffuzzy`,
the only package that names fzf, needs Flutter; `fuzzy_string` 1.0.0 has
distance metrics and no search. None reproduces fzf's filter, scores or
order, and none can be configured to. Main chose a port: `lib/src/text/
fzf.dart` carries FuzzyMatchV2, V1 for the inputs upstream sends to it
(length times pattern over its 100 KiB scratch), the basic match, the score
groups cut at the limit before ties are broken, and `byLengthAsc`, with
upstream's BSD-3 notice. Positions are UTF-16 code units, as upstream's.
Its golden cases are upstream's own answers, written by
`test/text/fzf_golden.mjs` and checked in; the tests never run bun.

Upstream normalises items and queries to NFC before matching, and its
positions index the NFC text. Dart has no NFC of its own, so `unorm_dart`
0.3.3 (pure Dart, AOT) does it, at the same two points.

Upstream reuses one module-wide scratch slab without clearing it; a stale
cell can move a reported start and positions in the backtrace, never a score
or the order (2 of the golden results). The lead settled that the port
clears its arrays instead; the golden file takes those results' start and
positions from a fresh copy of the module, which agrees with the port.

Upstream lower-cases a case-insensitive query with JavaScript's
`String.toLowerCase`, which applies two SpecialCasing rules Dart's does not:
İ becomes i and a combining dot above, and a word-final Σ becomes ς
(Final_Sigma). The lead settled porting just those two in `fzf.dart`, with
Dart's own `\p{Cased}` and `\p{Case_Ignorable}`; no package does full
SpecialCasing.

## CTUI-39: no MediaQuery yet

`MediaQuery.sizeOf` was asked for only if a screen needs it. None does:
a `LayoutBuilder` at the root gives the window's size, and the demo's label
drops whole through one. The lead left MediaQuery out until a screen asks.

## CTUI-2: layers find their anchors inside the overlay, by a layout stamp

`RenderOverlay` lays out its base, then walks that subtree summing offsets
to find each `LayerLink` target, and builds its entries with
`buildDuringLayout`; no global-offset pass, paint hook or second tree. So
that a child its parent skipped this frame (a closed Fold's body) is never
read at a stale offset, `RenderBox` carries the layout pass it was last laid
out in, and `AppHost` starts a pass before each frame's layout. The lead
settled both as part of the new render object. A follower is its entry's
root or sits under single-child render wrappers at offset zero; under a
multi-child render object it is an error, which keeps the walk that decides
whether the entry may hold focus complete.

## CTUI-8: Table takes Flutter's parameters, borderless by default

The task names `Table(columns, rows)`; the lead settled Flutter's call site
(`columnWidths`, `TableRow` children of widgets) as the project's shape, with
`columnGap` added and no border by default, since chord's tables outside
Markdown (`/mcp`, `/resume`) are aligned columns. `TableBorder.all` gives
Markdown's grid. Cells are widgets, so an ellipsis is a `Text`'s overflow.

## CTUI-8: Fold is controlled and also folds by height, as chord's

The task's `Fold(title, open, child)` is controlled; chord's own Fold shows
a held box's top rows and `… N more lines` when room runs short. The lead
settled one widget doing both, and no key of its own: the app's action flips
`open`, as README's ctrl+o does.

## CTUI-8: Picker positions index the label, and Text policy is inherited

A `PickerMatch`'s positions index the original label's UTF-16 units; the
fzf adapter maps NFC offsets back per grapheme cluster. chord draws no
matched letters, so the default row does not either. For Dialog's title to
ellipsize whatever widget it is, the lead settled Flutter's way:
`DefaultTextStyle` carries `softWrap`, `overflow` and `maxLines`, and
`Text`'s own, now nullable, fall back to it and then to the old defaults.

## CTUI-41: a growing code block is highlighted on from where it stopped

A reply that is one open 50 KB code block cost 82 ms a frame at its end,
since the whole block was highlighted again on every chunk. While a source
is growing (`growing` on `highlightLines`, `Code` and `Markdown`), the
package's `continuation` resumes it at its last complete line, and the
trailing partial line is highlighted fresh and not kept; once it stops
growing it is highlighted whole, once. Resuming is not exact: whole
highlighting lets a match on one line look into the next (a setext title,
`const f =` before `(x) => x`, a JSON key before its colon) and embedded
grammars lose their state between calls, so while a block streams a line
can briefly show a colour it loses when the block is done. Markdown treats
the reply's last top-level code block as growing while the reply is, since
the parser does not tell an open fence from a closed one; code nested in a
list or a quote is highlighted whole as before. AOT, a growing dart block's
frame at 50 KB is 3.48 ms median (p95 4.44) against a 16 ms budget; the one
whole highlight when it stops takes 112 ms, once. An allowlist of grammars
where resuming is exact was tried first and dropped: the cross-line
patterns are in almost every grammar. Main chose this over highlighting off
the main isolate; the isolate, plain text until the colours arrive, is the
way to remove that last frame if a real session shows it.

## CTUI-7: the text area's words are the original's, and cmd is not bound

The text area moves and deletes by word as the original's textarea
(OpenTUI's edit buffer) does, stops included: between two spaces, at
punctuation, not at an underscore, and back across a line break to the end
of the line before. TextInput keeps its own whitespace word deletion. The
original binds cmd+left and cmd+right; the input parser reports no cmd or
super modifier, so they are left unbound, and nothing else stands in for
them, until the keyboard protocol brings that modifier.

The input parser reads CR as enter and LF as ctrl+j, the original's
linefeed, which adds a line. Where raw mode falls back to turning off line
mode because `stty raw` failed, the terminal may still turn CR into LF, so
there LF is read as enter, and ctrl+j sends as enter does.

## CTUI-16: a diff's rows and counts are the framework's, as a view

The original's tool headline counts a diff's added and removed lines, and
its proposals keep the first ten rows; the framework's `Diff` kept its rows
private. Options: diff again in the port, or open the framework's model.
The lead settled the second (designer's `docs/design/CTUI-16.md`, U2a):
`DiffModel.view(maxRows:)` gives the rows with a gap between hunks, the full
counts and the hidden lines, and `Diff.fromView` draws one. A normal tool
call draws its diff whole, with or without ctrl+o, as `tools.ts` does; the
cap waits for proposals.

## CTUI-16: text can be cut in the middle

OpenTUI's `truncate` keeps a line's head and tail with `...` between, and
chord's plan steps, Guardian line, folded output and rule row use it.
`TextOverflow` had only `clip` and `ellipsis`. The lead settled a framework
mode, `TextOverflow.middle`, with the original's cell budgets and its ASCII
marker in the base style, over a cut written in the port.

## CTUI-16: a tool's folded output is the port's selection, not `Fold`

The original folds a tool's output by choosing source lines and adding
`… +N lines (ctrl+o to expand)`; the framework's `Fold` draws a header of
its own and folds by height. The lead settled the original's selection as
the port's pure code (`summary`, `terminalView`), drawn as text, with no
clipping of its own and no change to `Fold`.

## CTUI-16: a review row and terminal or diff output draw two `⎿`, as chord's

In the original a completed call with a review and terminal output or a
diff, and no text, draws `⎿` on the review row and again on the output's
first row, while text output draws one. It looks like a slip, but the port
follows the original; the lead kept it and took it to main as a question
for the owner.

## CTUI-16: an interim one-line input until the prompt

The fake answers what it is sent, and CTUI-17's prompt was not built, so the
transcript could not be seen against it. Options: an interim input on
`TextArea`, a dev runner flag that sends prompts at start, or screens only
in the tester. The owner, through main, chose the interim input: Enter
sends through `Conversation.send`, Esc interrupts; no history and no queue
UI. CTUI-17 replaces it.

## The port copies the original's double ⎿ on reviewed calls

CTUI-16 found that the original draws two `⎿` on a tool call with a review row followed by terminal or diff output, but one when the output is text. It looks like a slip in the original, but the port follows the original as it is; if the original changes, the port follows.

## CTUI-17: the text area undoes edit by edit, keeping 100 steps

The original's prompt binds ctrl+z and ctrl+y to OpenTUI's native undo,
whose grouping and depth its source does not show. The lead settled: one
step per edit that changes the text (a typed grapheme, a paste, a line
break, each delete or cut), the cursor restored with it; a new edit clears
redo; cursor moves and edits that change nothing add no step; replacing the
whole text through the controller clears both stacks, as the original's
`setText` does, so recalling history and sending clear them too; the last
100 steps are kept.

## CTUI-17: the prompt keeps the original's scope for M1

The lead settled what the M1 prompt leaves out, each for its own later
task: history without the agents' kept drafts or images; ctrl+c on an
empty prompt still quits at once, until the quit task brings the second
press; no `?` hint in the status line until the shortcuts panel. The box's
editor is keyed in the window, since a plan or working line appearing
above it would otherwise mount a second text area on the same controller;
that the framework fails there for any unkeyed sibling swap is left as a
follow-up for the framework.

## CTUI-19: the working line is the original's three `›`, not `✻`

The task's `✻ Working…` is Claude Code's, from the original's list of
features; the original draws three `›` marks turning in the theme's mark
tones. The port draws the original's.

## CTUI-19: truncation can prefer a space, as cli-truncate

The original cuts a long model name in the status line with cli-truncate's
`preferTruncationOnSpace`. The lead settled an optional flag on the
framework's truncation with cli-truncate's rule, over a hard cut recorded
as a difference.

## CTUI-19: themes take extensions, for an app's own colours

The original colours modes (plan, accept edits, auto, bash) and the
spinner's marks in its theme; `ThemeData` had no such roles. Options:
reuse the accent and dim, which differs from the original, or let an app
declare roles of its own. The lead settled the second, as Flutter's
`ThemeExtension`, designed in `docs/design/CTUI-17.md`; the port declares
the original's values and `lib/` names none of chord's roles.

## CTUI-19: the status line reads the mode as the original seeds it

The original seeds the transcript's mode from the mode config option or
the older `modes` on every session answer and option update; CTUI-15's
reducer keeps those in `AgentState` only. The status facts read the mode
option, then `modes.currentModeId`, then the transcript's mode, in pure
code, leaving CTUI-15's reducer as it is.

## CTUI-43: the newest TextArea owns its controller

When unkeyed siblings shift, the element tree mounts a TextArea's new
State before the old one is disposed, and the one-controller check fired.
The lead settled: the newest attach owns the controller, a detach by a
State that no longer owns it does nothing, and two areas still mounted on
one controller once the frame is built still fail. The port's prompt
drops the key CTUI-17 gave it as a workaround.

## CTUI-18: Picker can be held, wrap and leave keys to the window

The original's ChoiceList turns its keys and its highlight off while a
request between turns is held, wraps ↑ and ↓ at the ends, and numbers
its labels inside the text, so a long one wraps under its number. The
lead settled three opt-in additions to the framework's `Picker`, designed
in `docs/design/CTUI-18.md`: `enabled` with a caller-owned `focusNode`,
`unhandledKeys` as `TextArea`'s, and `wrapNavigation` with `showNumbers`.
Defaults keep the old behaviour; the start page's agent picker clamps,
as the original's `PickerList` does.

## CTUI-18: the deadline is the original's fixed hint

The original says ` · denied by itself in 5 minutes` beside the reject
key when a request carries `deadlineAt`, with no countdown. The port says
the same.

## CTUI-18: a tool call asked about draws no second `Waiting…`

The original's tool rows read whether a waiting permission names the call
(`asksFor`): a reviewed call asked about draws no `Waiting…`, and one
without a review draws it first. CTUI-16 could not reach this rule before
the prompt existed; the port ports it here.

## CTUI-18: the status line names a request held between turns

The original's `betweenNotice` says `● permission asked between turns ·
ctrl+x a to answer`, shortened to `● permission · ctrl+x a to answer`.
The port draws it for its session's own permission; the input and other
agents' notices come with elicitation and children.

## CTUI-18: the interim header keeps its row

The port's window line stays pinned at the top while the original's
header scrolls with the transcript, so a tall request at 80x24 shows one
row fewer than the original's. The header is M3's task; the reason and
choices are never cut.

## CTUI-20: `chord` with no agent named opens the start page

This ends the interim rule of "Until the picker, `chord` opens an interim
window" for the agent: as the original's `chooseAgentAtStart`, a new
interactive start with no name, no `--agent-command` and terminals on
both ends shows the agent picker, and the pick goes on as `chord <name>`.
Without settings files, the preferred agent is the default, and every
agent is offered.

## CTUI-20: the mark's colour comes from the theme alone

The original paints the mark per chalk's colour level: none, one tone,
the nearest of 256 colours, or true colour. The port has no colour-depth
detection yet, so with main's agreement the mark draws the theme's
gradient where it has stops, its one tone where it has only that, and no
colour otherwise. Matching the terminal's depth is the terminal services
task's.

## CTUI-20: the wordmark is OpenTUI's fonts, as rows

The original draws `CHORD` with OpenTUI's `ascii-font`, `block` on the
full page and `tiny` on the compact one. The port keeps those two
renderings as constant rows in `example/chord/lib/ui/header/wordmark.dart`
with OpenTUI's MIT notice, and README credits it; a font renderer in the
framework waits for a second user.

## CTUI-40: PENDIN is settled with FIONREAD on macOS

After the window exited, `stty -g` differed from before only in PENDIN.
XNU's `tty.c` sets PENDIN whenever ICANON is switched back on and ORs the
old PENDIN into whatever `tcsetattr` is asked for, so neither the saved
state nor `stty -pendin` clears it. A `FIONREAD` ioctl runs the kernel's
reinput, which clears the flag and leaves the queued bytes readable. The
lead settled: on macOS only, after a successful restore and only when the
saved state had PENDIN clear, the framework calls `FIONREAD` on the tty,
through `dart:ffi` and `package:ffi`; it never reads or flushes input.

## CTUI-21: the shortcuts panel is the original's list, checked both ways

The task asks for every key, from the bindings in scope; the original's
panel is an editorial list in its own wording, without the standard
editing keys. The owner, through main, chose the original's M1 subset in
its wording and order, each row backed by a registered binding, with a
test both ways: every bound app key is listed, every listed key is bound.
The framework's `KeyHelp.builder` hands the port the bindings in scope.
Clauses for features M1 lacks are cut from a line rather than listed
dead: `↑ ↓ for prompts`, `esc to interrupt`, `esc to leave a picker or
shortcuts`, `↑ ↓ j k to move or change a value`'s value arrows, the
wheel, and the pending ctrl+x line's `b a code block`; each returns with
its task.

## CTUI-21: the compact header scrolls with the transcript

This ends CTUI-18's "the interim header keeps its row". The owner, through
main, chose the original's compact header, drawn from CTUI-20's header
pieces, as the transcript's first entry; the pinned line is gone, so the
window is laid out as the original's at 120x40 and 80x24.

## CTUI-21: the crash screen shows Dart's own frames

The original lists JavaScript's `at` frames; the port lists the native
`#N` frames of the Dart stack under the same indent, cut and height rules.
The boundary is the framework's `ErrorBoundary`, which latches a fallback
for a subtree whose build, layout or paint throws.

## CTUI-21: a pending chord times out after three seconds

The framework's `FocusManager` held a chord's first key forever; the
original drops it after `CHORD_WAIT_MS`, 3000 ms. The lead settled a
`chordTimeout` on `FocusManager`, passed through `BuildOwner`, `AppHost`
and `runApp`, three seconds by default.

## CTUI-21: keys are decided by the port's pure keys module

`example/chord/lib/ui/app/keys.dart` turns a press into ordered steps the
window plays; the framework's `Actions` still matches keys and holds their
descriptions. The lead settled the press as the framework's `Chord` (one
combo for a single key), so no second recognizer exists, and the cursor
as the text area's own offset rather than the original's UTF-16 column,
which is JavaScript's and not behaviour. Choosing a permission's option
is a step of its own, played through `Conversation.choose`.

## CTUI-21: `?` is decided when it arrives

`TextArea.unhandledKeys` and `Binding.enabled` only change on a rebuild,
so `draft?` read in one chunk lost the `?`. The lead settled one hook,
`TextArea.shouldHandleKey`, asked at dispatch: the prompt hands `?` to
`Actions` only while its text is exactly empty, and `?` stays bound. The
original, reading the stale state, opens the panel and drops the draft;
the owner, through main, chose to keep the port's behaviour as a fix of
that slip.

## CTUI-21: small visible slips of the original are fixed

At 12 columns the original cuts the pending `ctrl+x …` to `ct...…` though
it fits; the port draws it whole and clips only what does not fit, the
original's full, short and dropped items kept at every other width. The
owner, through main, ruled that a slip of this size, with no behaviour
behind it, is fixed by the lead, recorded here and reported, without a
question first.

## CTUI-44: a plan row keeps its mark's space at any width

At 20 columns the original draws a long completed row as `☒Writ...hange`,
and at 21 as `☒ Writ...hange`. Its `Plan.tsx` writes `${mark} ` and the
entry's words as two text boxes that may both shrink, and only the words
are cut; a long entry shrinks the mark's box from two cells to one, which
drops the space and hands the words its cell. Shorter rows at the same
width keep the space. That is a slip of the layout engine, not a rule, so
the port keeps the mark and its space whole and cuts only the words
(`☒ Writ...ange`), per the ruling on small visible slips above.


## CTUI-46: successful exit bookkeeping is not tool output

The original's `rawOutputContent` serializes a bare `{"exit_code": 0}`
object as JSON. Codex can send that bookkeeping beside Read file output,
so the result shows the object before the file. Main approved this small
visible slip fix: a raw object with exactly the one `exit_code` field equal
to numeric zero contributes no generated content. Its raw value and status
stay unchanged. Nonzero codes, nonnumeric values, camel-case `exitCode`,
and objects with additional fields retain the original's existing rules;
agent-owned content still wins. The original fake's `rawoutputs` scenario
covers the unchanged string, named-text and JSON fallbacks but has no
exit-only Read. Scripted regressions cover bookkeeping before, with and
after text or terminal output at both screen sizes; the reported live
call's exact wire order was not captured.

## CTUI-9: command and option name keyboard modifiers

Main approved keeping kitty's Meta distinct from Alt. In key bindings,
`cmd` and `command` name Super, while `alt` and `option` name Alt. The
protocol's Super, Hyper and Meta remain distinct modifiers rather than
being folded into Alt. This replaces the temporary lack of cmd bindings
recorded for CTUI-7 when terminal keyboard negotiation and parsing land.


## CTUI-9: Dart names the Super modifier superKey

Dart reserves `super`, so it cannot name a boolean field or parameter.
Main approved `superKey` consistently on KeyEvent and KeyCombo, including
constructors and factories. Binding strings remain `super`, with `cmd`
and `command` as aliases; Hyper and Meta keep their own booleans.


## CTUI-47: supported termination signals restore then re-raise

Dart's ProcessSignal.watch permits HUP, INT and TERM, but explicitly
forbids QUIT, ABRT, PIPE and BUS because the VM may use them; the original
renderer watches those too. Main approved per-run handlers for the supported
termination set, removed only after terminal and beforeExit cleanup, then
the original signal re-raised. VM-reserved signals, SIGKILL and an external
terminal crash carry no restoration claim. No native signal workaround is
added. Caller-owned demo files are cleaned in beforeExit as well as an
idempotent finally, since re-raising need not return to the caller.

## CTUI-47: overflowing original bodies consume wheel steps

Original baseline checks corrected the initial root-only wheel scope. Main
approved matching the existing overflowing shortcuts body and permission
proposal body: each consumes one row per wheel report while overflowing;
a fitting body bubbles to the transcript. Titles, rules and choices do not
consume. The original LinearScrollAccel returns one per report. This also
applies to any other already-implemented original wheel-taking box found
in the slice; future completion and background views remain outside it.

## CTUI-47: one signal owner in an embedded window

The port already owns signals through dieBySignal, including process-group
shutdown and deferred terminal release. Main approved runApp.handleSignals
with default true; embedded callers can disable its per-run handlers. The
port explicitly disables them in both startup selection and the live window,
retaining its existing owner rather than installing competing handlers.

## CTUI-47: staged shortcuts evidence uses its actual geometry

The current M1 catalog has 19 entries and fits two columns at 80x24, unlike
the original full catalog. Seven real draft lines still leave it fitting.
Main approved preserving that staged layout: fit evidence at 120x40 and
80x24, natural whole-window overflow at 40x12, and bounded body overflow
checks at both required sizes. No future shortcuts or forced narrow-window
height are added to manufacture the original full catalog's geometry.

## CTUI-47: large proposal title wheel has a known geometry difference

Main accepted one visual limit after the same real fake sequence completed
`long`, answered `permission` with Esc, then opened `bigask` at 120x40.
With choice 2 selected, one SGR up report over the title (column 10, title
row 7) bubbles to the transcript in both implementations. From the same
last MCP headline row, the original then shows the prior numbered reply's
Line 4 and one row below; the port shows the preceding wrapped MCP row and
two rows below. The proposal body and selection match; the cause of the
transcript geometry difference is unproven. The existing one-line ScrollStep
remains unchanged. Main will file a geometry follow-up; no geometry fix is
part of this slice.

Evidence: `docs/design/evidence/CTUI-47/original-u8-proposal-title-up-120x40.txt`
and `docs/design/evidence/CTUI-47/u8-live-proposal-title-up-120x40.txt`, with
matching `.ansi` captures. These byte-injection captures do not measure a
physical mouse or trackpad.


## CTUI-22: Picker reports a changed highlight before acceptance

The model picker previews the highlighted model's settings before Enter.
The lead settled an optional `Picker.onChanged` callback for semantic,
non-null highlight changes, leaving `onSelected` for acceptance. It emits
nothing on mount or an equality-preserving reorder. Item reconciliation
notifies after the frame, with stale delivery cancelled on disposal or a
newer highlight; input changes may notify after updating state. The full
contract is in `docs/design/CTUI-22.md`. Existing Overlay placement is
sufficient for pickers and completion above the prompt.

## CTUI-23: only commands with an available feature are offered

Main approved `/clear`, `/help`, `/exit`, `/status`, and CTUI-22's
`/model`, `/config`, `/effort` and `/fast`. `/status` uses the original's
available facts, omitting absent title and account support. Commands for
features the port does not yet have remain out of completion. Every
original chord-owned name stays reserved locally, including omitted
commands: it is neither offered nor forwarded to an agent command of the
same name. This keeps original ownership while the later features wait.


## CTUI-49: preserve full transcript extents in a one-row viewport

The CTUI-47 tall-proposal difference comes from the original's OpenTUI
measurement defect, opentui#1739, also documented in
`../chord/src/ui/transcript/gap.ts` and its `gap_test.tsx`. A real Tool
inside its Clip measures nine rows with two viewport rows, one row with
one viewport row, then nine again with three. The original places its
Below indicator outside the viewport; showing it leaves one viewport row,
collapses the measured tool and jumps the anchored view to an older reply.
The port keeps the complete item extent, so one upward step shows the
preceding tool row and `+2 below` rather than the original's older numbered
reply and `+1 below`.

Main ruled that CTUI-49's row-for-row requirement excludes this library
bug: preserve correct extents, retain the diagnosis and comparison evidence,
and add a regression across two, one and three viewport rows at both
required screen sizes. No production scrolling or folding change is needed.
This resolves CTUI-47's previously unproven geometry limit above; the visible
difference remains intentionally, with its cause established.

## CTUI-23: command names use the owner's bounded collation fallback

The original sorts command names with JavaScript's `localeCompare`, whose
locale is the runtime's default (`en-US` in the captured original). Maintained
packages were tried before choosing any difference:

- `intl4x` 1.0.1, from Dart labs, resolves with `icu4x` 2.3.2. Its native
  ICU4X backend uses build hooks; `dart compile exe` refuses them before
  compiling, naming `icu4x` and requiring `dart build` instead.
- `icu_kit` 0.2.0 also resolves, but `dart compile exe` refuses its build
  hooks in the same way, naming `icu_kit`.
- `localized_sorter` 0.1.2 resolves with a Flutter SDK dependency, though its
  public sorter is pure Dart and builds with `dart compile exe`. Its custom
  locale rules do not match the original: for `en-US`, `a` versus `A` and
  `Z` versus `z` both compare equal, where the original returns negative and
  positive respectively; `_private` versus `-x` returns positive where the
  original returns negative. Complete command-name probes also differ for
  English, German, Swedish and Turkish. Its public API has no settings that
  recover the original collation; no workaround was added around it.

Reproducible probe sources, resolved package locks, compiler output and the
original's answers are retained in
`docs/design/evidence/CTUI-23/collation-trials/`. No package was added to the
port. Main, for the owner, chose comparison of the lower-cased names by Dart
codepoint order, then the original names by codepoint order to break ties.
Non-ASCII names, case ties and punctuation can therefore sort differently
from the original's locale-aware order. Names themselves stay unchanged.
Fzf matching and its stable scoring retain the existing framework API and
CTUI-8's package decision; only the command catalog's initial order differs.


## CTUI-23: passive overlays expose their laid-out surface

At zero room, a follower skips its child's layout. Completion's last
positive row count then survives, so a prompt-owned Tab action can accept
an invisible choice. The lead settled a read-only `OverlayEntry.visible`
getter rather than duplicating overlay geometry in the port. It exposes
the raw latest-layout paintable surface, independent of focus ownership
and without measuring occlusion. It is false before layout and immediately
on removal, disposal or host unmount; reinsertion starts false. Existing
`showWhenUnlinked: true` painting keeps its existing semantics.

Completion checks this getter together with its current visible item count
at dispatch. Returning room never runs a deferred acceptance. The getter
adds no notification, rebuild or focus behavior. The full lifecycle and
public fixture contract is in `docs/design/CTUI-23.md` under U5a.


## CTUI-50: release resets the cursor to the terminal default

Main approved DECSCUSR 0 on terminal release, suspension and exit through
its existing best-effort cleanup. The next frame after resumption applies
the editor's selected shape. This restores the terminal default, without
claiming recovery of an unknown cursor style chosen before the app.

## CTUI-48: a selection retains sources, not mounted list items

Options: reproduce the original's retained mounted window; scrape screen cells;
or keep logical selectable sources with independently registered paint geometry.
The lead chose logical sources, SelectionArea/SelectionController and a lazy
ListView selection delegate. This adopts Flutter's region/registrar division
without Flutter, handles/toolbars or keep-alives. The port composes eligible
entry content; framework Text/Markdown/Code/Diff/TextArea share source shaping.
Offscreen crossed sources resolve without mounting widgets, preserving CTUI-1.
Header, list and draft have one document order; entry boundaries contribute LF,
while Markdown's explicit blank fragment contributes LF, space, LF.

Immutable current source snapshots take a previous snapshot for revisions.
Opaque fragment IDs reconcile only within surviving compatible parent lineage,
using unambiguous unchanged matches and one-to-one same-kind edits between
noncrossing surviving neighbors. Domain replacement requires a new root ID;
duplicates/retyped or reparented content cannot inherit an old range. This is
terminal selectable identity, not a new general diff/parser. Same-source edits
clamp current offsets rather than clearing every streamed chunk. Snapshot,
visible-code query and reveal are public controller methods over a private
registry; app code needs no render-tree crawl or Markdown extraction.

Consequences: selected model leases can scale with selected content, but live
widgets remain viewport-bounded. Shared shaping must preserve current approved
wrapping, table and quoted-code serialization classes. No new package was
tried for terminal selection/layout. Existing characters, markdown, highlighting
and dartdiff remain responsible for their existing nonterminal work. Details,
identity tests and performance obligations are in docs/design/CTUI-48.md.

## CTUI-48: capture and scroll hold follow the last motion, without autoscroll

Options: hit-test releases independently; retain a pointer route; or depend on
native terminal selection while mouse reporting is active. The lead chose
host-local Listener capture with move/cancel and SGR 1002 alongside 1000/1006.
No hover 1003. Capture cancellation covers detach, ownership loss and teardown;
wheel retains its fresh route. Before route creation/snapshot the host settles
input geometry through the existing bounded two-pass layout, without paint or
terminal writes. Disposed receivers are skipped and capture epochs protect
reentrant drags; routes are never rehit-tested midway.

The original endpoint probes at both required sizes show inclusive nonempty
ranges, equality empty, and release preserving the last motion range rather
than using its own coordinates. Blank source rows preserve LF, not padding.
Held scrolling stops following even when fitting. Explicit transcript scroll
updates the stationary focus after layout; no edge timer/dwell scroll exists.
Release restores following under the original wasFollowing/moved rule. Shown
selection holds logical sources only. This is terminal input/layout work; no
package was needed or tried. Retained stub-only probes and outcomes are under
docs/design/evidence/CTUI-48/interface-captures/.

## CTUI-48: current original copy classes, without its motion-routing quirks

Options: copy raw Markdown, copy rendered cells indiscriminately, or match the
current original's semantic/rendered classes. The lead chose the current
CHD-396 classes: paragraph/list soft wraps join; ordinary code copies source;
tables, quoted code and quoted lists retain their rendered projection. Source
maps distinguish furniture, hard breaks, tabs and synthetic glyphs. Existing
port drawing differences stay; selection is not a redraw task.

Original nested-list and cross-entry drags need extra motion reports to expand
the OpenTUI selection root. Main approved resolving the actual eligible target
in one report, and directed that library quirks not be reproduced, as with
CTUI-49. Exact-string probes record both the original quirk and the intended
complete range. Consequence: a one-report cross-entry drag can select more
correctly than the original; separators and content classes otherwise match.
No new parsing package or workaround is introduced for these terminal maps.

## CTUI-48: OSC 52 reports sent, with generation-safe copy policy

Options: add a native host clipboard now, use OSC 52 alone, or label an emitted
OSC as copied. The task retains CTUI-9's OSC 52 service; successful production
write says `sent N chars to the terminal's clipboard`. No host confirmation is
inferred. Count graphemes using existing characters. Port preflights the
original service's 8 MiB UTF-8 bound before any write; generic Terminal is not
given a new limit. Existing synchronous writes need no acknowledgement timer;
injected asynchronous adapters use the original 1200 ms application bound.

One window coordinator serves code and selection copies. Copy generation,
initiating selection epoch/session and current copying phase guard results.
Auto-copy success retains highlight; explicit selection-copy success clears it.
Selection failure retains a persistent retry note, whereas code failure and
success notes expire after three seconds. Monotonic note IDs reject old expiry.
Quit never awaits pending copy. Preserve the original ordered key policy,
including pending-chord Ctrl+C fallback, prefix misses and body-key-scroll
exceptions, rather than globally binding Ctrl+C ahead of every command.
Consequences and race tests are specified in CTUI-48. No clipboard package was
tried or added; adding host clipboard support is outside this design.

## CTUI-48: staged settings, code actions and plain selection

The original has user settings, bash insertion and coloured selection even
when colour is disabled. Options were bringing those later features forward,
staging their available subset, and preserving the original slate exception
under NO_COLOR. Main chose selection plus copy buttons and ctrl+x b/arrows/c/Esc
now; CTUI-25 supplies run/r and its help clause later. copyOnSelect defaults
true as a window constructor seed; CTUI-29 connects the user's setting. It is
not an agent /config option and no unavailable toggle is advertised.

Main chose inverse-only selection under NO_COLOR, preserving the port's
no-foreground/background invariant; dark/light use original slate 66/152.
This appearance difference requires contrast/protocol evidence. Code-pick and
selection shortcuts appear only for available actions; the staged help's actual
geometry remains authoritative. No new package was needed or tried for this
scope/theme policy.

## CTUI-48: record code-fence closure through the approved parser adapter

Package inspected/tried: the pinned markdown 7.3.1. FencedCodeBlockSyntax uses
a local private closingFence variable and emits identical code ASTs for a
closed fence and an EOF-open fence. Its public parseChildLines returns the
body, without a closure flag. The existing framework Markdown demo compiled
with dart compile exe during architecture; no new closure adapter has yet been
implemented or claimed tested by that build.

Options presented to main: extend the existing block-syntax recording adapter
using the package's public parser state/pattern to note the consumed closer,
or require upstream metadata/package change before enabling actions. Main
approved the adapter extension, including nested fences. No independent fence
scanner or copied package grammar. An EOF-open code block draws normally but
has no button and cannot be picked; appended real closing fences make it
eligible. Required regressions include EOF closers, tildes/longer closers,
empty blocks and list/quote nesting. If the public seam cannot supply the
metadata, stop and return options; the trial is not authority for another
workaround. No dependency/version change was made.

## CTUI-48: selectable sources freeze presentation geometry

The source/delegate API originally retained content and group insets while
bound Text and Code widgets could choose wrapping, truncation or numbering.
A never-mounted crossed item has no widget from which to recover those
options, so guessing defaults could copy hidden text or shape different rows.
Options taken to main: immutable per-kind geometry on source snapshots, a
separate delegate resolver, or restricting bound widgets to default geometry.
Main chose source snapshots, keeping one authoritative model for mounted
rendering and offscreen selection.

Text snapshots freeze effective alignment, wrapping, overflow and maxLines;
Code freezes numbering and wrapping; Diff freezes effective title/showTitle;
Markdown freezes whether copy controls can affect box minimum width. Bound
nullable geometry options use the source when omitted or null, and nonnull
overrides must agree or throw ArgumentError. Clearing a limit or changing a
title uses a replacement source revision; geometry affecting extents also
changes itemVersion. Ordinary Text keeps inherited geometry and snapshots its
resolved values. Styling still inherits, and decorative titles stay excluded
from copied text. The exact defaults and validation are recorded in
`docs/design/CTUI-48.md`. No dependency or parser workaround is introduced.

## CTUI-48: selection queries use declared self-paint coverage

Pointer hit bounds deliberately cover a bordered box's transparent interior,
so they cannot establish exact selection exposure or code-block visibleRects.
Synchronized input queries must not paint. Options taken to main: a pure
coverage hook for the existing primitives with explicit custom declarations,
conservative custom full-bounds coverage, or a broader declarative paint API.
Main chose the bounded pure hook; missing custom coverage remains unknown.

RenderBox.describePaintCoverage returns immutable local cell rectangles before
and after the existing child traversal. Built-ins declare actual written
cells, preserving transparent holes and clipping; no paint call or second
renderer is introduced. An exact runtimeType declaration prevents a custom
paint override from silently inheriting known transparency. Custom boxes must
explicitly declare their coverage, including an empty declaration where
appropriate; an absent or incompatible declaration is unknown.

The lead settled unknown propagation conservatively: an unknown paintable
subtree intersecting the area's effective clip makes that area's geometry
unresolved. Hits/highlight are suppressed and synchronized queries return their
existing null/empty/false results. Active drag cancels without finalization;
finalized logical ranges may retry later but their old UI text cannot be
copied. Clipped-out unknown content does not block the area. Recovery never
replays a cancelled gesture or copy. The precise hook and acceptance cases are
in `docs/design/CTUI-48.md`. No new dependency or general painting subsystem
is added.

## CTUI-48: exposed endpoints and logical copy ranges are separate

Intrinsic truncation, ellipsis, disabled content and omitted rows determine
eligible copy units. Known viewport clipping and overlay coverage instead gate
endpoint hits, highlight and code visibleRects; they do not remove eligible
interior text from an established logical range, including offscreen crossed
items. Unknown coverage still makes synchronized queries unresolved. This
clarifies the logical-source design; no original overlay runtime probe is
claimed.

Main explicitly chose retaining the last exact endpoint when motion reaches a
known-overlay-covered interior with no eligible hit. Do not project through
that hidden cell or choose a nearest edge. The same interior rule applies to
viewport-clipped rows. Exposed hits still update or switch sources, and actual
outside-line or outside-source positions keep the existing start/end clamps
against full shaped source bounds, including eligible offscreen text. This is
our own covered-interior decision, not asserted original parity.

The lead settled the genuine blank-LF row's hit lane as its effective content
width, excluding furniture and placeholder text. Every exposed lane cell maps
to one boundary, so horizontal motion remains empty and crossing preserves LF.
The retained original probes cover the first content cell and horizontal
motion, not exhaustive lane positions. Empty layout supplies no boundary.

The written release and settlement contracts remain strict: a live receiver
gets one immutable finalized event for its matching release after resources
are released, even if a change callback starts a new gesture. The port rejects
stale generations before auto-copy; disposal/unmount suppresses delivery. One
reveal operation shares at most two total layout passes across freshness and
scroll settlement, with no queued retry on exhaustion. Exact rules and reached
acceptance cases are in `docs/design/CTUI-48.md`.

## CTUI-48: held refresh retains fragment identity without freezing text

S3 review found that removing a selected endpoint source could discard the
surviving range. Simply re-hitting the remembered cell could instead inherit
newly inserted fragments, while freezing all source-update projection would
violate fresh geometry/text requirements. Main chose reconciliation by
surviving fragment IDs: endpoints reflow only within those IDs, with current
text and geometry, and inserted fragments join only on real pointer motion or
explicit transcript scroll, including a clamped scroll command. Matching
release reads fresh geometry and text under that same restriction and never
acts as new motion. Removed or ambiguous fragments cannot regain identity.

This applies uniformly to further held-drag identity-versus-refresh cases,
without another owner question. It preserves current same-fragment reflow,
selected-source survival and explicit-scroll projection rather than freezing
an old screen or broadening a range through source updates alone. The design's
reconciliation, frame order and S3 acceptance list are updated in place.

## CTUI-48: capture input before editing through the existing matcher

S5 planning showed that focused form/editor handlers run before ancestor
Actions, so existing APIs cannot give a printable rebound selection-copy key
or prefix its required priority, or clear selection before every key/paste.
Options taken to main: capture callbacks plus a separate Actions priority
option, or capture callbacks with a bounded shared-matcher dispatch seam.
Main approved the latter as its own framework unit S5a before port unit S5b.

Focus and FocusNode gain optional onKeyCapture/onPasteCapture callbacks,
visited ancestor-to-focused before normal input, including empty paste.
FocusManager.matchKey previews through the existing matcher and returns an
immutable KeyBindingMatch with exact/prefix/dropped/none kind, binding and
sequence. Its one-use dispatch accepts exact/prefix only during the same
active key input with unchanged focus, pending, binding and input epochs;
stale results have no effects. Filter enabled bindings before shadowing so
explicit selection-copy matching can precede modal typing. Normal action order,
pending state, timeout and miss behavior remain owned by the same matcher.
No Actions priority flag, second recognizer or global keymap is added.

The port supplies only live policy and dispatches an accepted copy match before
editing; other input clears/preserves state through pure ordered key decisions.
Copy wiring borrows bin's existing terminal or an injected Copy adapter, with
adapter precedence and no widget terminal ownership or implicit StdioTerminal.
Production synchronous OSC 52 reports sent. Tests control duration timers with
the existing fake_async Zone and adapters/completers, so no unused Clock
constructor field or new clock abstraction is needed. Existing packages remain;
the exact API, reentrancy guards and separate unit gates are recorded in
`docs/design/CTUI-48.md`.

## CTUI-48: key-match capabilities use immutable registrations

The S5a capability guard needs a stable binding registration, so the lead
settled defensive unmodifiable snapshots in FocusNode.bindings. Mutating the
caller's list cannot silently change registrations; the getter is read-only.
Existing setter/Actions replacement remains the update path and invalidates an
old match even when displayed labels are equal but callbacks differ, while
existing notification conventions remain. Dispatch also revalidates current
enabled eligibility and the supplied live where filter before accepting exact
or prefix results. A stale result returns false without effects. Binding.enabled
remains its existing bool; no new predicate API or precedence setting is added.
The design and focused acceptance cases are recorded in `docs/design/CTUI-48.md`.

## CTUI-48: command and prompt geometry must converge within two passes

S5a reached port tests exposed typing and same-batch quit failures before
FocusManager dispatch. A complete pre-S5a production comparison reproduced the
narrow command case, so this was not accepted as a capture-feature limitation.
The completion lifecycle redundantly dirtied an already-built overlay entry;
a binding-label update also left an earlier KeyHelp sibling dirty inside a
layout-built subtree. The bounded repairs avoid that redundant lifecycle
rebuild and drain existing dirty work only within the returned
buildDuringLayout subtree before render sync/layout. Ancestors and unrelated
work remain queued; no layout pass or new settlement loop is added.

After those two bounded attempts, the remaining quit failure was taken back to
main before another repair. A recalled two-row draft clearing to one row left
its old gutter height in control of the prompt for the first pass; shrinking
that gutter in the second pass changed transcript measurement and dirtied the
window again. Options were a positioned/clipped port gutter or a new generic
current-layout TextArea gutter API. Main approved the former as the third
repair, with tests and designer recheck at both required sizes.

The editor alone determines prompt height. The gutter is decoration clipped
to that height, preserving its cells, editor width, cursor, focus and keys.
Acceptance covers two-to-one and one-to-many row transitions, complete command
typing/current choices/room-dependent acceptance and same-batch clear/arm/quit.
Failure/fix evidence distinguishes the baseline probe from later repairs.
Main separately owns the general requirement never to lose a key on settlement
exhaustion; that framework follow-up is outside this run. These local fixes
retain two layout passes, normal notifications and no input replay or fallback.

## CTUI-48: transcript entries have independent logical identity

A turn ID is not an entry ID: several chunks can share it without message IDs,
and reducer updates replace entry objects. Main approved a minimal opaque
EntryIdentity token for selection sources, preserved on same-slot reducer
replacement and fresh on append, with duplicate, reuse and retention tests.
The token never stores an Entry or uses an old Entry as its value.

All Entry constructors retain const support with an optional typed identity.
The getter returns that token or a lazy independent token in a weak Expando.
The three entry writers enforce occurrence semantics: appended clones each new
occurrence with a fresh token even when the input object/token was reused;
replacedAt/lastReplaced carry the old slot's token into the new data. Untouched
entries/no-op results keep object identity. Exhaustive cloning preserves all
fields, including the agent's num? values. Reusing a canonical entry twice in a
raw const Transcript bypasses the writers and remains an invalid duplicate for
the selection delegate; it is rejected rather than silently normalized.

The exact Entry contract is amended in place in `docs/design/CTUI-15.md`, with
a pointer and selection acceptance in `docs/design/CTUI-48.md`. This is port
domain identity, not another text diff, parser, revision chain or cache of old
entries, and it adds no dependency.

## CTUI-48: excluded source children keep shared layout geometry

Current original content opts into selection explicitly; visible text or agent
provenance alone is insufficient. Source review found whole reports, notes,
queued rows and outcome/error furniture excluded, while header/draft and
specific thought/tool/plan content opt in. Permission diff code remains eligible
inside excluded request furniture. The source references and evidence limits
are recorded in `docs/design/CTUI-48.md`; no new runtime parity is claimed.

Partially eligible composites interleave wrapped excluded rows before eligible
content. Counting those rows in the port or adding fake newline fragments would
break authoritative shared shaping. Options taken to main: an immutable
selectable flag on SelectionSourceChild, or a larger excluded-source wrapper.
Main approved selectable, default true, as its own framework unit S5a2 tested
and gated before the port consumes it.

A false child retains normal geometry, insets, wrapping and height but emits
no fragments, hits, highlight, code descriptors/bounds or separator. Nested true
children cannot re-enable it; model lookup remains available for drawing.
Provider registration cannot re-add an excluded bound leaf automatically.
Only the next eligible child's configured separator joins eligible content,
without leading/trailing/excluded separators. Eligibility changes need a new
revision, release affected leases and cannot resurrect old selection. This adds
no parser, dependency, port row-count workaround or parallel-row source API.

## CTUI-48: geometry observers share the two-pass operation budget

S5a2 fixture checks exposed a prior S3 observer race. Recording a new motion
before synchronization projected that motion twice; a live parent setState
from the first notification could invalidate the operation. Motion now
synchronizes from the prior saved cell before recording/projecting the actual
new cell once. Fresh-source snapshot/release regressions then showed geometry
observers could update selection after host settlement, dirty the parent and
cause false cancellation while a layout retry was still available.

Options taken to main: include geometry-observer/notification effects in the
same bounded host operation, or introduce a larger deferred selection-event
boundary. Main approved the former. Observers run after a stable candidate,
outside layout and settling flags; their effects may use only the remaining
part of the same two-total-pass budget. No retry receives a new budget. Genuine
exhaustion reports unresolved once, with no stale text, queued retry, third
pass, input replay or fallback.

Reentrant key, paste or pointer input supersedes the old pre-route operation.
The old continuation cannot dispatch its event or cancel a newer capture;
input/capture epochs retain those guards without adding public API. Main's
separate CTUI-51 owns the general exhausted-geometry key-delivery guarantee.
The shared settlement path and exact repair commit are handed to that task on
the board; this run changes only the bounded geometry/selection contract.

## CTUI-48: pending presentation reads the live KeyHelp snapshot

S6b integration reproduced a same-batch ctrl+x b failure: the port mirrored
KeyHelp pending state into AppState through afterLayout, causing another parent
build and spending both allowed geometry passes before the accepted pick action
queried current code. The matcher accepted the binding, but its geometry query
correctly returned unresolved. This was found on S6b work in progress and is
not attributed to an untouched baseline.

Options taken to main: draw pending presentation directly from the existing
live KeyHelp snapshot, or retain the mirror with another explicit boundary
synchronization seam. Main approved direct presentation and removal of the
afterLayout AppState mirror. Query and reveal current code before mutating pick
styling; a clear of already-empty selection adds no redundant invalidation.
Wording, keys, Focus notifications, existing matcher and the shared two-pass
budget stay unchanged. There is no framework scheduler, fallback, replay or
automatic retry added here.

The cause is recorded on CTUI-51 as the third afterLayout budget consumer,
separately from that task's general exhausted-geometry key-delivery guarantee.
The exact current-window red/green acceptance is amended in
`docs/design/CTUI-48.md`.

## CTUI-48: live status shares the transcript footer layout scope

The approved live-pending change removed one afterLayout mirror, but the reached
command tests then exposed a second boundary: command-binding changes dirtied
KeyHelp outside the Transcript subtree being built during layout. The lead
approved a second bounded port repair using the existing footer API. The same
live status row now follows the conditional prompt parts inside an unconditional
Transcript.footer Column, with a stable keyed Padding2 boundary; the outer
status duplicate is removed. Cells, width, inset, order, height and cursor stay
the same, including non-send/startup/failure/closing states. No framework,
notification, matcher, pass-limit or retry change is made. The six reached
command failures were reproduced before this repair and passed afterward.

The real code-pick help rows also change the staged catalog's natural geometry:
at 80x24 the tall-draft fixture has twelve rows in eleven rows of room and shows
the existing two-below indicator; 120x40 fits. Tests derive that from the real
catalog and available room while preserving wheel/closing/draft/focus checks.
This does not rewrite CTUI-47's earlier M1 fitting evidence or manufacture rows.

## CTUI-48: unchanged selection reuses the settled scene and range

S7 internal numeric measurements found repeated work at 600 entries: steady
held/shown frames resolved all 600 roots again and recomposed ranges despite
zero parser calls. Work stopped before the 10 000-entry AOT run. Options taken
to main: reuse the current settled scene/range under existing geometry and
ownership epochs, or add larger per-slot revision caches across distinct scenes.
Main approved current-scene reuse with freshness and ownership regressions.

Reuse requires unchanged geometry epoch and root/boundary/controller ownership.
Source/tree/scroll/resize changes, ownership replacement, clear, unresolved state
and detach invalidate it. Explicit scroll intent, including a clamped command,
still admits current fragments under the held-drag identity rule; actual motion
still projects. Snapshot, release and reveal synchronize current geometry/text.
No new public API, pass, notification policy, fallback or retry is introduced.

The earlier clear measurement also found offscreen resolved layouts retained
by the old scene after ranges were released. Clear drops that scene cache after
clearing highlights and before public observer continuation, so old cleanup
cannot erase a newer gesture. Immediate and next-frame references are measured
against baseline. The 600/10 000 AOT reports retain parser, root-resolution,
scene/range-work, lease/cache and frame-time metrics separately; the unchanged
frame and prompt/virtualization contracts are not weakened.


## CTUI-24: agent mentions accept a staged recipient snapshot

The original completes the live recipients that send_message reaches from the
picked session, including runtime and team reachability. Those registries belong
to M4 and M5 and are not implemented in the port yet. Options taken to main:
injected recipient snapshots now, or bringing the runtime registry forward.
Main approved immutable injected snapshots, empty by default, with populated
fixtures and tests. The empty list reads `No agents to mention`. M4 supplies
the live roster later; this slice does not offer installed agents or invent
recipients from the current session. Agent mentions stay prompt text and attach
no file link.


## CTUI-25: shell output uses the original ANSI stripping pattern

The existing framework stripAnsi missed the original strip-ansi 7.2.0 test
for eight-bit CSI. A maintained package was tried first: ansi_escape_codes
4.0.1, through ansiRemoveEscapeCodes, builds with dart compile exe but passes
seven of strip-ansi's eight own cases; it leaves eight-bit CSI intact. No
workaround was put around the package. Sources, pinned dependencies, cases
and output are retained under docs/design/evidence/CTUI-25/sanitizer-trial.

Main approved porting the single published regex actually resolved by the
original: strip-ansi 7.2.0's nested ansi-regex 6.4.0, with its MIT notice.
Framework stripAnsi and text escape-range mapping share the pattern and the
same ESC/eight-bit-CSI fast path. This deliberately preserves upstream's
standalone eight-bit OSC fast-path behavior, rather than inventing another
sanitizer. Text shaping strips escapes across style boundaries and keeps
clean grapheme offsets; source projection uses those same ranges.

The exact upstream regex recognizes a split displayed row ending in ESC [ 3
as a related escape. A two-cell draft viewport therefore keeps the following
literal tail `1mred[0m` where the earlier pattern kept `[31mred[0m`; sanitizing
the complete string still yields `red`. This is the original sanitizer's
behavior applied to the existing displayed-row draft policy, not a new draft
parser or a change to its raw controller text. Exact upstream cases, OSC
terminators, incomplete controls and width/selection boundaries cover it.
No dependency is added. The sanitizer gates separately before shell context
consumes it.

## CTUI-24: all original locale comparisons use the bounded fallback

Main extended CTUI-23's settled collation fallback to every original
localeCompare encountered by the port, without another package trial.
Files sort by depth first, then lower-cased codepoint order, then original
codepoint order. The existing collation trials and their AOT/package findings
remain the reason. Non-ASCII names, punctuation and case ties can differ from
the original locale order; literal names, fzf scores and stable score ties
stay unchanged. No new normalization, transliteration or runtime locale
service is added.


## CTUI-25: run languages freeze at the selection-source boundary

The ordinary Markdown widget has an established const constructor. Freezing
a caller-supplied language set during widget construction would remove that
API and require unrelated callsite changes. The lead and designer settled
source derivation as the immutable boundary instead: ordinary Markdown keeps
const support and captures and validates its language configuration when it
derives a selection source. Callers treat widget configuration as read-only;
pre-mount widget-set isolation is not promised. SelectionSource.markdown
defensively freezes its set immediately and exposes an unmodifiable getter.
Bound widgets validate their effective configuration against that snapshot.
Mounted rendering and offscreen geometry therefore retain the same immutable
source contract. The exact API and validation timing are in
`docs/design/CTUI-25.md`.


## CTUI-24: file discovery uses the approved narrow BSD Ignore helper

The maintained-package trial used serverpod_cloud_cli 1.3.1's public
`lib/util/ignore.dart`, derived from Dart pub's `e9ad2bc` helper. Its
`Ignore.listFiles` passed an AOT fixture for nested rules, child negation,
anchoring, dotfiles and file-only discovery outside a repository. The normal
callbacks enumerate relative filesystem names, read each directory's
`.gitignore`, identify directories and exclude `.git`. However the package
resolution adds 75 dependencies, including nocterm and serverpod_tui, for
this one helper. Main rejected that production dependency and approved the
narrow helper port, with its BSD notice and no parser/rule changes.

The advertised standalone `ignore` package is unavailable on pub.dev;
`gitignore` 0.2.0+1 and `ignorium` 1.0.0 generate ignore files rather than walk
them. `mold` 0.3.0's discovery is internal to its archive policies. No package
workaround was written. The retained package trial, license and provenance
belong under `docs/design/evidence/CTUI-24/`.

The original globby oracle agrees on nested negation, hidden files and both
internal/external file/directory symlinks. Its file-only traversal omits
broken symlinks whereas the helper's basic callbacks list them. Main approved
filtering discovery callbacks to existing files/directories using the
follow-links filesystem type check; the helper remains unchanged. This is
bounded discovery glue, not an extra ignore rule. Tests compare rule outcomes
with `git check-ignore` where Git is available. Existing cancellation_token
2.0.1 runs the synchronous helper in a cancellable isolate, so a prompt owner
can stop a walk without blocking input. The settled depth/lowercase/original
codepoint ordering remains the explicit locale-comparison difference.


## CTUI-24: asynchronous matching shares the existing Fzf scorer

File completion must keep typing responsive and cancel superseded searches.
The existing framework Fzf API is synchronous. The lead approved a bounded
AsyncFzf prerequisite, designed with the developer, instead of introducing
an isolate-worker subsystem or another matcher. It shares the existing
scorer and result semantics, snapshots candidates and options, and yields
during preprocessing, scanning and stable ordering. Superseded or disposed
work returns null; the port still validates current query, candidates, session
and visibility before acceptance. The API and independent gate are recorded
in `docs/design/CTUI-24.md`.


## CTUI-24: a follower can retain linked geometry without opaque furniture

The file finder's original pending acceptance can wait with no retained
matching rows, provided the prompt still has room for completion. Existing
followers always filled their positive child rectangle, declared opaque
selection coverage and hit that rectangle, even for an empty child. A
positive-height geometry probe therefore erased a transcript row and blocked
its selection/pointer route; a zero-height probe had no visible geometry.

Main approved the bounded `CompositedTransformFollower.opaque` prerequisite,
default true. False removes only the follower's own fill, rectangle coverage
and self hit. Child paint, declared coverage and hits remain, and unknown
child coverage still fails closed. Layout, linking, clipping, raw visibility
and focus policy do not depend on opacity. The pending finder uses an empty
positive-width one-row child with `requestFocus: false` and `opaque: false`;
normal rows retain the default. This framework unit passes its own design,
review and test gates before the port consumes it. No broader visibility or
scheduler API is introduced.


## CTUI-24: async acceptance can synchronize current context geometry

Review found that a completed mention match could publish after a recorded
resize but before the next frame, treating cached finder room as current.
The owner synchronizer is internal. A selection snapshot is not an appropriate
public proxy: its range/exposure and unknown-coverage semantics are unrelated
to completion geometry.

Main approved `BuildContext.ensureCurrentInputGeometry()`, implemented by
Element, with no arguments or pass knob. It delegates once to the existing
shared two-pass synchronization guards and checks the context remains mounted
on the same owner afterward. It neither paints nor queries selection, resets
an operation, retries or replays input. True describes current geometry only;
callers still validate live action ownership and room. The framework API has
its own review/test gate before the port repair consumes it. The pending
completion repair validates its surface before publishing results, preserving
Enter-to-no-match submission when that result legitimately removes its list.


## CTUI-26: session records remain port services

Options: a framework file-backed Store/atomic-write service, a database, or
port-owned original-shaped JSONL using SDK primitives. Chosen: port services
in example/chord/session, consumed by plain session/conversation logic.
Persistence here is chord policy, not terminal machinery; atomic replacement
would risk losing concurrent appends and unsupported original history. No lib
API or filesystem/queue/database package is added. SDK JSON conversion,
streamed file reads and append/flush/close passed native probes; existing path
is reused. Probe sources and limits remain under docs/design/evidence/CTUI-26.

## CTUI-26: original version-1 JSONL is the interchange boundary

Options: a Dart-specific serialized transcript, migration/copying original
records, or the original compact type-first v1 lines in its state store.
Chosen: original-shaped lines, independent UUID basenames and literal ACP ids
in headers; known records continue in place. Unknown fields/updates remain
raw and existing bytes are never rewritten. Result encoding explicitly keeps
nested error/message/string-code fields and historical completion status
independent of stopReason. In-memory EntryIdentity, drafts and selection are
not serialized. Legacy window files remain untouched. SDK codecs suffice;
no JSON parser/serializer package or schema migration is needed. Bidirectional
original-fake tests are implementation gates, not a design-time pass.

## CTUI-26: per-process append ordering matches the original

Options taken to main: original per-process serial appends with documented
parallel-open interleaving, or a coordinated interprocess lock protocol.
Main chose the original contract. One owned drain snapshots encoded entries
with their paths, handles writes arriving during a flush and preserves
per-path order through swaps. A Dart-only advisory lock could not exclude
original writers. No lock package/protocol is added. File completion is not
fsync durability or a transaction. Preserve torn-tail merging, uncertain
partial-write loss, once-only failure warning with fresh later-event retries,
and the original unbounded queue/flush-latency limits. No silent repair,
backpressure cap or shutdown deadline is authorized.

## CTUI-26: preserve deferred history and explain drawing omissions

Options taken to main: refuse records with later-feature history, or append
without changing any old bytes while drawing supported main history. Main
chose supported replay with one notice when meaningful content is omitted;
children, teams and monitors are never revived. The original child/monitor
notices describe named runtime state and do not fit arbitrary omissions, so
the approved plain line is `Some saved history is not shown in this version.`
It is window-only, after history, once per successful opening; it reaches
neither Recording nor ACP. Metadata intentionally lacking a row does not
trigger it. Consequence: useful main-session interchange now, with explicit
limits on later-feature history. No package is needed for domain projection.

## CTUI-26: reopen partitions traffic at the reply observation

Options: infer replay from all updates before an awaited load returns, or
partition synchronously at the matching JSON-RPC reply in the existing tap.
Chosen: synchronous SessionInbox method/session/request-id correlation and
pre/post partitions. One decoded read can contain history, reply and live
updates before any Future continuation. Raw parsed record presence drives
resume/load choice separately from supported projection. Load replay is
consumed or discarded; resume's early updates are live, applied after answer
seeding before post-reply updates. Failed opens publish no partial history.
Session prepares actions; Conversation emits a batch; StartConnection/AppState
folds a detached transcript and publishes once. Private replay accumulation
preserves occurrence identity without quadratic list copies or mutable escape.
No new transport scheduler/framework API or collection dependency; CTUI-15's
collection trials remain applicable. Same-read/split-read and reentrant
close/swap tests are mandatory implementation gates.

## CTUI-26: the resume picker composes existing widgets

Options: a new framework persistence/picker API, caller-prewrapped numbered
strings, or existing Picker with custom metadata/title content. Chosen:
existing numbered Picker, Row/Column/LayoutBuilder and Text; no new lib API.
The original number stays in a separate column through continuation lines.
A list-wide cell-width threshold chooses hanging versus stacked titles;
metadata stays one clipped nonwrapping line and titles use existing shaping.
Ctrl+A changes directory scope, not a query filter. Existing Actions/shortcuts
and startup/overlay machinery retain key ownership. Critic rejected the draft
caller-numbered composition because it lost continuation insets. Screen
captures are sanitized original/current-port observations; combined-state
parity and two-pass overflow convergence remain ship gates. Terminal layout
requires no new package.

## CTUI-26: UUID and XDG packages with an explicit home boundary

Tried under dart compile exe: uuid 4.6.0 and xdg_directories 1.1.0, with
retained resolved locks, sources and original xdg-basedir 5.1.0 oracle output.
UUID generated 10,000 distinct canonical v4 values per environment; only
xdg_directories' pure-Dart stateHome surface is proposed for the port.
Absolute/relative/empty/missing XDG override cases match with HOME present.
When both HOME and XDG_STATE_HOME are absent/empty, the Dart package throws
while the original resolves OS account home. Options taken to main: accept
this environment requirement, trial another OS-home provider, or defer the
shared default store. Main chose a clear error requiring HOME or
XDG_STATE_HOME. No native fallback or workaround is added. The package's
Linux metadata is not a claim of whole-package macOS support; the used surface
built and ran on the host. No production dependencies changed during design.

## CTUI-26: adapt only the optional resume argument before args

Existing args 2.7.0 was tried under AOT: bare --resume/-r requires a value,
and repeating an option accepts the last value. The original permits an
optional id and refuses repeats. Options taken to main: a bounded token
adapter for this flag before args, or trial/migrate the whole CLI parser.
Main approved the adapter. Keep other parsing/help/error conventions, option
value ownership and -- termination; preserve the original flag-name and
empty-value oddities captured in the checked-in Bun oracle fixtures. No
workaround was built before approval; no parser migration or unrelated option
support is added. Ship must test the adapter against those original outcomes.

## CTUI-26: fixed English relative ages follow the original

Tried timeago 3.7.1 under AOT: it builds but uses different rounding, thresholds
and English labels (59 seconds is a minute, 90 seconds is two minutes, and a
week is seven days). Locale hooks alone cannot recover the original policy.
Inspected intl 0.20.3: no relative-time formatter; it resolves in timeago's
trial. Reused the retained CTUI-23 intl4x 1.0.1 trial: native ICU4X hooks fail
dart compile exe; no new run is claimed. Options taken to main: accept visibly
different package ages, or port the original's six fixed units and English
numeric:auto labels. Main approved the bounded original port with checked-in
Bun boundary fixtures. No adapter around timeago or internationalization
subsystem is added. Ages freeze per picker scope opening, so a ticking clock
does not move row geometry under the highlight.

## CTUI-26: refuse unsupported record versions before opening

The original parses session headers without a runtime version guard. The
approved interchange boundary is version 1; a different version cannot be
assumed to share its history or append format. Options taken to main: refuse
before starting an agent, or resume without projecting local history and
append version-1 lines to the existing path. Main chose refusal. Name the
unsupported version in the error, start no process and leave the file
untouched. This is a deliberate guard the original lacks, not a migration or
repair. Missing and malformed-only records retain their separately specified
reopen behavior.

## CTUI-26: reopening retains the original capability refusal

The design's instruction to ask load when neither reopening operation is
advertised was ambiguous: the original session chooses load, but its ACP
connection rejects an unadvertised method before sending a request. Options
taken to main: retain that offer guard, or probe the wire despite the absent
capability. Main chose the original guard and refusal wording. Session still
selects load; the connection sends no RPC and reports that the agent does not
offer the method. No automatic fallback or new-session request is introduced.

## CTUI-26: historical timestamps retain fractional values

Record timestamps are numbers and may have fractional values. The reached
port transcript actions and working-state timestamp fields therefore carry
num, preserving historical values through projection and reduction. Live
DateTime timestamps remain integers. Conversion to integer units occurs only
at a UI API boundary that requires them; replay does not truncate saved
timestamps. This is port timestamp plumbing, with no framework API change.

## CTUI-26: failed startup keeps the existing error screen

The original permits resume commands after a failed startup. The port's
existing startup/protocol-error screen has no prompt or overlay anchor, and
this slice specifies that existing error surface for failed reopening.
Options taken to main: retain it, or add command-only input and an anchor
after failed initial startup or reopening. Main chose the existing error
screen for CTUI-26 and a separate task for resume after a failed start.
Connected and disconnected sessions retain this slice's resume commands;
failed startup does not gain a new input surface.

## CTUI-26: report observable worker cleanup without a new diagnostic seam

The approved cancellation package exposes operation-Future completion but
does not expose its physical isolate handle or exit notification. Options
taken to main: report measurable stream, pending-Future, OS-handle, temporary
root and process cleanup, or add a diagnostic seam to count and join isolates.
Main chose the observable metrics with no new seam. Cancellation latency is
measured from request to operation-Future settlement; physical isolate count
and physical exit latency remain explicitly unmeasured. Future settlement is
not evidence of physical isolate exit. Other scale and responsiveness gates
remain unchanged.

## CTUI-26: retain the unresolved scale end-handle observation

One default JIT scale run reported one owned file handle after cleanup,
despite zero pending operations and streams and removal of its temporary
root. That count-only observation did not identify the descriptor. One
bounded diagnostic rerun observed a transient records-directory handle after
scan-cancellation Future settlement, then zero at later stages and cleanup;
it did not reproduce or explain the earlier end-of-run observation.
Options taken to main: retain that unresolved observation and finish the
planned measurements, or require further diagnosis and an awaitable-cleanup
design first. Main chose to finish, preserving the failure and diagnostic
logs without an all-zero handle-cleanup claim. Any AOT recurrence must be
reported explicitly. Main owns a separate diagnosis task; no production or
package workaround is introduced by this acceptance.

## CTUI-53: cancellation cleanup is a final gate of CTUI-26

This supersedes the final disposition in "CTUI-26: retain the unresolved
scale end-handle observation". Further JIT and AOT evidence identified
record-file descriptors retained from scan cancellation through cleanup.
Main added CTUI-53 as the last unit of the same CTUI-26 branch and slice.
A cancelled scan must close its record files or end its isolate before its
Future completes. Own-handle regressions must run under JIT and AOT, then
the affected scale measurements must be repeated. Preserve all pre-fix and
diagnostic evidence. The earlier unresolved observation is no longer an
accepted final limit; no workaround or lifecycle implementation is selected
by this scope decision.

## CTUI-26: defer the large-picker redraw hitch to the framework

The separate 2,000-choice AOT picker measurement found roughly 25 ms
navigation redraws and 29–75 ms scheduled-to-accepted input delays, despite
submillisecond dispatch and steady-frame work. Options taken to main: retain
the measurements and defer all-item picker redraw work, or expand this port
slice into framework cache design. Main chose a separate framework task.
This is an explicit responsiveness limit, not a performance pass. Retain
the separate transcript first-layout and resize hitch figures as evidence;
they do not measure picker navigation. CTUI-53's cancellation cleanup gate
remains mandatory and is not deferred with this rendering work.

## CTUI-53: await cooperative file cleanup before cancellation completion

The direct package trials are retained with their pinned lock, sources and
JIT/AOT results in the [capability evidence](../example/chord/test/fixtures/records/ctui53_packages/manifest.json).
`cancellation_token` 2.0.1 completes its cancellation Future before invoking
its isolate-kill callback and exposes no awaited I/O-cleanup hook. In both
runtimes, a worker-owned regular-file descriptor remained open after its
exit notification. Joining a killed worker alone is therefore insufficient
for the observed file-cleanup problem.

`worker_manager` 7.2.9's direct gentle-cancellation Future also completed
while its worker still held a file. The independent cleanup acknowledgment
and descriptor closure arrived only after the deterministic test processing
gate was released. No timing delay or polling established either result.
The probes exited and removed their owned roots; the deliberately retained
current-package descriptor before process exit is failure evidence, not a
per-operation cleanup pass.

`squadron` 7.4.5 and `isolate_manager` 6.3.2 were source-inspected only, not
runtime- or AOT-probed. Their checked high-level cancellation/disposal paths
did not provide the awaited filesystem-cleanup barrier needed here. The
Squadron cancellation token wrapper used by its lower-level channel is
internal; no private API bypass was tried.

Options taken to main: a port-only cooperative SDK-isolate worker using the
existing public CancellationToken interface; an actor package with another
custom acknowledgment protocol; or waiting for an uncancelled full scan
before rejecting. Main conditionally chose the first if the direct trials
confirmed the package gap; the JIT/AOT results satisfy that condition.
Explicitly close and await directory/file streams, then acknowledge cleanup
before rejecting the caller's Future. Do not replace that barrier with an
isolate-kill request or exit notification. A short CTUI-53 design and lead
go-ahead precede implementation. Preserve the existing readRecords and
readRecordedHistory contracts, JSON projections, numeric values and
eight-stream scan bound, with no framework change or new deadline/queue cap.


## CTUI-54: exact-height navigation with measured cold-width projection

The large-picker diagnosis found highlight rebuilds invalidating every measured
extent, with additional all-item geometry and version scans. Exact heights for
arbitrary custom widgets cannot be recovered from visible rows after a width
change while preserving exact total rows, hidden counts and tall-row placement.
Options taken to main: a bounded exact-height fast path with cold-width scalar
projection, or an architected estimated/lazy geometry policy. Main approved
the exact-height path: navigation is bounded to visible rows; default rows
supply their exact height; custom rows keep conservative measurement unless
they supply exact heights. A cold width change may perform O(N) cheap height
projection and must be measured and documented separately from visible widget
work. No estimated heights or generic ListView behavior change is authorized.
Retain the CTUI-26 baseline and measure 2,000 and 10,000 choices under AOT.


## CTUI-54: count actual resume height projection without retaining inputs

Framework counters cannot measure the resume picker's private shared shaping
calls. Options: leave those port counts unmeasured, or add narrow numeric-only
internal diagnostics for choice construction and height projection. The lead
chose the counters to distinguish no-edge and edge-width passes in the required
AOT measurement. They retain no inputs, session objects or listeners, change
no layout policy and add no framework API. Reset/read is for tests and the
benchmark; counting stays active under AOT and its overhead is disclosed.
Process RSS remains process-only evidence, separate from current-generation
cache and mounted-row counts; no whole-heap claim follows.


## CTUI-54: keep the resume frame intact at narrow height

The paired all-directory resume picker at 32x10 showed the original painting
its wrapped `Esc to close` hint through the bottom frame row. The port clips
the hint to the available body and keeps the frame intact. The lead retained
that behavior under main's standing rule for small visible slips with no
owner-facing behavior and for layout-library quirks. Preserve both captures;
this is a narrow appearance difference, not evidence of a cache regression
or authority to change keys, choice visibility or acceptance. Required
120x40 and 80x24 local/all comparisons remain separate screen gates.


## CTUI-54: saturate capped resume sizing without shaping hidden rows

The first actual resume measurement retained three full shaping passes at a
cold width: no-edge frame sizing, edge frame sizing and final exact extents.
Wrapped 10,000-choice cold stages took roughly 165 to 207 ms. Every resume
choice has at least one metadata row. When choice count already exceeds the
listed-row budget, the capped frame-sizing result therefore equals that budget
without either preliminary shaping pass. The lead approved this exact arithmetic
shortcut; it changes neither uncapped helper semantics nor final geometry.
Keep the one full exact extent projection, preserve the earlier evidence and
rerun the same AOT corpora. Tests cover counts around the budget, empty and
tall titles, zero room and recovery. This does not authorize estimated rows
or claim that the remaining cold O(N) projection is viewport-bounded.


## CTUI-52: carry the opening step into startup failure words

The failed-start screen comparison exposed a preexisting wording gap: the
original says `it refused session/new: ` before the agent's refusal, while
the port kept only the raw message. The CTUI-52 design had retained existing
port failure wording. Options taken to main: document that limit, or add a
separate step-aware startup projection in this slice. Main chose the latter
because the newly opened command-capable screen should read as the original.

U52c carries initialize/new/load/resume context and structured refusal,
connection-closed and observed-exit facts through the existing opening path.
Original auth, method-not-found, exit, cancellation and stale-opening
precedence remain binding. Do not infer a step from words, prefix generic
RPC errors, or change settings/turn failures. No sign-in, pin or fork
subsystem is brought forward. Preserve the pre-fix wrapping captures and
replace the visible mismatch with exact-fix screen evidence. The short
contract is in docs/design/CTUI-52.md.


## CTUI-27: style TextArea content through its actual editor geometry

Reverse search needs the original's inverse literal matches inside the shown
prompt. TextArea currently styles whole fields, while a port-only overlay
would need to duplicate or guess editor row, cursor and viewport geometry.
Options taken to main: a narrow framework full-text style-span hook, or defer
inverse matches with a visible fidelity loss. Main approved the optional hook
as its own framework unit, with its API gate before the port consumes it.

Text, editing, geometry and selection remain unchanged. The span describes
identical controller text and contributes styling only, mapped through the
existing actual row and grapheme layout. Do not introduce a second editor,
wrapping engine, hidden measurement tree or port-specific search API. Existing
placeholder, cursor, focus, control and ANSI policies remain binding. Designer
settles the minimal contract and independent framework tests and public
fixture precede port integration. This supersedes the initial CTUI-27 plan's
assumption that no framework API would be needed.


## CTUI-27: taken begins at dispatch, not physical wire admission

Review found that the design's `held-before-wire` wording promised more
withdrawal than the original. The original marks a personal row taken at
dispatch/call entry, before asynchronous mention resolution or serialized
steering completes. Only explicit question/call holds put that row back
within the prompt's interrupt ownership. Options taken to main: retain that
boundary, or add prewire withdrawal and move taken to physical admission.
Main chose the original boundary and no prewire withdrawal token.

Esc leaves dispatched rows pending, including resolver/serialization waits;
explicitly held rows restore and cannot later send. The actual-wire callback
remains admission/link-recording information only. Preserve accepted-only
transcript/record publication and the original pending-label timer phase;
this is not authority for an early prompt echo. Tests pin cancellation during
a pending resolver, close retirement, serialized taken rows and explicit-held
restoration. The corrected CTUI-27 design supersedes its broader wording.


## CTUI-27: retain the leading-reply-space Markdown residual as CTUI-55

The replay fixture exposed an existing generic Markdown difference: a first
assistant chunk ` Late work1.` retains an extra leading space in the port,
while the original removes it. This is separate from personal into grouping,
self-started closure and the notice's scalar truncation. Options taken to main:
retain the measured residual, or add a framework Markdown/selection unit here.
Main chose to retain it and filed CTUI-55 for probes and its own framework gate.

Keep the before-pair behavior test and raw captures. The nominal CTUI-27 parity
fixture may start its first chunk without a leading space only with the reason
and CTUI-55 reference beside that input. Do not use it to claim leading-space
parity or change generic Markdown/selection in this run. The separate narrow
notice truncation correction uses the existing scalar helper and remains in
CTUI-27; it neither resolves nor hides the Markdown residual.


## CTUI-27: recover the steered row before reentrant observer work

Agent-free probes reproduced the same ordering bug in the port and original
commit 577b581. After a late steer starts an agent-owned turn, the original
removes its pending marker before cancel/closure observers and establishes
quiet plus original-row restoration afterward. A reentrant observer prompt
can therefore run before the restored steered row and stamp late work with
the observer's turn instead of the agent-owned turn. Preserve both red probes.

Options taken to main: keep that original behavior as a limitation, or reserve
a narrow recovery marker ahead of the observers through quiet and restoration.
Main approved the latter as a deliberate difference from ../chord. The port
keeps recovery owned before cancel/closure callbacks, restores the original
queue place before awaiting quiet, and releases the marker afterward in
finally with generation guards before advancing. No framework, public API or scheduler change is
authorized. Tests pin observer send/close/swap, original-row order and late
work ownership; retain exact before/after evidence and name this divergence
in the final handover.


## CTUI-27: connect search paste to the original filtering policy

The original's editedQuery documents first-line, control-stripped paste, but
its UI paste wiring only clears selection. Paired captures at both required
sizes and an explicit bracketed-paste control show the original ignoring
`ESC[200~alpha\nignoredESC[201~` during history search, while the port searches
for `alpha`. Preserve that before pair rather than claiming paste parity.

Options taken to main: retain the designed filtering as a small original UI
slip correction, or ignore search paste to match the original runtime. Main
approved the former as a deliberate difference from ../chord. Search consumes
only the first pasted line with control characters stripped; it does not send
or mutate the saved draft. Pin the bracketed input and those ownership facts
with a test. No generic editor change is authorized. List this difference in
the final handover.


## CTUI-55: strip a paragraph line's leading whitespace in our own syntax

The original drops the leading space of a reply's first chunk because
markdansi dedents each block before parsing and trims continuation lines at
soft breaks; marked itself keeps the space. CommonMark gives the same result
for paragraphs: each line's leading whitespace is removed before inline
parsing (examples 222 and 223), after a hard break too (example 636).
package:markdown 7.3.1 trims only the right end of a paragraph
(`ParagraphSyntax.parse` joins its lines and calls `trimRight`) and has no
option for it; its HtmlRenderer trims each line after `p`, `li` and `br`
while rendering, which is why its HTML looks right while the AST keeps the
spaces.

Options taken to main: strip the leading whitespace in our `_Paragraph`
subclass before inline parsing, trim the first parsed text instead, or file
upstream and keep the residual. Main chose the first, with the after-hard-
break strip. `_Paragraph` removes leading spaces and tabs from each line of
the paragraph's unparsed content, so top-level, quoted, list and streamed
paragraphs, drawing and selection all agree; code blocks, indented code and
list markers are not paragraphs and keep their indentation. An upstream
issue is drafted under `docs/design/evidence/CTUI-55/`, not filed; when the
package fixes it, the override can go.


## CTUI-29: settings are checked by our own code, in zod's words

The port's settings problems repeat the original's lines, which are zod
v4's issue messages lowered and wrapped (`"agent": invalid input: expected
string, received number, ignored`). Validation packages were probed
under Dart on the same inputs. acanthis 2.0.0 (zod-like) reports `Invalid
type: int, expected String`, adds `Field ... is required` for absent keys
and has no strict object, so unknown keys go unreported. json_schema 5.2.2
reports `/agent: type: wanted [string] got 1`, `minLength violated ( vs
1)`, `enum violated x` and `unallowed additional property zz`, without the
received type or the enum's values. luthor 1.1.0, also zod-like, was read
on pub.dev, not probed: it is built around code generation and words its
own messages. None can give zod's wording, the issue order or the refused
command's `got a list whose program is empty`; matching the original would
need a translation layer over any of them, so `lib/settings.dart` checks
the few keys itself. Two differences cannot be copied: a file that is
not JSON says the Dart parser's reason inside `not valid JSON (…)`, and an
unreadable file the operating system's inside `cannot be read (…)`, where
the original says bun's.

The keys the port reads but does not act on yet (`theme`, `editorMode`,
`mouse`, `preferredNotifChannel`, `mcpServers`, `agents.<name>.mcpServers`,
`teamSelection`) are known keys: never named as unknown, their values
checked in the original's words, and the user-only ones still a scope
problem in a project file. `teamSelection` is checked only as an object; its
inner schema is checked when teams land.

Original slips, fixed rather than copied (the lead's call): zod adds a
second line when a non-empty string meets an array (`{"agent": []}` also
gives `"agent": too small: expected array to have >=1 items, ignored`), and
when a command list's program is empty (`["", "x"]` also gives
`"agents.<name>.command.0": too small: …, ignored` before the refusal). The
port gives only the first line of the one and only the refusal of the
other.


## CTUI-29: quote command words as shell-quote does

A settings command given as a list (`"command": ["my agent", "--acp"]`) is
shown in `chord agents` and the start picker as one line, which the original
writes with shell-quote's `quote()`. Two Dart packages were probed on the
same words and shown not to fit. process_run 1.4's `shellArgument` quotes
`a b` as `"a b"` and the empty word as `""`, and leaves `$HOME` bare, where
shell-quote gives `'a b'`, `''` and `\$HOME`. shlex 2.0.2's `quote`, in
Python's style and with an SDK bound below 3.0.0, gives `'it'"'"'s'` for
`it's` and `'$HOME'`, where shell-quote gives `"it's"` and `\$HOME`. Main
chose a port of shell-quote 1.12.0's string branch, with its MIT notice, in
`example/chord/lib/shell_quote.dart`: the port's own concern, not the
framework's. Its tests pin the pairs the original prints.


## CTUI-29: vendor genai-prices 0.2.3's data and port its calcPrice

The original prices a turn's tokens and finds a model's context window with
@pydantic/genai-prices 0.2.3 (MIT), a pinned data snapshot and its
calcPrice; nothing is fetched. pub.dev has no port of it. tokencost 0.2.10,
the nearest, ports AgentOps' Python tokencost: it prices from litellm's
table, so its costs and context windows differ from the original's, and it
pulls in http, tiktoken, fpdart and money2 for token counting the port does
not need. It was shown not to fit. Main chose to vendor genai-prices.

`example/chord/tool/genai_prices.dart` writes
`example/chord/lib/session/price_data.dart` (generated, do not edit, with
the package's MIT notice) from the copy installed in ../chord's
node_modules, the version the original pins: it refuses any other version,
runs bun to read the package's providers through `waitForUpdate()` and its
unit table from the bundle, and keeps only what the port's pricing reads
(provider and model matches, fallbacks, prices with their date and time
constraints, context windows). Price variants are left out, as only a
price context reaches them and the original passes none.
`example/chord/lib/session/prices.dart` ports calcPrice for a model id
alone: provider and model matching, dated model ids, fallback providers,
constraints, the unit hierarchy, tiers and the leaf counts. Its tests
compare 90 prices and 18 models' context windows with what the original computed
for the same models and tokens, probed with bun in ../chord on the date the
probe records (`example/chord/test/fixtures/prices/original_probe.json`).


## CTUI-29: format report figures with package:intl, codes apart from amounts

`/cost` and `/context` write numbers, dates and costs as the original's
JavaScript Intl does: thousands grouped (`2,000`), an older record's day as
`Oct 12`, a cost in a known currency by its sign (`€3.00`). The port uses
package:intl 0.20.3 (`NumberFormat('#,##0', 'en_US')`, `DateFormat('MMM d',
'en_US')`, `NumberFormat.simpleCurrency`), maintained by the Dart team and
working under `dart compile exe`, rather than its own formatting. Main chose
it with one adjustment: for a three-letter code intl has no sign for, intl
prints the code against the amount (`XYZ3.00`), where JS Intl puts a space
between (`XYZ 3.00`); `formatCost` writes the code, a space and the amount
there, and a test pins it. A currency that is not a three-letter code is the
agent's own word after the amount (`3.00 credits`), as the original's
fallback writes it.


## CTUI-28: -p declines no forms until CTUI-33 brings elicitation

The original's `-p` declines a form an agent asks the person to fill in,
with a stderr line per question (`chord: <agent> asked: … — skipped (no one
to answer under -p)`), and cancels a link; it can, because its client
declares elicitation in `initialize` and routes `elicitation/create` to a
bridge. The port declares no elicitation, so a conforming agent sends it no
form, and its ACP layer answers any `elicitation/create` with `cancel` before
a session hears of it. Main chose to leave the decline and its lines out of
CTUI-28 rather than add the capability for `-p` alone, which every window
session would then advertise without honouring it; CTUI-33 (elicitation
forms) adds the `-p` bridge with the capability. dimcode's one-time notice
(CHD-434, said when its permission option leaves read-only) is left out the
same way: the port carries no notices yet. `skippedLines` is ported and
tested for when the bridge comes.


## CTUI-29: currency signs from CLDR 48, as bun's Intl writes them

Replaces the currency part of "CTUI-29: format report figures with
package:intl, codes apart from amounts". intl's `simpleCurrency` in en_US
writes some currencies with a sign another currency shares: CAD and AUD as
`$`, CNY as `¥`, where the original's JS Intl writes `CA$3.00`, `A$3.00` and
`CN¥3.00`; and the space it puts after a code with no sign is a no-break
space (U+00A0), not the plain space that entry named. Main chose a table of
en-US currency signs pinned to the ICU bun carries, 78.1 with CLDR 48, kept
in the port with the Unicode License V3: `tool/currency_symbols.dart` runs
bun's Intl over every code it knows (307), refuses another ICU, and writes
`example/chord/lib/ui/transcript/currency_symbols.dart` and the probe
`example/chord/test/fixtures/currency/original_probe.json`, which a test
compares `formatCost` with at two and four digits. `formatCost` writes USD as
before, a known code by its sign and intl's en-US grouping (`€1,234.50`), a
well-formed code CLDR does not know by the code and a no-break space
(`XYZ 3.00`, as JS Intl writes it), and anything else as the amount and the
agent's own word (`3.00 credits`). intl stays for the grouping and for
dates.


## CTUI-28: headless one-shot here, `chord acp` as CTUI-56

The original's `chord acp` (`src/acp_agent.ts` with `session/upstream.ts`)
is a multi-session ACP server: list, load, resume, close, queued prompts,
`$/cancel_request`, titles, `auth/status`, capability-gated updates, aliases
and the children, team and monitor extensions. That is a new subsystem of
the ACP layer, not a small feature. Main split it into CTUI-56 for the
architects team; CTUI-28 ports `-p` alone: piped input, `--output-format
text|json`, `--effort`, `--permission-mode`,
`--dangerously-skip-permissions` and the original's exit codes.


## CTUI-29: the slice of settings, usage and cost

Main approved the keys whose features the port has: `agent`,
`offeredAgents`, `agents.<name>.command`, `model`, `effort` and
`permissionMode`, and `copyOnSelect`, which replaces the window's
constructor seed. The window takes `-m`/`--model`, `--effort` and
`--permission-mode` as the original does. Left for the tasks that bring
their features: the keybindings file, the `settings` tool (chord's MCP
server), `offeredAgents` in `/new` completion (no `/new` yet), `chord
agents --json` and `-C`/`--cwd`, and `/cost`'s `This session` table (one
session in the port). Retired sessions' late usage is recorded in the old
record as the original does, with its wait before the old session closes.


## CTUI-29: a required starting value fails nothing yet

`askStarting` reports a refused `required` model or mode, but
`Conversation` does not fail the start on it as the original's does
(`conversation.ts`). Only the original's children and task agents
(`agents_host.ts`) ask for required values; the window and `-p` never do.
It is wired when task agents land.


## CTUI-29: long paths wrap at spaces until CTUI-57

At 80x24 the original breaks a settings warning after a `/` inside a path,
as OpenTUI's word wrap allows; the framework's `Text` breaks only at
spaces, so the port moves the whole path to the next row. The difference
is the framework's, not the settings', and reaches any row with a long
token. Main kept it out of this run and filed CTUI-57 for break
opportunities after `/` and OpenTUI's other break characters.


## CTUI-29: an autonomous cycle's cost joins the last turn until CTUI-58

The original opens a lane for an agent's own cycle (Claude's background
task results, codebuddy's unasked turns) and counts its cost as a row of
its own. The port has no cycle lanes: those updates go to the last turn, so
the session's total is the same and the cycle's cost is added to the
previous turn's figures. Main filed CTUI-58 for cycle lanes, their
transcript lines and their costs.


## CTUI-29: the native smoke fixtures follow the current start

Five `compile` smoke cases already failed on main: the start scripts waited
for `exited.`, which CTUI-52's failure words no longer end a row with, and
the resume fixtures recorded the temporary directory as `/var/...` while
the binary's working directory is `/private/var/...`, so exact directory
matching found no local session. Main chose to fix both fixtures here: the
scripts wait for the current words, and the fixture resolves its directory
with `resolveSymbolicLinksSync`. The product's exact matching is unchanged,
as the original's is.


## CTUI-29: fractional counts round as intl does

`/cost` and `/context` write a count as the original's default
`Intl.NumberFormat('en-US')` does, grouped with up to three fraction digits,
through intl's `NumberFormat('#,##0.###', 'en_US')`. They part only at a tie
past the third digit: ICU rounds the decimal a number prints as, so
1234567.8915 is `1,234,567.892` under bun, where intl rounds the binary
double, which lies just below the tie, to `1,234,567.891`. Main chose to
keep intl's rounding rather than write a decimal rounding of our own: such
counts reach the reports only from agents that report fractional tokens,
and a test pins today's output.


## No code generation for actions

The owner does not want code generation. Keys stay bound at run time through
`Actions`, with descriptions, as they are today; there is no `@Action`
annotation, no `build_runner` step and no analyzer plugin. Conflicts keep
failing when a scope mounts. A keybindings file that moves keys is read at
run time over the same bindings. README's open question on how actions are
generated is closed by this.


## CTUI-57: wrap-ansi is ported into the framework

The original wraps some strings itself with the npm package wrap-ansi
10.0.2 before drawing them (the crash screen, `chord agents`, start hints,
tool headlines and summaries through `wrapLine`, the permission dialog,
hanging picker choices, the resumed header title), and draws the rest
through OpenTUI's word wrap. The two break differently: wrap-ansi breaks
only at spaces and places an overlong word by its own rule. Until U1 the
framework's space-only wrap happened to match wrap-ansi at those sites.

Packages tried on pub.dev: ansi_wrap 0.1.2+2 is unmaintained (last
published 2023-10) and is not wrap-ansi's algorithm; textwrap 2.2.1 ports
Python's textwrap, which breaks after hyphens by default and places long
words differently. Neither reproduces wrap-ansi. Main chose a framework
port: `TextLayout.wrapAnsi` in `lib/src/text/wrap_ansi.dart`, carrying
wrap-ansi's MIT notice, with tests made of pairs probed from wrap-ansi
under bun (docs/design/CTUI-57.md, U1b).


## CTUI-57: text wraps where OpenTUI's word wrap breaks

Supersedes "CTUI-29: long paths wrap at spaces until CTUI-57" and the
long token on CTUI-52's failed-start screen. `Text`'s soft wrap breaks
where OpenTUI's word wrap does: after `/` and its other break characters,
Unicode spaces and CJK, as probed from OpenTUI 0.8.4 and read in its
`utf8.zig` (docs/design/CTUI-57.md). Two more of its rules came along,
since the original draws them and they live in the same function: a word
wider than the row starts a row of its own before it is cut, and a
whitespace run at a break is dropped whole. Code, Diff and TextArea keep
their spaces and their wrap; Markdown paragraphs take the break set only.


## CTUI-57: a combining mark on a space stays with it

wrap-ansi splits at U+0020 before it segments graphemes, so a space that
carries a combining mark is pulled apart: `'abcdef ́'` at 6 is one
row in the original and two in the port. Main chose to keep graphemes
whole, as the rest of the framework does; a test pins the two rows.


## CTUI-57: a tab in a line's indent counts its width

The original's `wrapLine` measures the indent with string-width, which
counts a tab as no cells, and OpenTUI then draws the tab wider, so a
tab-indented row runs past its room. That is a small slip of the
original's: the port counts the tab as the cells it draws, so
`wrapLine('\tabc', 5)` is three rows that fit, where the original's one
row overflows.


## CTUI-57: diff rows wrap by cell until CTUI-60

The original wraps a diff's code rows with `wrapLine`, at spaces, in the
transcript and in the permission dialog; the port draws them through the
framework's `Diff`, which keeps spaces and wraps by cell, and measures
the dialog's height the same way so that both agree. The difference
predates CTUI-57. Main filed CTUI-60 for a wrap-ansi mode on `Diff`, with
the heights kept in agreement.


## CTUI-59: the failed-start screen has no account line

The original's sign-in block opens with the account the agent reported
through `auth_status` (CHD-629). The port has no account state, so its
block reads as the original's does when no account was heard. The rest of
the block, the pin line and the stderr tail with zeroclaw's way on are
the original's, reusing CTUI-28's helpers for `-p`.


## CTUI-58: an agent's own cycle has a lane of its own

Supersedes "CTUI-29: an autonomous cycle's cost joins the last turn until
CTUI-58". As the original's conversation does, a cycle begins on its
start mark, or on work arriving between turns from an agent that starts
cycles of its own (Claude's adapter), and ends on its end mark, a cancel,
or a prompt taking it over. It is recorded as `cycle_started`, replayed,
and costed as a row of its own. The task's "start and result lines" are
what the original draws: the turn's working line runs through the cycle,
and the cycle ends as a turn's ordinary result; there are no lines of a
cycle's own. waits.ts and upstream_turns.ts have no counterpart in the
port, so nothing of theirs was carried.


## CTUI-56: `chord acp` serves the state and steer extensions, not agents or monitors

The original's `initialize` advertises four `_chord` extensions. `agents`
(send, close) and `monitors` (changed, stop) need children and monitors,
which wait for M4. `session/state` and `session/steer` concern main alone,
and the port already steers (CTUI-27). Options: serve the two main-only
extensions now and advertise only them; serve none until M4. Main chose the
first: `initialize` advertises `{"session/state": 1, "session/steer": 1}`,
and `_chord/agents/*` and `_chord/monitors/*` are -32601 until M4 adds them.


## CTUI-56: chord adds no commands of its own until M4 and M5

The original's only `chord acp` commands are `/team` and `/new`, which are
teams and children. Main put them on CTUI-35 (`/new`) and CTUI-37 (`/team`).
So `session/prompt` sends every slash command to the agent as typed, no
`chord/command` reply exists, and an agent that sends no command list gets
none from chord (the original's `commandsIfNone` exists only to show chord's
two). A `commandOf` hook that returns nothing stays as M4's seam.


## CTUI-56: the serving side of ACP is a dispatcher of ours

`json_rpc_2` 4.1.0's `Peer` and `Server` were checked for serving ACP to a
client and shown not to fit: a handler never sees its request's id, there is
no per-request cancellation for `$/cancel_request`, no hook for when an
answer has been written (the shutdown drain and a new session's held
updates need it), it serves batches ACP refuses, and its error words are not
the SDK's. Options: our own dispatcher; `Peer` with workarounds. Main chose
our own, in `rpc.dart`: one core shared by the existing `AgentRequests`
(refactored onto it in the same unit, its tests the guard) and a new
`ClientRequests`. `json_rpc_2`'s `Client` stays for chord's requests to the
client, as CTUI-12 chose for the agent side.


## CTUI-56: ACP params errors carry zod's issues in zod's words

The original's SDK checks each method's params with zod and answers -32602
with zod's issue list as `data`. Options: reproduce that list for the fields
chord reads; the same code and message with shorter data of our own. Main
chose the first, as CTUI-29 did for settings.

Correction, 2026-11-18: the SDK does not send the issue list. It answers
`RequestError.invalidParams(error.format())`: message `Invalid params`,
`data` zod's `format()` tree (`{"_errors": [], "<field>": {"_errors":
["<zod's words>"]}}`). Main chose to send that tree, as the original does;
a test pins it against a probe of the original.


## CTUI-56: the session layer gains what the server needs, in this task

The contract needs four things the port's `Session` and `Conversation` lack:
image and embedded-resource prompt blocks, renames (records are read, never
written), the agent's account for `auth/status`, and client MCP servers
filtered by the transports the agent takes (`servers.ts`'s `serversFor`,
with `chord/held_back`). Options: build them in CTUI-56; split them all into
prerequisite tasks; build these four here and leave settings' and
`.mcp.json` servers out. Main chose the last. They are session-layer units
before the server's, each with the window's tests kept green. Settings' and
`.mcp.json` MCP servers belong to CTUI-34 for the window, `-p` and `chord
acp` together; until then `chord acp` sends the client's servers alone, a
recorded difference from the original.


## CTUI-56: `chord acp` declares plan, compaction and notices toward the agent

The port declares no client capabilities toward an agent (CTUI-12), because
the window cannot draw what they bring. `chord acp` draws nothing; its
client does. Options: declare nothing, like the window; the original's full
set; the original's set without `subagents` and `terminal_output_delta`.
Main chose the last: `chord acp` sessions declare `plan`,
`session.compaction`, elicitation (next entry), and `session.notices` when
the client declared it. `subagents` and terminal deltas wait for M4. The
window and `-p` keep declaring nothing; a record `chord acp` writes may hold
kinds the window omits on replay.

Note, 2026-11-18: the design (section 8) put `capabilities`, `notices` and
the elicitation handler on the session's open options. They live instead on
the injected agent opener, which the host builds per open with the client's
declarations and a handler bound to that entry; the window's opener supplies
none. Main chose this seam, as it saves threading three fields through every
session opener, with no difference on the wire; a test pins that the
window's opener declares nothing and an acp open exactly the client-derived
set.


## CTUI-56: `chord acp` relays forms before CTUI-33

Supersedes, for `chord acp` sessions only, the part of "CTUI-28: -p declines
no forms until CTUI-33 brings elicitation" that cancels every
`elicitation/create`. Options: keep cancelling; declare elicitation (form
and URL) for `chord acp` sessions and relay `elicitation/create` and
`elicitation/complete` to the client; wait for CTUI-33. Main chose to relay
now: the client honours what chord advertises, so CTUI-28's objection
(advertised without being honoured) does not apply. As the original, a
request-scoped form or one naming an unannounced session is cancelled, an
error or unknown action answer is `cancel`, and a form is withdrawn on
`session/cancel` or close. The window keeps cancelling until CTUI-33.


## CTUI-56: plan approvals stay cancelled until CTUI-63

The original turns `cursor/create_plan` and `x.ai/exit_plan_mode` into
`session/request_permission`. The port answers both `cancelled` and has no
plan ask. Options: keep `cancelled` in `chord acp`; build plan asks for
`chord acp` alone. Main chose the first and filed CTUI-63 for plan approvals
in the window and `chord acp`. Until then cursor's and grok's plan modes do
not proceed for a `chord acp` client.


## CTUI-56: `chord acp --nope` is refused as an unknown option

The original's Cliffy reads an unknown flag after `acp` as the agent
argument: `--nope` is an unknown agent, and with `--agent-command` it
silently names the agent. The port's `args` refuses unknown options.
Options: mimic the quirk; refuse with `args`' own line. Main chose the
second, by the rule already applied to OpenTUI quirks: `Could not find an
option named "--nope".`, exit 2, empty stdout, and `--nope --agent-command x`
is refused too. The original's test (exit 2, empty stdout, stderr naming
`"--nope"`) still holds; the port's README states the port's line.


## CTUI-56: a malformed line does not stall reading

The original's SDK waits to write a parse error before reading on, so a
malformed line while stdout is full stops input; its guide lists it as a
limit. Options: reproduce it; not, and say so. Main chose not: the port's
reader queues the error and reads on, and the port's README says so.


## CTUI-56: chord's asks to the client are keyed per session

The port's permission ids are counted per session (`permission-1` in each),
where the original's are UUIDs, so the original's single connection-wide
ask map would let one session's answer or close settle another's. Each
session entry keeps its own asks by local id; the JSON-RPC id of the request
to the client is allocated separately. Main's `requires_action` is "this
entry has an ask open"; `host_fold` comes with M4's children. When chord
withdraws an ask it sends `$/cancel_request` to the client, as the
original's SDK does for an aborted request.


## CTUI-56: answers that order the wire are enqueued, not awaited

A turn's updates go before its answer and later ones after it; a load's past
goes before its answer. A Dart Future's completion runs a microtask later, so
an update enqueued right after completing it would overtake the answer.
`session/prompt`, `new`, `load` and `resume` are deferred handlers, answered
by the host through `respond`/`fail`, which enqueue the line synchronously.
A new session's held updates still wait for the answer's flush, as the
original waits for the write.


## CTUI-56: load replays a raw ACP past, from the record or the agent

The window's `HistoryReplayed` carries transcript actions that merge user
chunks and drop links and unsupported updates, so it cannot feed the
capability gate. `Session` gains a raw past beside that projection: the
record's `prompt` (with `from`), `update`, `renamed` and `left_open` events,
or, for an id chord never recorded, what the agent sends during its own
load; one source per open, never both.


## CTUI-56: no session is admitted once the way out has started

`session/new`, `load` and `resume` check for the way out at their start and
again after every `await` before an agent process starts, as the original
does after reading the place; once it has started they are -32603. An entry
is owned by the close steps from the moment its process starts, so no agent
starts after cleanup has taken its list.


## CTUI-56: settings per directory and shared records, as the original

The launch directory's settings are read once, other `cwd`s on each call,
as `place.ts` does. Two processes may append to one record, as the original
allows; no guarantee is made that their lines never interleave or tear,
since a buffered append is not one atomic write.


## CTUI-56: requests before `initialize` are refused, as the original's SDK

The design did not name it. The original's SDK answers every request other
than `initialize`, before one has been answered successfully, with -32600
`Invalid request: ACP connection must be initialized before '<method>'`,
keeping the id; notifications pass. The lead settled it as the original:
`ClientRequests` does the same, with a test.


## CTUI-56: zod's words come from a checker of ours

Reproducing zod's -32602 data needs zod v4's English words, its union and
intersection merging, and its `format()` tree. Three pub.dev packages were
tried: `zod` 0.0.1 is a seven-line stub; `zard` 1.4.0 and `zodart` 1.7.0
word their issues their own way (`Expected a string value`) and give no
`format()` tree nor zod's union semantics. So `lib/acp/params.dart` is a
small zod-shaped checker of ours, beside the schemas in `agent_app.dart`,
pinned by 55 cases whose expected trees come from probing the original's
schemas under zod 4.6.7.


## CTUI-56: an agent's `initialize` answer is read raw, as the original

A slip of the port, fixed in this task. The original keeps the agent's
`initialize` answer unparsed (the SDK has no response mapper for it) and
reads it with optional chaining and truthiness: `auth.status` and
`sessionCapabilities.title` are taken when truthy, and a value of the wrong
type reads as absent. The port threw on such shapes (`agentCapabilities: 3`
failed the open) and, for a while in this task, took only object markers.
The lead settled it as the original; tests pin truthy and falsy markers and
the wrong-typed shapes opening.


## CTUI-56: a withdrawn ask's request stays pending in `json_rpc_2` until answered

chord's requests to the ACP client go through `json_rpc_2`'s `Client`, which
has no per-request cancellation. When chord withdraws an ask it sends
`$/cancel_request` and settles the ask itself, but the `Client` keeps the
request pending until the client answers that id or the connection closes;
the original's SDK drops it at cancellation. Options: accept that and close
the `Client` on the way out; an outbound sender of ours; feeding the
`Client` a synthetic response. Main chose the first: the retention needs a
client that never answers a withdrawn request and is bounded by its asks. A
late answer is ignored, and tests pin both that and the release on close.


## CTUI-56: `session/cancel` between turns leaves an agent's ask pending

The design had `session/cancel` withdraw open asks; the original's is
`conversation.interrupt()` alone, and an agent's permission or form is
withdrawn only when a turn or cycle is cancelled, so between turns it stays
pending, in the window and in `chord acp` alike. Options: follow the
original; withdraw them, as a difference. Main chose the original: the ACP
client that sends `session/cancel` answers its own pending requests. Close
and the way out still withdraw. A window change made in this task on the
wrong premise, Esc withdrawing a held-back permission, was reverted after
comparison with the original.


## CTUI-56: `chord acp`'s refused startup command has no `chord: ` prefix

The design's CLI table gave the refusal of the launch directory's agent
command as `chord: <refusal>`. The original's `serveAcp` writes the refusal
line bare (`claude not started: agents.claude.command in
.chord/settings.json: ...`), while its window prefixes it. The lead settled
it as the original, following main's rule that the original wins where the
design departs from it without saying so; a test pins the line.


## CTUI-56: records with a counted `usage` line could not be read back

A slip of the port, found in this task: the record worker's action codec had
no `UsageAction`, so reading back any record holding a counted `usage` line
(the window writes one after a turn) failed with `Not a supported historical
action`, breaking a window resume and `chord acp`'s load alike. Fixed in this
task with a test; the original reads records without a worker and has no
such codec.


## CTUI-56: `chord acp` flushes stderr within the drain bound before it exits

Dart's `exit()` drops what an async `stderr` still holds, while the
original's Node writes stderr to pipes and files synchronously, so its last
lines (the connection closed, a crash, the deadline's names) arrive. The
lead settled a flush of stderr bounded by the 500 ms drain, then the exit;
a signal still exits at once. A stderr pipe that is full and unread blocks
chord in the write itself, as it blocks the original; the regression is the
original's, a stderr nobody reads with prompts still answered and EOF exiting
within the bound.


## CTUI-30: the clipboard's image is read through the platform's own tools

The original reads the clipboard's image with `@mariozechner/clipboard`
(clipboard-rs through N-API) and tells an image from its bytes with
`file-type`. For the bytes, `mime` fits: its header lookup gives PNG, JPEG,
GIF and WebP from the bytes alone, the bytes winning over a wrong name, and
it runs under `dart compile exe`. For the clipboard, no maintained pub.dev
package reads an image in a plain Dart program on macOS and Linux:
`super_clipboard`, `pasteboard`, `clipboard`, `imclipboard`,
`image_clipboard`, `flutter_image_clipboard` and `hyper_render_clipboard`
are Flutter plugins; `win32_clipboard` is Windows alone and hands raw
formats; `dart_clipboard` (Rust FFI, 2021) is unmaintained and reads text;
`sdl3` needs libSDL3 installed and SDL's video started, so a compiled chord
would not stand alone. Options taken to main: the platform's tools, our own
FFI bindings, a native clipboard-rs library of our own, or only images a
path names. Main chose the platform's tools, as a terminal service in the
framework: `osascript` asking for the clipboard as `«class PNGf»` on macOS,
`wl-paste` then `xclip` elsewhere on Unix, PowerShell's `Get-Clipboard
-Format Image` on Windows, which is tested only through a fake runner. Where
no tool is found the port says the original's failure note.


## CTUI-32: program status goes to the terminal unwrapped, as OpenTUI writes it

The lead's brief had OSC 7501 go through the tmux passthrough the
notifications use. The original writes it with OpenTUI's `setProgramStatus`,
which never wraps it for a multiplexer, as it writes the title. The lead
settled it as the original: the record is written bare, and a record OpenTUI
would refuse (its id, app, title and message bounds, progress or kind where
the state takes none) throws, as OpenTUI's does.


## CTUI-32: the window declares `session.notices`, and nothing else yet

CTUI-12 left the window declaring no client capabilities, and its note on
this task said this task declares `session.notices`. The window now declares it, as the
original's does, and folds and draws the agent's notices; `plan`,
compaction and the rest wait for the tasks that draw them. The original's
`-p` declares notices too; the port's `-p` does not yet, a difference left
low, for later.


## CTUI-32: keys typed while the agent starts are not kept yet

The original draws the prompt box under the splash while the agent starts
and keeps what is typed there for the window. The port's window, before this
task, draws no prompt box while starting and drops those keys, so the
splash's case of them cannot hold. The lead left it out of this task, and
main filed it as its own task; the splash, its drift, Esc to the window and
the slow hint are the original's.


## CTUI-63: plan approvals are asked in the window and relayed by `chord acp`

Supersedes "CTUI-56: plan approvals stay cancelled until CTUI-63".
`cursor/create_plan` and `x.ai/exit_plan_mode` are put to the person in the
plan box, kept in the session's record with their answers, and, in `chord
acp`, relayed to the client as `session/request_permission`, as the
original does. Asks from nested sessions wait for M4's children.


## CTUI-63: the plan's Note wraps by cells and does not page

The plan box's Note is the framework's `TextArea`, bounded to half the
window as the original bounds it and following its cursor. Two differences
were left, low, for later: it wraps by cells where the original's
`noteLines` wraps at spaces (the text area has no word wrap), and the page
keys do not scroll it apart from the cursor.


## CTUI-31: vim's normal mode is our own reducer, in the framework

The original plays `/vim`'s keys on `@replit/codemirror-vim-core`, which
has no Dart port. pub.dev has no maintained Dart vim engine: searches for
"vim", "vim emulation" and "vi editor keybindings" found `dart_nvim_api`,
a Neovim msgpack-RPC client that drives a real Neovim and needs `nvim`
installed, which the port cannot assume; `flutter_vimium`, vim-style link
navigation for Flutter pages, not an editor; and `xterm3` and
`novident_editor`, a terminal emulator and a rich-text editor with no vim
mode. Main chose our own reducer: `lib/src/foundation/vim.dart`, pure,
over a text area's value, covering the original's `NORMAL_KEYS` and pinned
by porting its `tests/ui/prompt/vim_test.ts`. codemirror-vim's other
commands are left out: visual modes (`v`, `V`, ctrl+v), ex commands (`:`),
search (`/`, `?`, `n`, `N`, `*`, `#`), `G` and `gg`, marks (`m`, `'`,
`` ` ``), macros (`q`, `@`), repeat (`.`), named registers (`"`), redo
(ctrl+r), `%`, and text objects other than words (`s`, `p`, brackets and
quotes).


## CTUI-66: keys typed while the agent starts are kept

Supersedes "CTUI-32: keys typed while the agent starts are not kept yet".
The window draws the prompt box while the agent starts and keeps what is
typed there, as the original does; ctrl+v says `X has not started yet`
until the agent starts or fails. `Starting X…` moves from a row above into
the status line under the box, where the original's `Status` draws it.


## CTUI-31: a key the file binds wins over the window's own keys

In the original, `!` is the bash prefix of the text and backspace an edit,
not bindings, and the keymap is consulted first, so a key the keybindings
file binds does its action there. The port's window handles both as fixed
keys; the lead settled that a file binding takes the key from them, with
no warning, rather than adding wording the original does not have.


## CTUI-31: a list over the prompt takes its keys first

The original's `bindings.ts` says a context that opens over the prompt,
such as `Autocomplete`, takes its keys first, but its `state.ts` checks
`chat:externalEditor` and other Chat actions before the autocomplete
actions, so an `Autocomplete` binding on a key Chat also uses (ctrl+g,
ctrl+v) is silently dead. The lead took this as the original's slip: in
the port, while a completion list or the `?` panel is open, the prompt
yields every key that context binds, and a list's keys act only while the
list is open, as the original's `bindings_test.ts` requires.


## CTUI-31: `agents:close` is read but bound to nothing until M4

The keybindings file accepts `agents:close` in `Agents`, as the original
does, but the port has no agents list or background view until M4, so the
binding has nothing to act on yet.


## CTUI-31: vim fixes two slips of the original

`r` followed by a character of more than one UTF-16 unit (🙂) leaves an
unpaired surrogate in the original; the port replaces one grapheme with
the whole grapheme (`🙂bc`), counts per grapheme. And the original's
`/clear` rebuilds the window's state without vim, so vim mode goes off for
the rest of the run while `editorMode` still says `vim`, against the
guide's "the choice is kept"; the port keeps vim on across `/clear`, the
box back in insert mode with nothing pending and the yank register kept.
Both were the lead's call.


## CTUI-31: the start page reads the keybindings file and the theme

As the original's `main.tsx`, the agent picker and the `--resume` picker
before the window take the keybindings file's keys and the theme setting;
the file is read once and its problems are reported as the window
reports them.


## CTUI-31: what was left, low or for later

Non-Latin layouts (the Russian-layout fallback and kitty's base-layout key)
are CTUI-67. Left low, recorded on the board: shifted punctuation (`#`)
as any key of a multi-key chord does not match, where a single shifted key
does; pending-chord hints omit the prompt's own chords that carry no
action id; a binding whose id alone changes does not notify `KeyHelp`
listeners; the settings writer writes an untouched `1` read as a double as
`1.0`; the prompt box border is drawn dim where the original uses colour
244; the shortcuts panel's order and a few rows differ from the original's
as designer listed; the `/` list offers `/help` where the original has
`/fork`; and with `/help` typed while the agent starts, Enter keeps it as a
draft, where the original runs it.


## CTUI-33: the scope of live output, subagents, forms and compaction

The task ports four of the original's features, in this order:
compaction notices, live terminal output, elicitation forms (with the
`-p` bridge) and nested ACP subagents. Each slice is built end to end
before the next. Subagents means the core only: routing child sessions,
cancelling them with their parent, the draft-shape enrichers, the
transcript fold, the `Agent(<title>)` block and the running tree. Left out:

- the Questions dialog and its question enrichers (CTUI-68);
- the window's plan fold and the id-addressed `plan` capability (CTUI-69);
- `logStep`, which only the background view uses (M4);
- the CHD-434 dimcode notice, since the port has no notices module yet;
- task agents and monitors (M4).

`chord acp` now declares `subagents`, as the window does, which lifts
CTUI-56's deferral to M4. The owner chose all of this.


## CTUI-33: a form's numbers past what Dart and JSON carry exactly

The original reads a form's number as a JavaScript Number, so it sends an
imprecise float for a whole number past 2^53 or a decimal too large to be
finite. The port's `NumberFormItem` refuses such a number instead, with
"Not a whole number", "Not a number" or the validator's own words. A Dart
`int` stops at 64 bits, and JSON cannot carry a non-finite number. This was
the lead's call.

## CTUI-33: a field taller than the form keeps the original's rows

The framework `Form` lays out rows as the original's `formRows` does. When
one field's block is taller than `maxRows`, only the count of fields below
it is drawn. The fix needs a viewport over part of a field's options, which
CTUI-70 holds (low, backlog). This was the lead's call, under the owner's
features-first rule.

## CTUI-33: form values checked by json_schema, the keyword found alone

The original checks a form's values with zod (`z.fromJSONSchema`) and puts
its own words on each finding by the finding's code. Two pub.dev packages
were tried. `json_schema_builder` 0.1.7 reports a structured error type,
but has no `uri` format, accepts a date such as `2026-13-01`, and checks
formats only in its strict mode, so "Not a URL" and "Not a date" could
never show. `json_schema` 5.2.2 (Workiva) checks every rule the forms use,
formats included, and works under `dart compile exe`, but its errors name
the schema that holds the failing rule, not the rule, which only its
English message says. Main chose `json_schema`, pinned at 5.2.2, with the
failing keyword found structurally: the value is checked against the whole
property schema, and, when it fails, against each keyword of it alone
(`{maxLength: 2}`, `{format: uri}`, …), the first that fails giving the
original's words. No message is parsed; a rule with no words of chord's
shows the package's message, as the original shows zod's.

## CTUI-33: a link's host is converted with punycoder

The link box shows the host as the original does, in its IDNA ASCII form
(`xn--bcher-kva.example`). The conversion uses punycoder 0.3.0's
`domainToAscii`. punycode 1.0.0 was also tried: it only encodes and has no
domain helper. One difference is left, recorded at low priority:
punycoder lowercases but does not apply UTS #46 mapping in full (fullwidth
letters, `ß`), which the original's WHATWG URL does.

## CTUI-68: what the Questions dialog leaves out

The port's Questions dialog, its five question enrichers, the timed-out
answer and the asked mark follow the original. Left out, by the lead under
the owner's features-first rule, each recorded on the board at low
priority:

- the shortcuts panel row `tab ← → ↑ ↓ space` "to answer forms", as
  CTUI-33 left it for forms: in the port's panel it overflows at 80x24, and
  space is bound only inside a question box; the box binds its keys
  through `Actions` with descriptions and names them in its hint line;
- a task agent's questions recorded under its own call, since the original
  takes `subagentId` only from task agents, which are M4;
- the asker's parts (`asker.ts`): the box names the launch's agent, or
  `main` between turns, as the port's form and link boxes do, since the
  port has no task agents, children or teams to name yet;
- leaving the box with ↓ for the agents list under the prompt: the reducer
  keeps the original's `leave`, the box ignores it, since the port has no
  such list (its plan box's Note is the same).

Parity edges found in review and left open: `trim()` strips U+0085 where
JavaScript keeps it; an explicit `"chord/questions": null` is filled where
the original keeps it; a schema with an invalid `pattern` still checks its
other fields where the original turns the whole check off.

## CTUI-67: chord's Russian layout table is its own

The original reads a key a Russian layout typed as the US key in its place
through npm's convert-layout 0.11.1 (`ru.toEn`), then Apple's `ё` on the
backslash key. pub.dev has no maintained Dart package that does this:
searches for "keyboard layout convert", "convert-layout", "russian
keyboard layout", "keyboard layout cyrillic", "wrong keyboard layout",
"transliterate keyboard", "qwerty jcuken", "punto" and "layout switcher"
found icon sets, on-screen keyboards (virtual_keyboard_custom_layout,
super_keyboard_layout) and transliteration (nepali_transliteration,
phonetic_typing), none mapping a character to a key. Main chose a table of
our own: `layoutKeys` in `example/chord/lib/ui/shortcuts/bindings.dart`,
convert-layout's 67 non-ASCII entries with its MIT notice and version, and
Apple's `ё`/`Ё`. The framework ships no table, only the `KeyLayoutFallback`
hook. A test runs convert-layout under bun from `../chord` and checks every
entry, skipped with a reason where bun or the checkout is missing.

## CTUI-35: the scope of chord's MCP server and children

The task takes the original's M4 row "chord's MCP server, children,
messages": the server, its seven tools `list_agents`, `list_sessions`,
`spawn_task`, `open_agent`, `send_message`, `close_agent` and
`clear_agent`, long-lived children and task agents, messages, the agents
list, children on resume, the live `@@` roster, and `chord acp`'s
`_chord/agents/*` with `agents: 1`. The original's server has more tools.
Main chose: `/new` both in the window and in `chord acp`, one parser
(`new_args.dart`); `get_budgets` with teams in CTUI-37; the `settings`
tool as CTUI-79; monitors and the background view in CTUI-36; `/fork` in
CTUI-74. The design is `docs/design/CTUI-35.md`.

## CTUI-35: chord's MCP server is mcp_dart behind a listener of ours

The original serves Streamable HTTP on the loopback with the TypeScript
SDK behind its own handler, which checks a bearer token per session launch
and builds one server per MCP session from the caller's role. Three
pub.dev packages were tried, each built with `dart compile exe` and driven
over HTTP: `mcp_dart` 2.4.4 serves per-session transports behind our own
`HttpServer`, gives each session its own tools, and ends calls in flight
and open streams within 2 s on revoke; a 200 s call completed. `dart_mcp`
0.5.2 has no HTTP transport, so all of Streamable HTTP would be ours.
`mcp_server` 3.1.1 owns the listener, lists every tool to every caller,
ties no session to a token, and leaves a call in flight hanging on revoke.
Not tried: `mcp` 0.0.1 (unlisted), `fastmcp` 0.1.14 (not published for a
year), `agentic_mcp`, `mcp_models` (models only), `dart_mcp_server` (an
application). Main agreed to `mcp_dart`, pinned at 2.4.4, behind an
admission layer of ours in `example/chord/lib/server/server.dart`. The
package has no `onsessionclosed`; our layer chains its own hook after
`connect()`. The trial is kept, reproducible, in
`docs/design/evidence/CTUI-35/mcp_trial/`.

## CTUI-35: where mcp_dart answers differently from the original's SDK

The trial sends 46 requests to `mcp_dart` 2.4.4 and to the original's
`@modelcontextprotocol/sdk` 1.32.2; `results/diff.md` lists every
difference. Admission, sessions, revoke and every valid tool answer agree.
Main chose, per group:

- Tool calls, accepted as the package answers them. A tool outside the
  caller's role, or unknown, is a JSON-RPC error `{"code": -32602,
  "message": "Tool 'close_agent' not found"}`, where the original answers
  a result with `isError: true` and `MCP error -32602: Tool close_agent
  not found`. A missing argument reads `Invalid arguments for tool
  'send_message': JsonSchemaValidationException: Required property is
  missing: text (at )`, where the original reads `MCP error -32602: Input
  validation error: Invalid arguments for tool send_message: Invalid
  input: expected string, received undefined at text`; a wrong type
  likewise. Checking names and arguments ourselves before the package was
  the rejected option. Nothing is filed upstream without the owner.
- What an agent reads at start, configured as the original:
  `tools.listChanged: true` in `initialize` and `"$schema":
  "http://json-schema.org/draft-07/schema#"` in each `inputSchema`,
  through the package's configuration, with a test.
- Transport edges, accepted: a JSON-RPC batch refused with 400 where the
  original serves it; other codes and words for a bad
  `MCP-Protocol-Version`, invalid JSON-RPC and parse errors; the request's
  `id` where the original sends `null`; `charset` in content types; JSON
  member order.

## CTUI-35: every ask gets a UUID, as the original's

The port numbered permissions and elicitations per session
(`permission-1`, `elicitation-1`); the original gives each a
`crypto.randomUUID()`. A task's asks are shown and answered in its
parent's view, routed back through a map of ids to tasks, so two tasks
under one parent, or a parent and its task, would collide with numbered
ids. The ids become UUIDs at their source. The parent's map is set when an
ask is relayed and cleared on settlement and on the task's end; a late
answer to an unknown id is ignored.

## CTUI-35: a task's plan is not relayed, and its ask at exit follows the original

The original's `TaskAgent` relays a task's permissions, forms and
questions to the parent, and no plan approval; the port follows. With an
ask open when a task's agent exits, the original's order of withdrawal and
exit is not plain from its code: ship checks it against the original's
fake and follows it, and a box left open there is treated as a small slip
of the original, fixed with a test and logged.

## CTUI-35: the host stays a class; the window has one event path

The original's `createAgentsHost` is a class over mutable maps whose race
fixes (CHD-476, CHD-373) are written against those maps. A reducer for the
host was considered and not taken: it would depart from the original's
shape for no behaviour. The pure parts (`window_agents`, `tasks`, tool
answers, `childEnded`, refusal words) are lifted out and tested directly.
`StartConnection` stops owning a `Conversation` and becomes the host's
opener; one `WindowFold` folds every session's events synchronously in
delivery order, shown or not. Results that land later carry `(key,
launch)` and are dropped when their agent is gone or was cleared, never
applied to the picked agent. The original's window reads an agent's state
with a lag until it next draws; the port's window folds synchronously, as
the original's `chord acp` does, so its state is fresher. Nothing seen
changes; main agreed.

## CTUI-35: `open_agent` and `spawn_task` ignore a cancelled request, as the original

The original passes no MCP request signal to `open_agent` and
`spawn_task`: a cancelled request neither refuses nor stops a child that
is starting. The port follows. Launch invalidation is separate: a caller
whose launch was let go, or whose session changed while the offer was
read, is answered `STALE` before anything starts; a call already in a
handler after revoke answers that its session was cleared or closed.

## CTUI-35: the scroll anchor moves into ScrollController

The window draws one transcript, keyed by the picked session, with that
session's retained `ScrollController`. Keeping every session's subtree
mounted offstage was rejected (CTUI-1 decided against keep-alive, and
hidden transcripts would still measure on every update), as was keeping
per-session item extents outside the viewport (machinery nothing needs
unless the switch is measured slow). The anchor, the item at the top and
the rows into it, moves from `RenderListViewport` into `ScrollController`
as an `@internal` field, and `ListAnchor` into
`lib/src/foundation/scroll_state.dart`, so a controller attached again
after a resize or ctrl+o comes back on the same entry, as the original's
per-session anchors do. A detached step that moves the view drops the
anchor; empty and zero-width layouts behave as before. No public API
changes. A switch costs a first frame, as a resumed session's; unit 33
measures it.

## CTUI-35: the agents list is the port's own

The original's list is rows of wrapped text counted against a line
budget, folding to one row and `… +N more`. `ListView` scrolls by rows of
known height and `Picker` draws numbered choices; neither fits, and a
general line-budget list would have one user. It is ported as
`example/chord/lib/ui/agents/` on `cellWidth` and `TextLayout.wrapAnsi`,
with nothing new in `lib/`. Its rows are not selectable, as the original's.

## CTUI-35: the room is computed before layout, and the plan box shares as Yoga does

The original reaches its footer's steady states with Yoga in two frames
and a latch. The port computes them before layout, in lines, in a pure
`agentsRoom`: the transcript gives way first, then the agents list down to
its floor, then a request's shrinkable part; each box's height arithmetic
is lifted into a pure function the window also calls. The permission body
gives way only after the list, as CHD-464's `givesWay` says. The plan box
has no such gate in the original: its Note and the list shrink together
by their natural heights, the list folding only when its share brings it
to its floor. The framework architect proposed giving the plan the
permission's order; it was not taken, being a departure from the original.
The port computes Yoga's proportional share and checks it against a
capture of the original.

## CTUI-35: the prompt box's named top is drawn by the port

The original draws `╭─ docs ───╮` as a row of its own, because its
framework's border title takes no colour. The port's `Box.title` draws
`╭ docs ───╮` in the border's style. Changing `Box` for one row the
original itself draws by hand was rejected; the port lays a one-line
`Text.rich` over the prompt box's top border in a `Stack`.

## CTUI-35: what waits for CTUI-36, CTUI-74 and CTUI-37

Main chose: until CTUI-36, the shortcuts panel says `↑ ↓ for prompts,
agents` and `x to close an agent`, without the original's `, background`
and `, stop background`, and a task that outlives its turn shows only in
the status line and in its own block, with no summary row under the list.
CTUI-36 restores both. The lead chose to carry only what records already
hold (`team`, `lead`, `forkedFrom`) and the caller's role, and no code
nothing can reach: no fork refusals, team rows or branches, monitor
registry or summary stop. `chord acp` lists `new` now and `team` with
CTUI-37, as CTUI-56 split its commands; main agreed. This replaces
CTUI-56's "chord adds no commands of its own until M4 and M5" for `new`.

## CTUI-35: tests reach no real agent through a closed runtime catalog

The original's fake opens children on `codex` by default
(`CHILD_RUNTIME`), and the port's fake opener runs whatever command it is
given, so a scenario name alone does not keep a real agent out. Tests use
one catalog that maps every runtime they admit to the fake or a scripted
opener and throws on any other name before a process starts, with `HOME`,
`XDG_*` and settings isolated and `CHORD_FAKE_CHILD_RUNTIME=fake` set; a
test checks that asking for `codex` starts nothing. The fake's
`agentmentions` calls `run_team` (CTUI-37) and is replaced by a scripted
roster.

## CTUI-35: the person's close note names the child's current model

When the person closes a child, the original's `closeByPerson` drops the
child and only then looks up its conversation for the current model, so
the lookup always misses: the note names the model asked for at opening,
or none for a child opened on its default. That is a slip; the lookup is
there to name the model the child runs. The port reads the current model
before dropping the child, so `The person closed parser (codex · <model>,
id <id>)` names the model in use, the default one included. The lead
settled it under the rule that small slips of the original are fixed and
logged.

## CTUI-35: `x` on main says how to quit

The design says `x` on main does nothing; the original's `closePicked`
shows `main is the session · ctrl+d quits` instead, and the design does
not list the difference. The lead followed the original.

## CTUI-35: a task's ask at its agent's exit, checked against the original

Run on the original's fake (`taskchild`, its agent killed while its write
waits), the original's task conversation withdraws the ask first, then
reports `disconnected`, then the failed turn; its `TaskAgent` relays the
withdrawal, ends `disconnected` and tells the parent `fake exited`. No box
is left open, so there is no slip of the original to fix. The port
withdrew the ask in the same place but failed the turn before it said the
agent had gone, so the task ended `failed` with `The agent exited.`: a
slip of the port. A session's turn that failed because its agent went now
waits for the agent's exit to be told first, as the original's order is;
`test/session/tasks_fake_test.dart` checks it. The port also took a
subagent's or task's `session_info_update` as its parent's title, which
the original never does (Q200's `tasktitled`); only the session's own now
titles it.

## CTUI-35: a task's asks are withdrawn when the task is forgotten

In the original, `Conversation`'s `#forget(task)` drops the task's foreign
asks without settling them, and the transcript removes an asking box only
on its own settlement, so a task whose turn ends before its agent
withdraws an ask leaves a box in the parent that nothing can answer. The
design names this a small slip to fix and log. The port withdraws those
asks as it forgets the task (permissions as withdrawn, forms and links as
withdrawn elicitations), except while the parent's session is down or
closing.

## CTUI-35: listeners hear a closing session's late usage

CTUI-29 kept a closing session's late `RetiredUsage` from its listeners.
The window's spend now needs it (CTUI-35's closing spend, CHD-373), and
the original's `#emit` tells every event to its listeners with no closing
gate, the quit-time `retired_usage` included. The port now does the same;
the figures still land only in the old session's own record.

## CTUI-35: `chord acp` reads main's state from its own asks

The runtime draft (section 8) reads main's `_chord/session/state` from the
host fold. In the port, main's own forms go to the client directly and
never enter the fold, so the fold alone would miss `requires_action` while
one of main's forms waits. The lead kept CTUI-56's source, main's own asks
out with the client, beside the fold for children, whose asks never touch
main's state. What goes on the wire is the original's; tests hold both
cases.

## CTUI-35: the switch hitch is accepted

Main chose, on the switch frame measured above: the hitch of a switch to a
long session is accepted, as CTUI-1 accepted it for resize and resume.
The fallback, per-session extents kept outside the viewport, is CTUI-80 in
the backlog.

## CTUI-36: monitor counts through intl, lists by hand

The original formats monitor counts with `toLocaleString('en-US')` and
names lists with `Intl.ListFormat('en-GB')`. Counts use package:intl's
en-US decimal pattern, as CTUI-29's report figures do. intl 0.20.3 has no
list formatter, so `a, b and c` stays a small function, as CTUI-35's
`_andList` in the agents host.

## CTUI-36: a shell that fails exec after the launcher starts it

The original refuses `monitor` at once when the shell does not start. The
port refuses a missing shell and a missing directory the same way, but the
group launcher (`lib/platform/group_exec.dart`) frames only a failure and
reports `ok` before `execv`, so a shell binary that resolves and then
fails to exec is seen only after the monitor has started. The lead chose
to let such a monitor end at once with the launcher's 127 or 126, so its
end sentence reads `(command not found)` or `(not executable)`, over a
second success channel in every group spawn or a timed wait. A command
that fails inside the shell is the shell's own 126 or 127 in both.

## CTUI-36: Enter in a background detail goes to the entry's top

The original scrolls the owner's transcript so the call's own box is the
top line, found inside its entry by OpenTUI's per-box ids. The port's
transcript knows rows only per entry, so Enter puts the top of the entry
holding the call on the top line: exact for a monitor's call and a lone
task block, the group's first row for a task further down a group of
tasks. Calls inside an adapter subagent's work come with CTUI-83. Row
targets inside an entry are CTUI-85 in the backlog.

## CTUI-79: the settings tool's home and save errors

The original shortens paths in the tool's answers with `os.homedir()`,
which reads the password database when `HOME` is unset. The port follows
its own `configHome`: no `HOME`, or an empty one, means no home to
shorten, and paths show as they are; the user's file then exists only
through `XDG_CONFIG_HOME`. A save that fails answers with dart:io's OS
error text, the home shortened as the original shortens it; Node's
`EACCES`-style wording is not available from Dart.

## CTUI-79: teamSelection is checked with settings, ahead of teams

The tool reads only what the settings check passed, and the original
checks `teamSelection` strictly and merges its layers deeply. The port's
settings check and merge now cover `teamSelection` as the original's do,
on the parser CTUI-29 chose; budgets and team selection stay with CTUI-37.

## CTUI-37: team files read with `yaml` 3.1.4, our own check

The original reads frontmatter through vfile-matter and npm `yaml` 2.9.1
(not `@std/yaml`, as M5-teams.md says). `package:yaml` 3.1.4, already in
the lock, read every trial input to the same data, the repository's two
team files included, and becomes a direct dependency of the port. The
team check is our own in zod's words and order, as CTUI-29 settled for
settings; the test reads the original's problem table.

## CTUI-37: team files written by our own emitter

No Dart writer matches npm `yaml` 2.9.1's `stringify`, which the original
writes team files with (plain scalars, its quoting, `|` blocks with
chomping and indentation indicators, folding at 80 columns). Tried and
shown not to fit: `yaml_writer` 2.1.0 loses data (leading spaces, `|+`
written as `|`); `yaml_edit` 2.2.4 reads back the same in both programs
but writes every multi-line string as one double-quoted line with `\n`,
in either style setting. People read and edit team files, so multi-line
instructions must stay block scalars. The owner chose our own emitter,
`example/chord/lib/yaml_stringify.dart`, byte-identical to npm `yaml` for
what chord writes, tested on fixtures recorded from npm `yaml` and live
against it under bun where present.

## CTUI-37: Claude's usage read spoken from Dart, with no worker

The original runs the TypeScript Agent SDK's experimental usage getter in
a worker re-exec of its own binary. Dart has no Agent SDK. Recorded
against a fake executable (no real `claude`, no network): the getter is
two stream-json control requests (`initialize`, then `get_usage` with
`skip_behaviors`) on fixed argv and env, which the original's own fixture
provider speaks. Options were: speak them from Dart with no worker; keep
the re-exec for parity; run the SDK through a JS runtime; report Claude
unavailable. The owner chose the first: `claude` is spawned in its own
process group, the original's failure words are kept and its three
worker-only words never produced, and the 256 KiB bound is on `claude`'s
stdout in total where the original bounds the worker's printed result.

## CTUI-37: Codex's app-server answers through an adapter

`json_rpc_2` 4.1.0's client drops every response lacking
`"jsonrpc": "2.0"`, and Codex's app-server never sends it. Options were a
channel adapter, a sequential reader of our own, or Codex unavailable.
The owner chose the adapter: it adds the member to what Codex sends and
strips it from what chord sends, and `json_rpc_2` keeps ids, timeouts and
stream end.

## CTUI-37: a team file's YAML error and the native check

A frontmatter that does not parse says `the frontmatter is not valid YAML
(…)` with Dart `yaml`'s message inside (`Duplicate mapping key.` where
npm yaml says `Map keys must be unique`); a test pins one. The resource
executable's Mach-O/ELF check is `file-type` 22.3.0's two rules in about
twelve lines of our own: `file_magic_number` 2.1.0 and `file_signature`
1.0.1 need Flutter, `file_type_plus` 1.1.0 and `mime` know neither
format. The owner accepted both.

## CTUI-37: cliffy's rows in a port-local helper, graphemes whole

The proposal table and `/team show`'s running table are printed by
`@cliffy/table` 1.3.1, whose wrapping matches neither of the framework's
wrappers. A generic table in `lib/` was rejected (one library's rule, two
chord callers, as CTUI-35 judged the agents list); the port gets
`ui/teams/cliffy_row.dart` with cliffy's word, span and padding rules.
Cliffy cuts overlong words by code point and counts widths per code point
(a ZWJ emoji is 4 and can be cut after its joiner). The owner chose
graphemes whole with the framework's widths, as in CTUI-57: the nineteen
cases recorded from cliffy under bun stay in the test, the differing ones
(ZWJ sequences, combining marks at a cut) pinned with the port's lines.

## CTUI-37: the tables' column widths use `cellWidth`

The original measures the two tables' column widths with string-width
8.3.0. The port uses the framework's `cellWidth`, as every other port of
a string-width call does; they differ on about 7,100 lone code points
(mostly lone marks, and symbols such as the trigrams from U+2630), so a
team string holding one can wrap a cell differently. Porting
string-width's data for two tables was rejected as polish; a test pins
one differing case.

## CTUI-37: a wide character in a one-cell column pads by zero

Cliffy takes at least one code point even when it is wider than its
column, then pads by a negative count and throws `RangeError`, so the
original's proposal row fails to draw (reachable after ctrl+o in a window
about 30 columns wide with a wide model name). The original's slip,
fixed: the port pads by `max(0, …)` and the row is one cell wider; a test
pins the line.

## CTUI-37: the proposal's unreachable folding is not ported

Since CHD-422 the original draws a proposal's instructions, body and
change diff whole; `bodyLines`, `changeRows` and `bodyChange`'s folded
branch are exported and tested but nothing draws them. Following
CTUI-35's "no code nothing can reach", they are not ported; their tests
are left out with them. `proposalBody` is ported, as `/team show` folds
through it.

## CTUI-37: selected-run receipts are appended to the captured record

The original appends each receipt update to the record captured when the
run was admitted (`captureServed`), so a late confirmation or cleanup
warning after `/clear`, resume or close reaches the right record, and a
refused attempt with no prompt keeps its record. The port ports that
capture API and appends; replay keeps the latest update per run id. A
rewrite of the recorded call, which the runtime draft first proposed, was
rejected after review.

## CTUI-37: a team closes concurrently

Closing a lead starts every member's close and then the lead's at once,
joined later with one aggregate error, as `agents_host.ts` does. Awaiting
members before the lead, first proposed, was rejected after review: the
ladders would run in series and the window's close would no longer be
bounded by its longest single close.

## CTUI-37: `--fake` forces fixture resources

The original's dev tools force fixture resource readers with `--fake`.
The port defines `CHORD_RESOURCE_FIXTURE` at compile time from
`tool/dev.dart --fake`, which also takes a staged working directory and
isolated state and config for captures; a test proves that route never
resolves an official reader. It is the first unit, as every capture runs
through it.

## CTUI-37: rendered Markdown lines are public in the framework

The design said nothing new goes into `lib/` for teams. `/team show`
folds a team's body to a preview with a `+N lines` count, and the
original builds both from its Markdown renderer's rendered blocks
(`Teams.tsx` through `proposalBody`). The framework exposed only the
`Markdown` widget, so the port's first build split blocks with its own
expressions, which differ on valid bodies (a fence with a blank line
inside, `__` in inline code). The owner chose a small public call in
`lib/` over the existing parser and layout, giving rendered lines per
block at a width and theme, with tests of its own: any app that folds
Markdown needs it. The port takes the preview and the count from it; the
block splitter is dropped. Laying out the widget and clipping its rows,
and keeping the approximation as a recorded difference, were the
rejected options.

## CTUI-101: dimcode's notice waits while the shortcuts help is open

The original's `noticeShown` does not look at the shortcuts help, so with
help open when dimcode's notice comes due it draws both: help in the
completion slot and the notice among the framed pickers. The port's help
panel floats at the same anchor as the framed pickers, where the two would
overlap. The owner chose that the notice waits while help is open and shows
once help closes; it stays due meanwhile, so nothing is lost. Stacking them
as the original does needs the help panel anchored apart, and is left for a
backlog task. Letting the notice take precedence over help was the other
option rejected.

## CTUI-80: item extents live on the ScrollController

A switch to a long session cost one measurement of every entry (CTUI-35's
switch frame). The heights now live on the list's `ScrollController`, as
an `@internal` field beside the anchor, so a session's retained controller
brings them back when a new viewport attaches; no public API changes.
Reuse goes only through `itemVersion`: the mount checks every kept height
against its item's version, a list without `itemVersion` still drops them
on every rebuild, a new width drops them all, and the exact-height
builder keeps its own path. Under `dart compile exe`, two sessions of
10 000 entries, 40 round trips, on the same busy machine back to back: a
switch to the following session went from 425.50 ms median (452.52 ms at
most) to 0.36 ms (0.51), to the scrolled-back one from 433.63 ms (451.56)
to 0.38 ms (0.60), a round trip from 862.01 ms to 0.75 ms. The scrolled-
back session still lands on entry 5 000 in 40 of 40. A switch back after
a resize to 80x24 still measures every entry (456.67 ms before, 448.49 ms
after), as a new width must; first frames, resizes and streaming are
unchanged. Since kept heights now outlive the viewport, the port's
transcript version gained the three inputs its rows were drawn from but
it left out: `chordServer` and `agent` for every entry, and `windowRows`
for team entries only, so a resize that keeps the width does not
re-measure every entry. Keeping every session's subtree mounted offstage
stays rejected, as CTUI-35 settled.

## CTUI-61: a fake closed to exit 0 gets the original's close bound

`fake_agent_test`'s "a close ends the agent with code 0" exited 143 once
under the whole port suite. Nothing else signalled the agent: the stop
ladder sends SIGTERM when the agent has not exited within the bound's
`exit` after stdin ends, and the port's harness gave every fake test the
100 ms of the original's `tests/acp/process_test.ts`, which exists to keep
wedged-agent tests quick. The original asserts a clean close in
`tests/acp/connection_test.ts` under `exitMs` 300. The lead settled that
the assertions that a close exits 0 take the original's 300 ms close
bound, and the wedged-agent tests keep 100 ms; this is the original's
bound restored, not a timeout raised to hide a race. A fake held stopped
across the close exits 143 under 100 ms and 0 under 300 ms; 20 runs under
eight `yes` processes passed. The whole-suite failure itself was not
reproduced. Chord's own 2 s default was the other bound considered.

## CTUI-73: a hung-up terminal leaves the exit to SIGHUP

When the pty closed, two chains raced on the port's leave: the SIGHUP
owner (leave, then die by the signal) and runApp (input ended, the bounded
flush timed out on the dead output, then its own exit), so under load the
process could exit 1 or 255 instead of dying by SIGHUP. On a
`StdioTerminal` that hung up (its own tty input ended and the output flush
then failed or timed out), the flush failure is no longer reported, and
runApp no longer ends the process ahead of SIGHUP: with `handleSignals` it
re-raises SIGHUP itself; without it, it waits up to 2 s for the embedder's
handler before its usual exit, so it never hangs. Every other runApp exit,
and the reported bounded flush for supplied or non-tty input, are
unchanged. The check is package-internal, so no public API changed.
Swallowing the timeout alone was rejected: it turns exit 1 into exit 0.

## CTUI-71: reply code blocks are drawn as the original's

This supersedes "CTUI-4: code blocks in Markdown wrap, unlike chord's" for
code blocks in replies. That entry rested on chord's code boxes cutting a
long line; the original now wraps them, by character (OpenTUI's
`wrapMode: 'char'` in `Reply.tsx`), with no continuation mark. The
owner, through main, chose to match it exactly: the code inset one cell,
the box as wide as the original's, the title `┌─ <lang> `, rows wrapped
by character as the original's and no `↪`. Code shown outside
replies (the `Code` widget, diffs) keeps its own behaviour unless the
original differs there too.

## CTUI-75: an MCP server's URL is checked over `Uri`, not by a WHATWG parser

The original checks a remote server's `url` with zod's `url()` and an
http(s) protocol: trimmed, `http://` or `https://` written out, parsed by
the WHATWG URL parser, and sent on without tabs or line breaks. No
maintained WHATWG URL parser exists on pub.dev: searches for "whatwg",
"url parser" and "url standard" found none, `whatwg_url`, `ada_url` and
`url_parser` do not exist, `url` is discontinued and Dart 2 only, and
`uri` builds URI templates over `Uri`. So `example/chord/lib/mcp.dart`
parses with `Uri` and refuses what `Uri` takes that WHATWG refuses: a port
above 65535, a host whose last label is a number but is not an IPv4
address WHATWG takes, and a host holding a forbidden domain code point,
also once percent-decoded. A label IDNA rejects, such as `xn--a`, is the
one difference kept on purpose: refusing it would need an IDNA and
punycode checker of our own. The owner, through main, chose this check.

## CTUI-114: a kept future is kept as its outcome

A future made in one error zone that fails delivers its error to that
zone, so an await on it from another zone never resumes. chord's leaves
run in more than one zone (main's, `runApp`'s, the ACP server's), and
several closes were memoised as futures and awaited later from another
zone: a failed agent close left chord alive after SIGHUP, crashed the ACP
leave, or held it to its 15 s deadline. `runApp` itself awaited its
guarded body from outside that body's zone, so a terminal that could not
enter, or a first frame that could not be written, hung it for good.
`runApp` now completes in the caller's zone, and the port keeps every
such future through `example/chord/lib/kept.dart`'s `Kept<T>`, built on
package:async's `Result.capture` and `Result.release` (async is now a
direct dependency of the port): a waiter in the zone that made it gets
the original future, so identity holds; any other zone gets the released
outcome. Closes that cannot fail (monitor ends, the terminal's leave,
shell commands) are kept the same way for uniformity and unit-tested
only. To prove the leaves on a compiled binary, the compile-time define
`CHORD_AGENT_CLOSE_FAILS` (off by default, compiled out of every other
build) makes an agent's close fail after the agent has really stopped;
only `example/chord/test/leave_zones_compile_test.dart` builds with it.

## CTUI-105: the shortcuts help and dimcode's notice are drawn together

This supersedes "CTUI-101: dimcode's notice waits while the shortcuts
help is open". As the original does, the two are drawn at once: the
notice on top, the help below it taking the rest of the room. The
framework's overlay links targets only in the page layer (CTUI-2), so a
notice cannot follow a target inside the help's layer; rather than
amending CTUI-2, while both are open the notice's layer draws both
panels stacked at the help's anchor and the help's own layer stands
down. The notice's picker passes the page and scroll keys through to the
help, so the help still scrolls; its own choices keep their keys, and
Esc closes the help first, as in the original.

## CTUI-70: a form block taller than `maxRows` keeps the focus in view

The original's `formRows` ends the view at a block that does not fit, so
an open list longer than the limit hides the focused field. The owner,
through main, asked for the fix: `docs/design/CTUI-70.md` replaces only
the scrolling paragraph of CTUI-33 §1 with a bounded view of the open
list's options, and where every block fits the rows are the original's.

## CTUI-94: team proposal rows stay unselectable

The task asked for the `propose_team` proposal rows to select, on the
word of a board comment. The original's source does not: `Proposal`
(src/ui/transcript/tools/Tool.tsx) draws them all with `FILL`, which
`src/ui/theme/text.ts` makes unselectable. The port follows the source;
the expanded instructions of a member's first prompt do select, their
header does not, as `TeamPartLine` draws them.

## CTUI-97: the teams picker's reset after a tiny resize is the original's

After a resize through a window too small for the list, the original's
`/team` picker remounts its list on the first row while the hint keeps
the row it had (src/ui/pickers/Pickers.tsx). Captures of both at 120x40
and 80x24 (`docs/design/evidence/CTUI-97/`) show the port doing the same,
and a window test pins it; the task was closed as the original's slip.

## CTUI-111: our own Levenshtein for chord agents' nearest option

`chord agents` refuses an unknown option with Cliffy's nearest-option
line, which @std/text's `closestString` picks through its
`levenshteinDistance` over code points (`[...string]`). The maintained
packages on pub.dev were tried: `edit_distance`, `levenshtein`,
`dart_levenshtein` and `woozy_search` are Dart 2 only,
`string_similarity` is Dice's coefficient, `text_similarity` an
automaton, `fuzzywuzzy` ratios. `did_you_mean` 1.0.1 picks the first
nearest as the original does, but counts UTF-16 units: `chord agents
--d😀` suggests `-h` in the original (both `-h` and `--cwd` are three
code points away, `-h` first) and `--cwd` with the package (four units
from `-h`). The owner, through main, chose our own distance over code
points, `example/chord/lib/closest_string.dart`, matching @std/text's
with Cliffy's ranking: case ignored, the first of equals, no limit.

## CTUI-126: the expect driver's reuse guard checks exact start times

The teardown that reaps what an expect driver spawned compared start
times at one-second resolution, so a process given a recorded PID within
the same second passed. The lead chose a per-platform check, with no
package, over keeping the limit documented: on macOS the spawn hook
records microseconds and teardown reads the process's own microsecond
start time through dart:ffi (sysctl KERN_PROC_PID), killing only if it
started no later than recorded; on Linux the hook records
`/proc/<pid>/stat` start ticks and teardown kills only on equality. What
stays open on macOS is the window between fork and the record, and a
wall clock stepped between spawn and teardown. The Linux branch's test
runs on Linux only.

## CTUI-102: chord upgrade, channels and three distributions, designed in the port

`chord upgrade`, release channels and the npm, Homebrew and GitHub
Releases distributions (the owner's decision of 2026-11-22) are designed in
`docs/design/CTUI-102.md`, units U1 to U9 on CTUI-130 to CTUI-138. Options
considered for where the code sits: a distribution package in `lib/`, or
the port. Chosen: the port, `example/chord/lib/` for the command and
`example/chord/tool/` for the release; nothing in `lib/`, which knows
nothing of chord, and no other program here has a version to upgrade.
The owner's questions are Q358 to Q373, each on the task it blocks.

## CTUI-102: pub_semver orders, but does not validate as npm semver

Packages tried for the original's `semver` (`valid`, `prerelease`,
`validRange`, `gt`, `inc`): pub_semver 2.2.1 (pure Dart, builds under
`dart compile exe`) orders pre-releases exactly as semver on every pair
tried, and differs on validation in twelve measured ways: it takes
`1.0.0-next.01`, leading zeros, components above 2^53−1 and versions over
256 characters, refuses the `v` and whitespace semver normalises, keeps
and orders build metadata, and has no npm range check or pre-release
increment; its `VersionConstraint.parse` takes `any` and refuses `x`. On
pub.dev, `semver` 0.2.1 (2015) and `semver_parser` 0.2.0 are Dart 1,
`version` 3.0.2 is Dart 2 only, `version_manipulation` extends pub_semver
without validation, `app_version_compare` compares only. Within the channel
alphabet npm's `validRange` accepts exactly `^v*(x|0|[1-9][0-9]{0,15})$`
up to 9007199254740990, evaluated exhaustively. Whether the port writes
its own semver grammar beside pub_semver, guards pub_semver, or accepts
the differences is the owner's (Q358).

## CTUI-102: Dart AOT builds, measured, and the macOS entitlement

Dart 3.13.5 on an arm64 Mac builds darwin-arm64 (`minos 14.0`) and
cross-compiles linux-x64 and linux-arm64, and refuses darwin-x64; how the
Intel binary is built is the owner's (Q362). Under the hardened runtime a
Dart AOT binary signed with the original's only entitlement,
`com.apple.security.cs.allow-jit`, is SIGKILLed; with
`com.apple.security.cs.allow-unsigned-executable-memory` it runs. The
port's entitlements file carries the latter, and a `compile`-tag test
signs ad hoc and runs the binary so the kill cannot return unseen.
Notarisation of a Dart binary stays unproven until the owner's first
submission.

## CTUI-102: one archive contract for every distribution

Options: versioned names (`chord-<version>-<os>-<cpu>.tar.gz`) or not.
Chosen: `chord-<os>-<cpu>.tar.gz` with `chord`, `LICENSE` and `NOTICES` at
the top, `SHA256SUMS` beside in sha256sum's format, tag `v<version>`,
draft, `--prerelease` exactly when the version has a channel; the tag
carries the version, and one name per target serves the shim, the
archives, the formula and the upgrade's hints. Archives and npm packages
are made only from signed and notarised darwin binaries and kind-checked
linux ones. NOTICES (Dart SDK, every compiled pub package, the
repository's retained credits) are required, not optional, as the binary
compiles that code in.

## CTUI-102: the release keeps branch and npm tag apart, and teams never run it

A stable version publishes from `main` with no `--tag`, so npm's `latest`
moves; a channel's from the branch named after it with `--tag <channel>`,
as `scripts/dev/release/publish.ts`. The original's `--dry-run`
authenticates npm, reads the registry and submits to Apple, so it is the
owner's alone; teams check every stage through a recording runner, CI is
check-only with read permissions and an allow-listed runner, and no
release workflow is written before the owner says where a release runs
(Q363).

## CTUI-102: chord upgrade -l does not die on a failed read

In the original, `-l` runs as an option action outside the action's error
handling, so a failed registry read or a channel without a tag escapes
`main.tsx`'s catch and dies with an uncaught error and a stack. A slip of
the original: the port prints the same registry message on stderr and
exits 1, with a test. Two deliberate departures (no stack under `-v`, a
sentence for a malformed registry document) are the owner's (Q370).

## CTUI-130: pre-release counters above 2^53−1 order as pub_semver does

The owner chose our own `node_semver.dart` for validation and pub_semver for
ordering (Q358). npm's semver compares numeric pre-release identifiers as
JavaScript numbers, so above 2^53−1 two different counters compare equal
(`1.0.0-next.9007199254740992` and `…0993`); pub_semver compares them
exactly, and beyond Dart's int range as strings. Options: guard the
comparison to round as JavaScript does, or accept the difference. Chosen by
the lead: accept it, pinned by a test as a known difference. A release
counter starts at 0 and goes up by one, so no release reaches it.

## CTUI-134: the formula's desc in Homebrew's form

The design gave the formula the original's npm description, "A full-screen
terminal client for ACP coding agents.". `brew style` refuses a desc that
starts with an article or ends with a full stop, and the tap's `brew audit`
would refuse it too. Options: keep the design's text and accept the
offences, or Homebrew's form. Chosen by the owner: "Full-screen terminal
client for ACP coding agents". The npm description keeps the original's.

## CTUI-136: signing and notarisation fail closed where the original does not

Two slips of the original's `scripts/dev/release/` are fixed in the port,
with tests. A notarisation answered Accepted without a submission id does
not fetch its log, so a stale `notarytool-log.json` from an earlier run
could certify the current binary; the port refuses it. The output of
`security find-identity`, `plutil` and `codesign` was trusted even when the
tool exited with a failure; the port refuses a failed status before reading
the output.

## CTUI-138: CI runners after macOS 14's retirement

The design put darwin-arm64 on `macos-14`, whose GitHub Actions images
retired on 2026-11-02. Options: `macos-15` or `macos-26` for arm64, or keep
the retired label. Chosen by the owner: darwin-arm64 on `macos-15`,
darwin-x64 on `macos-15-intel` (Q362's fallback runner), linux on
`ubuntu-24.04` and `ubuntu-24.04-arm`.

## CTUI-137: a resumed release takes the version commit's parent only at it

A slip of the original's `scripts/dev/release/continue.ts`, fixed in the
port with a test. Once the version commit is made, the original accepts the
built origin as that commit or its parent whatever HEAD is, so a branch two
or more commits past it still resumes into publishing and its push carries
unrelated commits. The port takes that exception only while HEAD is the
version commit; otherwise the origin must be HEAD, under the usual rules.

## CTUI-137: preflight refuses failed git queries; the lock stays the original's

A slip of the original's `scripts/dev/release/preflight.ts`, fixed in the
port with a test: the statuses of the local `git tag` and `git rev-parse`
queries were ignored, so a failed query read as an empty answer; the port
refuses a failed status. The release lock was first written as an operating
system lock released by a crash; the lead returned it to the original's
policy, a lock that is never stale and is removed by hand after a crash,
which the original records as the owner's choice (CHD-623).

## CTUI-137: the release tags and drafts in origin, which must be IKatsuba/chord

Releases go to IKatsuba/chord (Q361), whose code the port is to replace.
The original pushes tag `v<version>` to origin and creates the draft in
origin's repository with `gh release create --verify-tag`. Options: run as
the original and refuse unless origin is IKatsuba/chord; have the release
push this tree there first; or draft there against its default branch,
which is not the built commit. Chosen by the owner: as the original, with
preflight refusing any other origin, so a release runs only once the port's
code lives in that repository.

## CTUI-137: the release destination checked where git and gh really send it

A hole of the original, closed in the port with tests. Checking origin's
fetch URL alone leaves two ways around the IKatsuba/chord rule: a separate
push URL on origin redirects `git push`, and `GH_REPO` (or `GH_HOST`)
redirects `gh release view` and `create`. The port's preflight also checks
origin's push URL and refuses when `GH_REPO` names another repository or
`GH_HOST` another host, naming the variable.

## CTUI-131: `chord upgrade` parses as `args` does where Cliffy's accidents differ

The original's Cliffy takes the next word as `--version`'s value even when
it is an option (`--version --help` looks for a version named `--help` and
says it is not found), and checks an invalid value before a repeated flag
(`--force=x --force`). The port's `args` refuses the missing value and the
repeated flag. Options: copy Cliffy by rewriting the words before `args`, or
leave them. Chosen by the owner, through main: leave them, as for `--nope`
and CTUI-13; they are accidents of Cliffy's, not something chord means.

## CTUI-143: a release binary upgrades itself from the GitHub release list

`chord upgrade` on an official, row-less binary (Q366 a) is designed in
`docs/design/CTUI-143.md`, units U1 to U5. Options considered for the
versions: GitHub's `releases/latest`, `releases/tags/v<v>`, the bare
`releases/download` URLs, or the paged release list. Chosen: the list,
read once per run, for `-l`, `latest` and the asset check; downloads by
the constructed `releases/download/v<to>/<asset>` URL, which has no API
quota, so `--force --version` reads no list. `latest` is the highest kept
version of the running channel (stable: not a pre-release and no channel;
channel: a pre-release on that channel, never moving to a stable), not
GitHub's date-based flag. A `latest` below the running version is
installed as cliffy would. The client is the owner's (Q382): `github`
9.26.0 builds under AOT but loses rate-limit answers, throws a `TypeError`
on an error without a content type, and has no `digest` or `immutable`.

## CTUI-143: verification before the swap, and what is the owner's

SHA256SUMS sits beside the archive, so it proves only the absence of
corruption. On darwin the downloaded binary must also pass `/usr/bin/codesign
--verify --strict` against a requirement pinning the Developer ID anchor,
Team ID and identifier of `tool/release/sign.dart` (measured: 0 genuine,
1 tampered, 3 another signer, under half a second), and every binary must
pass a bounded smoke run printing `chord <to>` before the rename. Rejected
as gates: `spctl` and `--check-notarization` (an unstapled Mach-O makes
them online lookups, and chord's download carries no quarantine) and
GitHub attestations (no Dart Sigstore client; the release builds on the
owner's Mac). A signature the GitHub account alone cannot forge, and
immutable releases, change the release and are the owner's (Q381);
`cryptography` 2.9.0, `pinenacl` 0.6.0 and `ed25519_edwards` 0.3.2 were
tried against real minisign 0.12 vectors under AOT and all agree.

## CTUI-143: the tar is read with archive 4.7.1, bounded by inflating first

Packages tried: `archive` 4.7.1, `posix` 6.5.4, the system `tar`. The
callback's `ArchiveFile.isFile` is true for FIFOs and devices, and links
with an empty target are not flagged, so the entry type is taken from the
public `TarDecoder.files.last`, which 4.7.1 appends before the callback:
behaviour, not documentation, and its acceptance is the owner's (Q383;
alternatives: our loop over `TarFile.read`, our own ustar and pax reader,
the system `tar`). Metadata records are capped per record by the package
but not counted, so the archive is inflated first with `maxOutputSize`
(260 MiB) into a temporary tar: a matching-sum 1 GiB pax flood stops in
0.4 s at 11.7 MB RSS. Release archives carry a pax header before every
member, so pax must be accepted. `posix` supplies `stat` ownership,
`geteuid`, `chmod` and directory `fsync`, which `dart:io` lacks.

## CTUI-143: the rename is the commit point; no rollback copy, no lock

Options for the swap: write in place, copy over, rename aside then in, or
stage beside the target and `rename(2)`. Chosen: stage beside the real
path (links resolved and kept) and rename. Measured on macOS: an in-place
copy over a running signed binary gets the next exec SIGKILLed; rename
leaves the running process its inode and the signature valid. Every check
runs on the staged file before the rename, so nothing after it needs a
rollback; later cleanup failures are warnings and the outcome stays
installed. A foreign owner (root included: no `chown`) and a directory
writable by others or a foreign group are refused; setuid bits are never
set. Concurrent upgrades: last writer wins, each reporting its own commit;
a lock and a post-rename inode check were rejected (the check cannot tell
who won). No signal handler, as U2, except during the smoke run, whose
child leads its own session; leftovers after a signal are documented, not
swept.

## CTUI-143: GitHub reads use no token and no timer

Options: no token, `GH_TOKEN`/`GITHUB_TOKEN` to the API host only, or a
chord variable. Chosen: none, and no base or host variable is read, so the
environment cannot redirect the upgrade; the repository is public and the
rate-limit message names the reset time. Q367's "as the original, no
timeout" is carried over to GitHub reads and the download; only the smoke
run, a local child, is bounded (30 s over exit and pipe drain, 64 KiB of
output, the group killed).

## CTUI-139: the framework is chord_tui and shares the port's version

The framework's package is renamed from `chorded_tui` to `chord_tui`
(owner, Q374); designs and decisions written before keep the old name as
history. It carries the port's version, one value in
`example/chord/pubspec.yaml`, the root `pubspec.yaml` and
`example/chord/lib/version.dart`, held together by a test and written
together by the release bump into its one version commit (Q375). 0.0.1 is
today's placeholder; the next release goes above 0.71 (Q360). The
repository is github.com/IKatsuba/chord (Q376), and the package is
published later from the owner's personal account (Q377), never by a team.

## CTUI-141: highlighting's published range is 0.9.0 patches only

`dart pub publish --dry-run` warns that a dependency pinned to one exact
version "should allow more than one version", and the published archive
must validate with no warnings. CTUI-5's exact pin of `highlighting`
0.9.0+11.8.0 is therefore superseded for the published range by
`'>=0.9.0+11.8.0 <0.9.1'` (main): only 0.9.0 patches are admitted, which
clears the warning, while both pubspec.lock files still pin
0.9.0+11.8.0, so what chord builds and tests is unchanged. The narrower
range was chosen over `^0.9.0+11.8.0` because only that release has been
checked to draw as chord draws.

## CTUI-139: the app at the root, the framework in packages/chord_tui

The owner chose the layout (option 2): the chord app takes the
repository's root, as the original does, and the framework moves to
`packages/chord_tui/`, as the original keeps `packages/cursor-cloud-acp/`.
The root holds the app's `pubspec.yaml` (name `chord`), `pubspec.lock`,
`bin/`, `lib/`, `test/`, `tool/`, `benchmark/`, `analysis_options.yaml` and
`dart_test.yaml`, with `chord_tui: path: packages/chord_tui`, beside what
belongs to the repository: `docs/`, `.chord/`, `.github/`, AGENTS.md, the
LICENSE and the community files. `packages/chord_tui/` holds everything the
published package is built from: its pubspec and lock, `lib/`, `test/`,
`benchmark/`, the examples, CHANGELOG.md, README.md, its analysis options
(with `public_member_api_docs`), `dart_test.yaml`, `.pubignore`, and a copy
of the LICENSE, since pub reads the licence from the package's own folder.
Files moved with `git mv`, so history follows them. There are two lock
files, not a pub workspace: the framework resolves on its own, as a pub
user's project resolves it, and the app pins what it ships; a workspace
would merge both into one resolution and one lock. Root `dart analyze` and
`dart format` cover both packages, each with its own analysis options;
`dart test` runs per package. The release bump writes the app's pubspec,
lock and `lib/version.dart` and the framework's pubspec, and the release's
NOTICES take the retained notices from both READMEs' Credits, each link
read from its README's folder. Designs and decisions written before keep
the old paths as history.

## CTUI-146: Ubuntu CI, Linux release targets, Darwin built locally

Chosen by the owner through main (Q380): CI runs on `ubuntu-latest` only.
Its release-target checks build linux-x64 natively and cross-compile
linux-arm64; the cross-compiled binary is checked for its kind, not run.
`.github/workflows/ci.yml` replaces `chord.yml`. Darwin builds stay with
the maintainer's local release. The required aggregate `check` (Q379)
passes only when static checks, both sharded suites, both compile tags,
the npm shim test and the Linux release-target checks pass.

## CTUI-147: the Dart fake serves ACP with its own dispatcher

The fake uses `json_rpc_2`'s `Client` for requests of its own and a small
serving dispatcher, as settled for CTUI-56. Incoming requests keep their
ids, and errors use the original ACP SDK's shapes and words. The fake
lives under `test/fixtures/fake_agent/`; ordinary tests and `--fake` need
neither Bun nor the original checkout. Optional parity and original-oracle
tests keep those prerequisites and skip with a reason when unavailable.

## CTUI-147: the fake's team-file reader is the app's

The fake imports no app code except `scenarios/teams.dart`, which imports
`package:chord/teams.dart` to read `--propose-team` files. This follows the
original fake's import of `src/teams`, so proposed teams use the same
parser as the app. The cached kernel snapshot's key includes the app and
framework sources reached by this import, the fake's sources, the lock
file and the SDK, so a parser change rebuilds it.

## CTUI-147: accepted differences in malformed bursts and transport errors

Replies to a burst containing malformed lines may be ordered differently:
the TypeScript SDK's line reader writes parse and invalid-request errors
ahead of queued answers. This stream artefact is not imitated or compared
by parity, which sends one request at a time. Transport failures outside
JSON-RPC keep Dart's wording rather than Node's `fetch failed`.

## CTUI-161: `-p` declares `session.notices`

Closes the remark in "CTUI-32: the window declares `session.notices`, and
nothing else yet" that `-p` did not declare notices. `-p` now declares
`session: {compaction, notices}`, as the original's does, and writes every
agent notice to stderr as `chord: <title>: <description>`, in text and json
alike, so a notice can never reach the reply on stdout.

## CTUI-160: the account reaches `/status` and the sign-in block

Supersedes the account omission in "CTUI-23: only commands with an
available feature are offered" and "CTUI-59: the failed-start screen has
no account line". `/status` shows the original's Account rows after
`Agent:`. The sign-in block opens with the account line, both at start
(the start waits up to 1000 ms for a pending `auth_status`, as the
original's does) and mid-session, when a prompt refused with -32000 puts
the sign-in on the turn's error. A failed turn's sign-in is recorded as
the original's record writes it, `{message, ways}` without the account,
and replay redraws it without the account line.

## CTUI-159: the session variable is held while the terminal is away

The original's `useSessionVar` writes when a record write settles, with no
check that the window is still there. The port drops a settled write once
the window is closing or disposed, as the task asks for nothing written on
exit, signal or crash. While the terminal is lent to the editor, the
latest main session is kept as wanted. On return it is sent if it differs
from what the terminal was last told, so an earlier id is never sent
after a `/clear` or `/resume` made while the editor had the terminal.

## CTUI-162: setting commands typed while starting follow the original

The task asked for `/effort` with no argument, typed while the agent
starts, to open its picker once ready. The original does not do that, and
the task did not list it as a difference, so the port follows the
original. `/model` and `/config` keep their request and open once ready.
`/effort` notes at once that the agent offers no effort. `/effort <id>`
and `/fast` do nothing while starting. Closing drops every kept request;
a failed start keeps them, but no picker ever shows.

Two of the original's slips are fixed. With no model name known yet, the
note reads `<agent> offers no effort.` instead of ending in `for .`. When
both `/model` and `/config` are typed while starting, the original draws
both pickers stacked under the same keys. The port shows one, the one
asked for last.

## CTUI-163: the Note takes no ctrl+a/e

super+left/right move to the start or end of the displayed row in the
prompt and in the question Note editor. ctrl+a/e keep the logical line in
the prompt only, as the original's prompt does. The original's Note is
not given ctrl+a/e, so the port's is not either (docs/design/CTUI-163.md,
amendment). The Note's 80x24 drawing of wrapped rows, which predates this
run, is CTUI-174.

## CTUI-154, CTUI-157, CTUI-158: loaded runs, and the cancel order

A loaded test run counts only if the host stayed awake. The first baseline
of the root suite under load failed 25 cases, 23 of which ended in five
simultaneous waves, each lasting 8 to 15 minutes against 30 s timeouts:
the machine had slept. Loaded runs now go under `caffeinate -dimsu`, and
a run whose cases last far past their timeouts is void, not failed. Run
awake, the same suite at the same load failed only the cases fixed here.

A test's compile is not its runtime. A case that compiled a snapshot
inside its 30 s budget starved under a parallel build; the snapshot is now
built once in setup, under its own compile allowance, and the case keeps
its runtime budget. A real-command case that needs its shell to exit
before a short timeout retries, at most four times and with each try's
timings in its failure, when load kept that case from being set up at
all; it never loosens what it asserts.

On cancel, the connection sends `session/cancel` before it answers the
agent's pending forms and permissions as cancelled. The original's
`acp/connection.ts` answers them first. Under load, the agent read the
answer before the cancel and ended the turn as answered, not cancelled;
a real agent can do the same. ACP orders the cancel first (main's ruling;
the owner may reverse it). Plans keep the original's order: the ruling
names forms and permissions, and plans already end cancelled. The fake
agent keeps forms.ts's behaviour, and parity holds.

## CTUI-164: the prompt keeps the original's reach of OpenTUI's keys

This supersedes the first answer to Q386 ("all inherited editing keys,
selection included, listed in the shortcuts panel"). That answer rested on
the audit's premise that the original's prompt reaches OpenTUI's default
textarea keys. It does not: `src/ui/prompt/prompt.ts` lets only its own
allowlist reach the textarea, and every other key is the window's
(captures in `docs/design/evidence/CTUI-164/`). The owner's second answer
is option A, follow the original:

- The framework's `TextArea` binds OpenTUI's whole default set and has an
  in-editor selection, as a generic editor; an app leaves the keys it does
  not want through `TextArea.editingKeys`.
- The prompt adds the keys the original's prompt does reach and the port
  lacked: super+a selects all, super+z undoes, super+shift+z redoes. It
  loses shift+backspace, which deletes nothing in the original's prompt.
- The question Note and the plan box Note keep the original's reach.
- The shortcuts panel keeps the original's list and adds only the three
  new keys, after "cmd + ← →"; the readline keys stay unlisted, as there.

Settled by the lead, following the original: the editor's selection has no
copy key (in the original, super+a then ctrl+c clears the draft); ctrl+u and
ctrl+k ignore the selection as OpenTUI's do, so it goes with the text a
deletion takes and stays when nothing is deleted. The original's line-edge
moves are taken as the port's slips and fixed in the framework: ctrl+a at a
line's start goes to the previous line's end, ctrl+e at a line's end to the
next line's start, and ctrl+u at a line's start joins the lines.

## CTUI-176: the record scan finds lines and needles with byte_search

The full record scan (`readRecords`) now reads bytes and decodes only the
lines a summary reads. Testing each line's type and its `"run_team"` or
`"session_info_update"` needle needs a byte substring search, which the SDK
does not have. Measured AOT with `benchmark/record_scan.dart` on the same
generated set (2003 records, 3.88 GB), median of three:

- the port before: 26.1 s;
- the original's `readRecords` under bun: 6858 ms;
- bytes with the `byte_search` package: 4192 ms;
- SDK only (a byte loop for line ends, prefixes compared byte by byte,
  matched `served` and `update` lines decoded for `String.contains`):
  25116 ms. Update lines are most of a record's bytes, so decoding them to
  search loses nearly all the gain. A search of our own was ruled out.

`byte_search` 0.1.0 is taken (main's ruling) though it has a single release
and little use: its licence is BSD and it has no dependencies. It is pinned
exactly in the root `pubspec.yaml`, never in `packages/chord_tui`, and only
`lib/session/sessions.dart` imports it (`BytePattern`, `ByteSet`,
`startsWithBytes`, `indexOfAnyByte`), so swapping it touches one file.

## CTUI-176: chord prints its own record id to resume with

A departure from the original, decided by the owner. The original prints
the agent's session id in the quit line ("Resume this session with: chord
<agent> --resume <id>") and in the refusal to open a session from another
directory. The port prints chord's own record id there: the record file's
name without `.jsonl`. The agent's session id stays in what scripts read:
headless `--output-format json`'s `session_id`, the terminal's session user
variable, and ACP.

`chord --resume <id>` first looks for `records/<id>.jsonl`. When it is a
readable record with a session header, that record's session is resumed,
with or without a prompt in it (the lead's ruling: a quit line can follow
a resumed session with no new prompt), refused for another agent as
`sessionById` refuses. Otherwise (no such file, an unreadable one, no
session header, or an id
that is not a plain file name: empty, holding a separator or `..`) the id
is looked up as an agent's session id from the records' first lines, so
the original's ids, the agents' and `w-…` ids keep working. ACP's
`session/load` and `session/resume` take only the agent's session id.
`--continue` is unchanged.

## CTUI-150: `--chord-group-exec` is a contract between versions

A running chord starts every agent through `Platform.resolvedExecutable
--chord-group-exec` (`lib/platform/process.dart`, `defaultLauncher`). After
an upgrade by npm or Homebrew that path names the new binary, so a window of
the old version launches its agents through the new version's launcher. The
call is therefore an interface between versions, and it is kept fixed
rather than reached through the running inode:

- `bin/chord.dart` dispatches the flag before anything else of chord runs,
  when it is the first argument.
- The argv is `<executable> --chord-group-exec <nonce> <absolute program
  path> -- <argv0> <args…>` (a JIT run puts `--packages=<config>
  <group_exec.dart>` before the flag). The nonce is lower-case hex; the
  launcher accepts `^[0-9a-f]+$`, a path starting with `/`, `--` at index 3
  and at least `argv0`.
- The launcher restores SIGPIPE, calls `setsid`, writes
  `chord-exec <nonce> ok\n` on fd 2 and `execv`s the program. A failure is
  `chord-exec <nonce> fail setsid <errno>\n` (exit 126) or, after `ok`,
  `chord-exec <nonce> fail exec <errno>\n` (127 for ENOENT, else 126). A
  malformed call prints `chord: malformed --chord-group-exec call\n` and
  exits 126. The parent reads exactly these frames off the front of stderr
  and passes the rest through.

`test/platform/group_exec_contract_test.dart` pins all of it. Changing any
part needs a new flag beside the old one, kept for as long as an older
window may still be running.

## CTUI-155: chord_tui's SDK floor is Dart 3.11.0

`packages/chord_tui/pubspec.yaml` declared `sdk: ^3.9.0`, but no Dart 3.9
could resolve it: `test` 1.33.0 and `test_api` 0.7.15 need `^3.11.0`,
`matcher` 0.12.20 needs `^3.10.0`, `dartdiff` 1.0.0 needs `^3.9.2`. pana
checks only the latest SDK, so the gap went unseen. The owner chose to raise
the floor to `^3.11.0` rather than lower those dependencies.

Checked with a Dart 3.11.0 SDK downloaded beside the system one, a separate
pub cache and a copy of the package: `dart pub get` resolves, `dart analyze`
is clean, `dart test` passes (tagged tests skipped), and an app depending on
`chord_tui` by path resolves and analyzes clean. The root `pubspec.yaml`
(`^3.12.0`) and both lock files are unchanged. A lower floor needs the same
check on that SDK before it is declared.

## CTUI-103: SIGUSR2 writes Dart's heap snapshot only under JIT

A departure from the original, decided by the owner. The original's
`kill -USR2 <pid>` writes a V8 `.heapsnapshot` through
`Bun.generateHeapSnapshot`, for Chrome's DevTools and memlab, and a `.json`
of the process's memory and `bun:jsc`'s per-type counts. Dart has neither:
`NativeRuntime.writeHeapSnapshotToFile` writes Dart's own format (opened by
Dart DevTools' memory view), and only in a non-product VM. A
`dart compile exe` binary, which is how chord ships, throws "Heap snapshots
are only supported in non-product mode", and no non-product AOT build
exists. An AOT binary has no VM service, so no per-type counts either.

`lib/platform/heap.dart` keeps the original's shape: SIGUSR2 is always
handled, so it never kills chord; each signal writes into `heaps/` in
chord's state directory, named by the pid and the time, through `.part`
files renamed into place, nothing on the terminal; a signal during a write
is dropped. The snapshot comes first, as in the original, but the `.json`
(pid, time, current and peak RSS, the AOT build id) is written whether or
not the snapshot could be. A failure, including the shipped binary's
unsupported snapshot, overwrites `heap-error.txt` there, as the original
does. Under `dart run` or `tool/dev.dart` the Dart-format snapshot is
written too.

## CTUI-190: the swap lands as four commits on TS main, history not imported

Options: import this repository's history into `../chord` (a merge of
unrelated histories), replace `../chord`'s main outright, or add the port
on top of TS main as new commits. Chosen, as the owner set it: TS main is
tagged `ts-final` (signed, on `577b58167`, v0.71.0) and a branch `dart`
adds four signed commits: the TS root reduced for cursor-cloud-acp, the
port's tracked tree by `git archive` of a pinned commit, one CI workflow,
the docs. `git archive` was chosen over a filesystem copy because it takes
tracked, committed files only: build output, `.dart_tool`, worktrees,
local settings and uncommitted edits cannot leak, and the commit names its
source. Consequences: the TS history and every blob stay in the clone;
this repository's history stays here; main lands by a local fast forward,
since GitHub's rebase and squash would rewrite the signed commits (Q399).
Design: `docs/design/CTUI-190.md`.

## CTUI-190: cursor-cloud-acp keeps a reduced TS root, the release engine whole

Options: move the package's tooling under its own folder; reduce the root
and also prune the release engine to the package (L2); reduce the root and
keep the release engine as it is (L1). Chosen: L1. The package's files
import `../../eslint.config.ts` and `scripts/dev/release/*` by relative
path and rely on the hoisted root `node_modules`, so moving would edit the
package; `stages.ts` imports chord's stage modules, so pruning is a larger
change better made alone. Three breaks the reduction must fix, proven in a
scratch export: the workspace list names `packages/cursor-cloud-acp` alone
(the `bun dev` finder reads every `packages/*` folder's `package.json` and
dies on `packages/chord_tui`); `bunfig.toml`'s test preload into `tests/`
goes; the finder's root `'.'` entry is removed, so the root is never a
package. `src/channel.ts` survives as `scripts/dev/release/channel.ts`. The
release engine's tests stay and run as `bun test ./tests/scripts ./lint`
in the package's CI job (612 pass in the trial); dropping them would leave
the changed finder and the release the package depends on untested.
Packages: none new; the root keeps 7 of its dependencies and 14 dev
dependencies. Follow-up: L2 and the dead ESLint blocks.

## CTUI-190: the oracle after the swap is a ts-final checkout at ../chord-ts

Once the Dart tree is the chord repository, the parity lookup's default
sibling `../chord` is the repository itself and parity would skip with
wrong advice. Options: `CHORD_SOURCE` only; a default sibling
`../chord-ts`; a CI job that fetches the tag. Chosen: `CHORD_SOURCE`
(refused when it is this repository), else `../chord-ts`, a detached
worktree of `ts-final`; CI skips with that reason unless the owner asks
for a parity job (Q397). The change ships in this repository before the
swap, so the swap copies tested code; the swap's verification runs the
twelve parity files against `ts-final` with no skip allowed. Consequence:
`../chord-ts` replaces `../chord` as the one outside path documents may
name.

## CTUI-190: the shared version starts at 0.71.0 in the swap

The release's preflight refuses a new version while the held one is not
on npm, and the port holds 0.0.1. Options: teach the release a first-run
exception, or set the held version to the published 0.71.0 in the swap.
Chosen (pending Q396): 0.71.0 in both pubspecs, `lib/version.dart` and
`pubspec.lock`, so `--bump 0.72.0` runs as any release. `chord_tui`
follows, since the two share a version. Tests that compare live output
with a literal version read `version` instead, made in the pre-swap task.

## CTUI-191: screenshot frames read with ansi_escape_codes and ansi_up's palette

`tool/screenshots.dart` draws a captured tmux frame as HTML the way the
original's ansi_up does. Tried: `ansi_up` 2.1.0, DevTools' Dart port of
the same library, which worked but is discontinued on pub.dev;
`ansiparser` 1.0.3, which throws on SGR 38/48 and 39/49 and writes CSS
classes, so it cannot draw chord's truecolor frames; `ansi_escape_codes`
4.0.1, whose parser gave byte-identical HTML on all twelve shots' frames,
but carries palette colours (`38;5;n`, as the prompt's 244 border) as an
index with no RGB. Chosen by the owner: `ansi_escape_codes` as a dev
dependency, with a palette function in the tool that gives ansi_up's
values (its sixteen named colours, the 6×6×6 cube, 24 greys), pinned by a
test. Its pictures are taken by `puppeteer` 3.28.0 with the system Chrome.

## CTUI-191: the pre-swap gate, the lead's choices

The owner's answers to Q387-Q400 change the CTUI-190 entries above where
they differ: `ts-final` is history only, and the parity and oracle tests
are removed rather than pointed at `../chord-ts` (Q397), so nothing in
`lib/`, `test/`, `tool/` or `benchmark/` needs the TypeScript chord or
Bun to run. What still matches `CHORD_SOURCE`, `../chord` or `bun ` is
history notes, fixture and fake-scenario text, strings only shown or
asserted, and the upgrade path for Bun-installed copies, a real feature.

- The pinned-data generators run with Node, not Bun:
  `tool/genai_prices.dart` takes a required `--package <dir>` (an
  installed `@pydantic/genai-prices` 0.2.3) and has no `../chord`
  default; `tool/currency_symbols.dart` checks its ICU pin against
  Node's and refuses on another one, leaving the pinned table as it is.
- `tool/screenshots.dart` starts `bin/chord.dart` as `chord claude`
  with the fake as `--agent-command`, under the dev runner's
  fake-runtimes define, so every start (children, teams, forks) is the
  fake, and the images name claude and codex as the original's do. It
  refuses a shot without that define, and runs on its own HOME and XDG
  folders.
- The main prompt's plain border is palette colour 244, as the
  original's and CTUI-22's design: the difference CTUI-31 left
  recorded is fixed here, so the README images do not ship it.
- `test/ui/app/wheel_window_test.dart` and
  `test/ui/app/error_window_test.dart` keep `v0.0.1`: it comes from
  fixture launches, not the live version. The framework's CHANGELOG
  heads its one entry `0.71.0`, so the publish dry run stays clean.
- `chord acp` refuses an unknown option with or without
  `--agent-command`; `ts-final`'s guide said it then became the agent's
  name. The guide says what chord does. Its other corrections were
  slips of the original guide against the original's own code: Ctrl+D
  quits only on an empty prompt; a deleted image placeholder's image is
  not sent; `selection:copy` is listed; the README promises saved
  teams, not a team file format.
- CI already ran on pushes to main and on pull requests (Q398); it is
  unchanged.

## CTUI-190: chord and cursor-cloud-acp share the repository

chord and chord_tui are Dart; `packages/cursor-cloud-acp/` stays TypeScript,
with Bun tooling for the adapter only. The TypeScript chord is preserved
at `ts-final` as reference history, not a specification for new behaviour.
Before the swap, `../chord` and "the original" in this log and the designs
mean that TypeScript app. Its own decisions log stays at `ts-final`.

## CTUI-192: a pipe the agent closes while chord writes, on Linux

When an agent closes its stdin while a write to it is blocked on a full
pipe, dart:io on macOS fails that flush with a broken pipe; on Linux it
takes the hangup as a silent close: that flush and every later write
complete with no error, the bytes dropped, and the sink's `done` never
completes. chord does not rely on the write error either way: the
agent's exit is what tells of it. `test/acp/process_test.dart` drives
that full-pipe shape deterministically (the agent closes on a signal
chord sends once its 4 MiB flush is held unread) and asserts each host's real
behaviour, a write error on macOS and none on Linux, with the exit
observed and a clean stop on both (main's decision; not a loosening).

## CTUI-192: on Linux the by-hand note names Ctrl-C alone

On a Linux terminal, dart:io never ends stdin at Ctrl-D: with the
terminal in canonical mode, typed lines arrive, but `stdin`'s `onDone`
never fires after ^D (a bare AOT probe on a pty shows it; macOS ends
the stream). So `chord acp` run by hand cannot be left with Ctrl-D on
Linux. The owner chose to leave the stdin code as it is and say so: on
Linux the by-hand note reads "Ctrl-C leaves", on macOS it keeps "Ctrl-D
or Ctrl-C leaves". The compiled note case sends Ctrl-C on Linux and
checks chord ends by SIGINT, and keeps the Ctrl-D path on macOS.

## CTUI-192: a hung-up tty's error is its end, not the app's failure

On Linux, when a terminal hangs up, dart:io reports the tty's stdin
with an error event ("Error event raised in event handler"), then ends
it; macOS ends it plainly. StdioTerminal forwarded that error, runApp
recorded it as a failure, and a hung-up app with no signal owner exited
1 instead of 0. The terminal's own tty input failing now counts as that
input's end: it marks the terminal hung up and forwards nothing.
Supplied and non-tty inputs still report their errors.

## CTUI-192: dart:io stdin can stall an app after an inheritStdio child

After `StdioTerminal.runEditor` lends the terminal to an editor child
(`ProcessStartMode.inheritStdio`) and takes it back, the app's isolate
can stall inside dart:io's terminal-stdin read until the next byte
arrives: the window does not redraw, and timers and microtasks do not
run. One key releases it (four of four stalls on native linux/arm64
under load, a right-arrow each time). This is the user-facing effect:
after the external editor returns, the window may freeze until the next
key. It stays; the owner chose to record it, not work around it.

Seen in chord_tui's `terminal_services_example_pty_test`: native
linux/arm64, Dart 3.13.5, 8 CPU burners at nice 19: 8 of 10 runs failed,
the frame after the editor drawn only when the test's expect closed the
pty 15 s later. gdb at the stall: the main thread waits in
`Dart_RunLoop`; a worker running the isolate is in `read(fd=0, buf, 1)`
on the blocking tty, called from Dart code through dart:io's stdin
native read path. dart:io reads a terminal stdin as
`_Socket._readPipe(0)`; the likely cause is a readiness report for
bytes the child already consumed. That case is skipped on Linux, in
its body, with this reason; macOS still runs it.

A minimal program, fit to file upstream (filing is the owner's), run
on a pty (expect spawns it, waits for `CHILD READY`, sends a line):

```dart
import 'dart:async';
import 'dart:io';

Future<void> main(List<String> args) async {
  if (args.contains('--child')) {
    stdout.writeln('CHILD READY');
    stdin.readLineSync();
    return;
  }
  final sub = stdin.listen((_) {});
  sub.pause();
  final child = await Process.start(
    Platform.resolvedExecutable,
    [Platform.script.toFilePath(), '--child'],
    mode: ProcessStartMode.inheritStdio,
  );
  await child.exitCode;
  sub.resume();
  final watch = Stopwatch()..start();
  Timer(Duration.zero, () {
    stdout.writeln('FIRED ${watch.elapsedMilliseconds} ms');
    exit(0);
  });
}
```

Dart 3.13.5: the timer never fired within 20 s on native linux/arm64,
linux/amd64 (emulated) and macOS arm64; it is timing-sensitive on
linux/arm64, where one run of several fired. Without `sub.resume()` it
fired at 0-3 ms. Tried and not taken: drawing the post-resume frame by
microtask (7 of 10 still failed: the isolate itself is stuck), and fd 0
non-blocking while the app owns it and blocking while the child has it
(released the program on macOS, 1 ms; on linux/arm64 5 of 5 still
stalled, gdb then in the same native read path, signal mask step).
chord_tui's own fd-0 reader, in place of dart:io's stdin, is CTUI-193.

## CTUI-192: no decision rests on errno read by a second FFI call

chord reads errno through `__errno_location`/`__error`, a second FFI call
after the syscall, and the VM may make syscalls of its own in between, so
the errno seen need not be the call's. Two decisions rested on it and
failed under the whole native linux/arm64 suite's load: `signalGroup`
fell back to the launcher's pid only on ESRCH, so a launcher before its
`setsid` could miss the stop (a close that never settled, and a launcher
left after a run that went on to exec `sh -c sleep 600`); and the
launcher chose 127 over 126 from ENOENT. Now a failed group kill falls
back to the pid alone whenever the process has not exited, and a failed
`execv` exits 127 when the program, or a script's `#!` interpreter, is
proven not there by the files (a searchable directory without that name,
or a missing directory on the way); the errno it reports is ENOENT or
EACCES where the files show it, and both come from the errno read where
they cannot, as under a directory that may not be searched or through a
link that does not resolve, where a stat fails as if nothing were there
(errno was seen reading 22 for an EACCES under that load). `GroupProcess.alive` still
reads EPERM: on macOS it is a group left only with unreaped processes,
and on Linux a group whose members are all another user's, such as a
root process an agent started through sudo, so EPERM cannot be read as
gone on either; it decides only how long a stop waits.

## CHD-633: runApp merges a read's wheel reports into one

Routing a mouse report needs current geometry, so `AppHost.handleMouse`
builds and lays out first whenever the tree is dirty, and every wheel step
dirties it. A fast wheel or trackpad flick arrives as many reports in one
terminal read, so each paid a full build and layout: 60 reports in one
read took 177 ms in the real window on the fake, about 3 ms each, while
one report spaced from the next cost 0.05 ms. `runApp` now merges each run
of adjacent wheel reports from one read that share a cell, the modifiers
and a direction into one report with the summed `scrollDelta`; the same
60 reports took 0.2 ms and one frame. A report's delta can therefore be
more than one cell, and every wheel consumer scrolls by its size. Reports
that differ, or that a key, paste or button separates, stay apart in
order. Routing wheel reports on the last laid-out geometry without a
rebuild was the other option; it was not taken because it gives up the
host's rule that a report is hit-tested against current geometry.

## CHD-635: the release fetches its own x64 Dart SDK

darwin-x64 is built by an x64 Dart SDK of the host's version under Rosetta
(Q362), and the release used to stop until `CHORD_DART_X64` named one. The
owner decided the release finds that SDK itself and downloads it when it is
missing, with no variable to set; `CHORD_DART_X64` is removed (Q415). The
SDK is kept in the user cache by version, `~/Library/Caches` (or
`$XDG_CACHE_HOME`) under `chord-release/dart-sdk/<version>/macos-x64`, so
every checkout reuses it and old versions stay until deleted by hand (Q412).
The version and channel are the running Dart's (Q413). The zip is checked
against the `.sha256sum` the Dart archive publishes beside it, over HTTPS,
and the unpacked `bin/dart` must still say that version under
`arch -x86_64` (Q414). An SDK is unpacked beside its cache folder and
renamed into place only once it passes, so an interrupted download is never
taken for a cached one. The download goes through a fetcher the tests
replace, so no test reaches the network.
A cached SDK that does not run under `arch -x86_64` is refused with the
error and its path, not downloaded again: a cache entry exists only after
passing both checks, so the host cannot run it (no Rosetta, say) and a new
copy would fail the same way. One that runs but says another version, or
none, is damaged; it is replaced by a fresh download, and the release says
so. A fresh download that fails either check is refused and nothing of it
is kept.

## CHD-638: the site has no size budget

The design held the site's first load (the page, the app's Wasm and
loader, wterm and the font) to 1.5 MB brotli, checked in its build
(question 9). No maintained Dart brotli encoder fits under `dart run`:
package:brotli decodes only, and es_compression's brotli needs a native
library through FFI. Asked about that, the owner dropped the budget: the
site has no size budget, and `site/tool/build.dart` and CI measure,
print and check no sizes.

## CHD-638: chord_tui draws giant text from its own block-glyph table

The site's hero and its 404 page draw text far larger than a cell, and the
rule is a maintained package before our own code for what is not about the
terminal. Two were tried. `oled_font_57` is a 5x7 bitmap font as a const
Dart list, MIT and free of dependencies, which fits the shape; but it is a
single 2021 release with no maintenance since, and it would become a
dependency of the published chord_tui. `enough_ascii_art` is maintained
and wasm-ready, with a FIGlet renderer; but FIGlet gives each font's fixed
character art, not a bitmap the framework can scale to its sizes, its fonts
sit outside its `lib/` and would have to be embedded by hand, and it pulls
`package:image` into the framework. Asked, the owner chose our own table
(Q434): chord_tui keeps its own 5x7 block-glyph table, and its
`DisplayText` (unit F10) draws every piece of giant text with it, `CHORD.`
included. The site no longer draws chord's wordmark.

## CHD-638: the site's accent is chord's green

Direction C drew its one loud colour in a signal orange, `#ff5a1f`. The
owner changed it before the merge: the site's accent, links, focus, band,
numerals, full stops, FIG. captions and buttons use chord's own dark
accent, `#47e7a5` from `lib/ui/theme/theme.dart`, so the site reads as
chord's. Ink, cream and the rest of direction C stay. A site test holds
`SiteColors.accent` to chord's dark palette.

## CHD-638: the site's cell is 7 px within 1/64

The site promises a 7 px cell (Q436), and Chrome on macOS measures exactly
that. Chrome on Linux rounds JetBrains Mono's 7.5 px advance at 12.5 px up
to 7.515625, so with -0.5 px spacing wterm measures 7.015625 and an 820 px
window gets 116 columns, not 117. The owner accepted the Linux cell (Q438,
option 1) over snapping the spacing per machine or a wterm issue: the
browser test checks the cell wterm measures is 7 px within 1/64 and
expects the columns that cell gives. Linux shows no box-line or glyph
seams at DPR 1 and 2.

## CHD-642: the command palette

The owner chose option 1 on Q439–Q445:

- Q439: fixed Suggested rows (Switch model, New agent, Resume a session,
  Settings, Answer what waits on you), then chord's commands, the agent's
  commands and the window's keys; typing gives one ranked list.
- Q440: `?` lists keys, `/` completes the draft and Ctrl+P runs commands.
  The status hint names both Ctrl+P and `?`, or just Ctrl+P at 80 columns.
- Q441: open from the prompt and keep the draft, replacing `?` or slash
  completion; requests, pickers, history search and code pick keep the keys.
- Q442: chord_tui supplies `CommandPalette`, `showCommandPalette`,
  `Command` and `CommandGroup.fromActions`; chord supplies its commands.
- Q443: centre the box, its top at 12% of the window height, width at most
  76 columns or the window less 8.
- Q444: accept `app:commandPalette` in Global, Ctrl+P again to close,
  short command titles, pinned group names, commands taking words filling
  an empty prompt and disabled over a draft, the status hint wording and
  a Ctrl+P row in the `?` panel.
- Q445: below 40 columns or 12 rows, use the window width less 2 and keep
  the field and at least three list rows where the window permits.

The team chose Ctrl+C to close as in history search, and an arriving
request that takes the keys to close the palette. With fewer than four
list rows, the highlighted command stays; the pinned group name gives
way first, then the upper count rule, the lower count rule and other
commands. Q446, which hint stays beside a wait notice at 80 columns,
remains open: built as option 2 for now, keeping `ctrl+p for commands`.

Q446 is answered with option 1: beside a wait notice the status line keeps
`? for shortcuts`; the Ctrl+P hint appears only on the plain line. Main,
acting on the owner's delegation, also accepted the team's calls as built.

Main, acting on the owner's delegation, decided that an explicit binding
in the user's keybindings file wins over the palette's default Ctrl+P in
the contexts where the file binds it. The palette stays reachable through
its rebindable action `app:commandPalette`; the default otherwise stays
the same. CI showed the default taking Ctrl+P from file bindings for plan
Note scrolling and prompt history.

## CHD-652: record files are read in name order

Every record read (the full scan, `--continue`'s targeted read, the resume
picker and the read by session id) takes the earlier listed of two records
whose times are equal, and took the records directory's listing order as
it came. That order is the filesystem's own, so the same records could pick
a different session per machine; CI on Linux and a Mac disagreed on a tie.
The owner chose to sort the listing by file name in the one place every
read gets it. Record names are random ids, so which record wins a tie is
still arbitrary, but it is the same everywhere.

A session's children, read by `childPasts` for replay, are ordered the same
way but newest last, by the opening time in each record's header: a team
lead cleared keeps its id in the record it opens next, so two records share
it, and replay keeps the later one for the team's left-open count. The
newer is the one that was live at the end; names are random, so name order
alone would pick one at random. Between equal opening times the earlier
file name wins, as in every other record read. Main agreed this rule on
the team's proposal.

## CHD-641: highlighting's JSX tag check, patched (Q447)

`highlighting` 0.9.0+11.8.0 ports highlight.js's JSX tag check in the
javascript and typescript grammars as `match.input[afterMatchIndex]`. Past
the end of the text highlight.js reads `undefined`; Dart throws a
RangeError. So a JavaScript or TypeScript text ending in a tag name, `(<a`
at its smallest, failed to highlight, whole or streamed, and in HTML and
templates that embed JavaScript; the code block or diff took the window to
its drawing-failure screen. The package's last release and its
repository's last commit are from May 2023, its main still has the bug, and
an earlier pull request got no answer.

The owner chose option 1 on Q447, with no upstream issue:

- chord_tui replaces that check, on first use and before the package
  compiles the grammars, with one that reads the end of the text as no next
  character and otherwise calls the package's own check. The colours stay
  as highlight.js 11.8.0 gives them. The patch reaches into the package's
  `src/` and is tied to the `<0.9.1` pin (CTUI-141): a version that moves
  or fixes the check means checking the patch again, or dropping it.
- Any other throw from the package gives that text plain lines; a throw
  only where a streamed text resumes gives it highlighted whole instead.
  Either is remembered for that text, so it is not tried again on every
  frame.

Replacing the package (re_highlight has the same bug and needs Flutter),
vendoring it, and padding the text with a line break were the other
options.

## CHD-643: `--agent-command` needs an agent name (Q448)

`chord --agent-command "..."` with no agent name took the settings' agent
or the default, Claude, and replaced only how it starts. Everything that
knows an agent by its name then treated the command as Claude: the screens
named it, its records were saved as Claude's so `--resume` and `--continue`
handed sessions between it and the real Claude, every child, `/new` and
team member on `claude` ran the command, and Claude's settings, cost rule
and fast option applied to it.

The owner chose option 1 on Q448: `--agent-command` without a positional
agent name is a usage error, exit 2, before settings, records or a window
are read or opened, for the window, `-p` and `chord acp` alike. The error
names `chord <name> --agent-command "..."`. A named custom agent works as
before: its records, resume, children and settings are keyed by its name.

The owner also decided that the start command is not stored in a record
nor compared on resume: a resumed session may rightly start with another
command, one that carries some id of its own, and that should not be
restricted. So `chord <name> --resume` and `--continue` take whatever
command the call or the settings give for that name, as before.

## CHD-644: no images in shell mode (Q449, Q450)

Shell mode is a mode of the prompt, not a `!` kept in the draft, and a
shell command takes no image: a path pasted into it stays as typed.

- `!` enters shell mode only on an empty draft. Typed at the start of a
  draft that already holds text, or a placeholder, it is a character of an
  ordinary prompt. The owner kept this (Q449).
- A clipboard image pasted in shell mode, by ctrl+v or an empty bracketed
  paste, is ignored without a word. The owner kept this too (Q450).
- A clipboard or pasted-path read that finishes after the draft went to
  shell mode is dropped the same way: no `[Image #N]` in the command and
  no image held. Before, the late result put its placeholder into the
  shell command, and the shell ran it.

## CHD-653: lib/registry.dart has its own generator

lib/registry.dart was frozen from the TypeScript app's `src/registry.ts`
and had no generator in the Dart app. `tool/registry.dart` now writes it
from the ACP Registry, as `bun dev registry` did: the npx and uvx agents in
the registry's order, npx where both are offered, binary-only agents left
out and named, and a package at no exact version refused rather than
frozen. Its test reads a fixture registry, never the network, and checks
that the committed file is what the tool writes for its own entries.

An npx package is `<name>@<version>`, scoped or not, and nothing else: a
URL, a git or file path, an alias or a tag is refused. pub.dev has no
package that reads npm specs or validates npm names (searches for
npm-package-arg and validate-npm-package-name find none), so the name is
checked against npm's rules for a new package by a pattern of our own. The
version is exact when `lib/node_semver.dart`'s `valid` (chord's port of
npm's semver) gives it back unchanged; pub_semver was tried and does not
fit, as it takes `01.2.3`, which npm does not read as an exact version.
pub.dev has no PEP 440 package either (`pep440`, `pep 440` find none), so
a uvx version is checked against PEP 440's normal form of a released
version (`1.2.3`, `rc`, `.post`, `.dev`), no epoch or local part.

An npx or uvx entry that is there but not an object is an error, not a
binary-only agent, which would drop the agent without a word. The file is
built and laid out by `dart format` in a scratch directory, which parses
it, and replaces lib/registry.dart only then; every control character in a
string is escaped. The tool reads the old file as text for its report,
never imports it, so a broken file cannot stop the next run.

The adapters pinned here moved Fast mode to a `speed` config category
(claude-agent-acp 0.109.0, codex-acp 2.7.0); the model's settings line
listed only `model_config` options, so it would have lost "Fast mode
Off". The owner chose, on Q455, that the line lists `speed` options too,
beside `model_config` ones, in the agent's order. The Dart fake offers its
Fast under `speed`; `model_config` stays a real input (Claude's ultracode,
other agents, older pins) and keeps its tests.

## CHD-655: the first frame waits for the background only, ended by DA1 (Q456)

runApp asked for the background (OSC 11) and for kitty keyboard support
(CSI ? u) and held the first frame until both answered or 100 ms each ran
out. Terminal.app and tmux answer OSC 11 and not CSI ? u (WezTerm by
default, GNOME Terminal, Konsole and xterm do the same by their docs), so
every runApp there waited the full 100 ms, and `chord` on its start page
path, which runs two apps, waited twice. Only the background reaches the
first frame (it picks the dark or light palette); the keyboard answer is
read by no widget and only decides whether runApp pushes kitty flags, which
it already does when the answer comes after mount.

The owner chose, on Q456, that the first frame waits for the background
answer only, and that runApp sends DA1 (CSI c) after both questions, as the
kitty protocol's documentation recommends: every terminal answers DA1, and
replies come in order, so a DA1 reply with no OSC 11 before it means the
background is not coming (fallback `COLORFGBG`, then dark), and a pending
keyboard question is unsupported. 100 ms stays as the backstop for a
terminal that answers neither. The reply is DeviceAttributesEvent and never
a key. Drawing at once and recolouring on a late answer, and a shorter
timeout, were the other options, not taken.

Measured on macOS arm64 under `dart compile exe`, 120x40 pty, medians of
15: chord's start page 142-144 ms before and 38-39 ms after when the
terminal does not answer both questions; 47 and 39 ms when it does.

## CHD-656: raw mode through libc, `stty` as the fallback (Q457)

This supersedes "Raw mode through `stty`" for how raw mode is taken; what
it turns off is unchanged. Taking the terminal ran `sh -c 'stty -g'` and
`sh -c 'stty raw -echo'` on `/dev/tty`, and giving it back one more: two
spawns, about 19 ms, before every first frame and every resume from an
editor, and about 9 ms at every exit. The Dart runtime's own start, about
15 ms on an empty program, is the rest of the floor and cannot be cut.

The owner chose, on Q457, the framework's own termios binding through
`dart:ffi`, beside the FIONREAD one (CTUI-40): `tcgetattr` on `/dev/tty`
saved as opaque bytes, raw set as each platform's `stty raw -echo` sets it
(on macOS `cfmakeraw` with CS8, on Linux GNU coreutils' raw: every input
flag, output processing, signals, canonical input and echo off), and the
saved bytes given back with `tcsetattr`, then FIONREAD on macOS when the
saved state had PENDIN clear. Tests compare `stty -g` after each with what
`stty raw -echo` gives. When libc cannot save or set raw, `StdioTerminal`
falls back to the two `stty` spawns, then to Dart's own modes, as before.
On Q458 the agent lookups on PATH before the start page stay as they are.

A libc restore can fail, and there is no `stty -g` to fall back on: saving
one at startup would bring the spawn back. The lead settled that the
attributes libc saved at the first enter are kept for the terminal's whole
life, and a resume after a failed restore never replaces them; a failed
restore turns Dart's line input and echo back on as a best effort and is
reported, and every later restore, at the next lend or the final leave,
tries those first attributes again. A restore that fails after the
terminal hung up is not reported, as its flush failure is not (CTUI-73):
on Linux the hung-up tty refuses the attributes, and the app must still
exit 0.

Measured on macOS arm64 under `dart compile exe`, 120x40 pty that answers
the startup questions, medians of 15 interleaved runs, before and after:
the first frame 36.9 to 17.1 ms for a one-screen app and 51.1 to 29.4 ms
for chord's start page; from Ctrl+C to the process's exit 17.6 to 2.2 ms
and 24.6 to 3.9 ms.

## CHD-657: streamed Markdown shapes only its changed block, and an appended list measures only its new rows (Q460)

Measured before the change, under `dart compile exe` in a 120x40 pty:
chord streaming a long Markdown reply through the Dart fake took about 25 %
of a core early in the reply and 74 % at 20k characters, and a list of
100k exact-height rows with a row appended every frame spent 1.6 ms of its
2.3 ms frame in layout. The owner chose, on Q460, to cache selection shapes
per Markdown block and to make exact extents append-aware.

A list with `itemExtentBuilder` and an equal `itemExtentVersion` at the
same width projects only the items a grown count adds: the revision
already promises the measured items are unchanged. A smaller count, a new
revision or a new width projects every item as before, and a null revision
still projects every item on each rebuild, as its contract says. The links
between rows with height grow geometrically instead of being allocated
anew each frame.

A Markdown selection shape is kept per block, beside the parser node the
block keeps across revisions, with every input it was made from: width,
theme, base and text styles, lineage, quoting, the selected code block,
the source's code-control and quote settings, and whether it is a growing
last code block. A changed or appended block gets a new node and is shaped
anew; a new width or theme misses every entry. A whole Markdown or group
shape is kept beside its immutable source revision, so layout and the
selection document asking for it in one frame shape it once for each
theme they pass: layout paints with the app's theme and the selection
document shapes plain, so the growing block is still shaped once for each.
Shapes are attached weakly to the source revision and to the parser node.
An unchanged node carries across revisions, so its shapes do too. Each
block and source keeps at most four sets of inputs; the cap counts entries,
not the bytes they retain. Only the owner's `Expando` holds its shapes;
the recency list beside them holds each owner weakly, so a source or node
no one else holds goes with its shapes even if nothing is shaped again.
Shapes no one asked for within two seconds are dropped: at the next
shaping, and by a timer each frame arms while anything is kept, so an app
that goes idle lets them go without shaping anything again. A program that
only shapes, with no frames, arms no timer that would hold it open, and
the last live app host to be disposed disarms it: the timer serves every
host, so one host going leaves another idle host's shapes to expire. The timer runs in the root zone:
it is the cache's housekeeping, not the app's work, so tests that check an
app left no timers pending do not see it. What
is drawn is asked for every frame, so only what scrolled away, closed or
was superseded goes. Shapes made while a list measures items out of sight,
or while `itemExtentBuilder` measures, are not kept; shapes already kept
are used. A shape marked later than the clock now
reads, as after a test's fake clock, counts as expired, so such a clock
cannot hold expiry back; tests set the clock and clear the kept shapes
together through one hook. Without the expiry, the cache kept the shape
of every block ever drawn while the transcript held its source: late in a
long reply, 273k selection glyphs were live where 36k had been, and the
process grew from 83 to 118 MB.

CHD-658 found the lazy expiry and the measured shapes together holding a
whole transcript: chord's transcript gives each item a version that
changes when its turn ends, so the list measured every reply of the turn
out of sight, and the window kept those shapes while idle. At 1000 replies
through the Dart fake, the process's footprint was 367 MB against 90 MB
before the cache, with 2.35M selection glyphs live after a full collection.

## CHD-658: the launchers start chord with two VM flags, and children get the user's environment (Q461)

CHD-658 measured chord's memory: the Dart VM grows its young heap up to
32 MB per semispace under load and returns nothing until its idle GC, 61 s
after the app goes idle. The owner chose, on Q461, both VM flags for the
installed command. The npm shim and the Homebrew launcher start the binary
with `DART_VM_OPTIONS` set to
`--new_gen_semi_max_size=16,--idle_timeout_micros=1000000`. The values are
the team's. The VM splits `DART_VM_OPTIONS` on commas: with spaces it
reads the rest of the line as the first flag's value and ignores it with
a warning, so a compile-tagged test checks that a built binary has both.
Only the launchers set them; a release archive's binary or a source build
runs with the VM's defaults.

Measured under `dart compile exe` in a 120x40 pty, CPU as each run's
user and system time from the kernel, footprint sampled every 0.1 s.
chord streamed one 3000-chunk reply through the Dart fake after 40 replies
of history; medians of two runs:

| Flags | CPU, whole reply | CPU, 60-80 s in | Peak footprint | After idle |
| --- | --- | --- | --- | --- |
| none | 50.9 s | 7.6 s | 100 MB | 90 MB |
| idle 1 s only | 50.7 s | 7.7 s | 99 MB | 65 MB |
| young heap 16 MB, idle 1 s | 55.7 s | 8.4 s | 82 MB | 66 MB |
| young heap 8 MB, idle 1 s | 62.5 s | 9.5 s | 70 MB | 60 MB |
| young heap 4 MB, idle 1 s | 64.4 s | 9.7 s | 69 MB | 56 MB |
| young heap 1 MB, idle 1 s | 68.4 s | 10.2 s | 125 MB | 55 MB |

A smaller young heap costs CPU: each scavenge copies the survivors of a
smaller space more often. The idle timeout costs nothing while chord
works and gives the memory back about a second after it stops. 16 MB is
the team's pick: it keeps the reply's CPU within a tenth of the defaults
and takes 18 MB off the peak, while 8 MB takes 30 MB for a quarter more
CPU. In the framework's benchmarks, 15 s of a streaming 10k-row list peak
at 47 MB without flags and 32 MB with them, 21 MB a few seconds after the
load stops; a 60 fps animation stays at 19 MB and goes to 14 MB.

The flags are for chord alone. A user's own `DART_VM_OPTIONS` is for
their Dart tools, and nothing chord starts may carry chord's flags:
agents, shell commands, monitors, MCP servers, the editor. Each launcher
saves what the user had in `CHORD_LAUNCHER_DART_VM_OPTIONS`, `unset` or
`set:` and the value, and chord's first act in `main` gives it back with
libc's `setenv` or `unsetenv` and drops the marker. The process's own
environment is changed rather than every spawn's, so no way of starting a
process can miss it, and a chord started from inside chord starts through
its launcher afresh. It runs first because `Platform.environment` keeps
the first copy it reads, and spawns given an environment build on that
copy; chord refuses to start if the copy was already taken. Chord itself
runs with the launcher's flags only, not the user's: those are for other
programs. Homebrew installs the binary in `libexec/` and a POSIX shell
launcher in `bin/`; the upgrade recognises either as Homebrew's.

## CHD-659: binary size (Q462, Q463, Q464)

Measured with `dart compile exe` on macOS arm64, Dart 3.13.5: chord is
20.95 MB, about 5.7 MB of runtime, 3.8 MB of DWARF debug information and
12.05 MB of AOT snapshot. Within the snapshot, chord's own `lib/` is
3.74 MB, including 0.53 MB for the generated price table,
`lib/session/price_data.dart`; `highlighting` is 2.61 MB, `chord_tui`
0.88 MB, `mcp_dart` 0.69 MB and `json_schema` 0.23 MB. An empty Dart
program is 5.77 MB. A bare chord_tui `runApp(Text)` is 9.71 MB, including
2.58 MB of highlighting: `Text` reaches the highlighter.

On Q462, the owner kept debug information in the binary. `-S` gives
17.1 MB, saving 3.8 MB, but the crash screen then shows only the error
message, with no frames, and stderr has raw addresses and a `build_id`.
chord writes no crash file, so a pasted report would need decoding with
`package:native_stack_traces` and the debug file for that version and
target before it could be read. `--obfuscate` saves only another 49 KB.

On Q463, the owner chose an upstream change to `package:highlighting`
first, then a chosen list of grammars. The package's core imports every
grammar and looks them up itself, so chord_tui cannot leave any out from
outside it. A patched fork would be ours to maintain. A list saves
2.2-2.4 MB in chord and in every chord_tui app: the TypeScript chord's
37 common languages give a chord binary of 18.57 MB; adding 16 more gives
18.78 MB. Languages left out are drawn as plain text. A PR adding
`Highlight.registeredOnly()` is drafted; posting it is the owner's call,
and chord can use it only after a release. chord pins 0.9.0.

On Q464, the owner kept the price table as Dart. Compressing it would
save about 0.45 MB, an estimate from 499 KB of source and 54 KB gzipped,
at the cost of changing the generator and decoding on first use.

## CHD-664: the window works out its background items once per change

The owner saw trackpad scrolling stutter and typed letters arrive late in
a long resumed session in Ghostty. Measured under `dart compile exe` with
the launcher's VM flags in a 120x40 pty, over generated sessions of 346,
2890 and 5830 transcript entries resumed through the Dart fake: every
build of the window worked out the background items about 185 times,
once for each key binding, hint and status read of the key context, and
each time walked the whole transcript. Build took 2.0, 11.2 and 23.8 ms;
at 5830 entries a wheel report given its own read cost a 32 ms rebuild,
the window drew 4 frames a second under a trackpad's 60-240 reports a
second, and a key typed while scrolling took 313 ms to appear (p95
613 ms). Layout, paint, the diff, the output write (at most 0.3 ms) and
GC (scavenges of 0.2-1.5 ms) were not the cause.

The background items are now kept until one of their inputs changes,
and the key bindings read the key context once per build. Build is
0.2 ms at every size; the long session draws 58-59 frames a second at
60-120 wheel reports a second and 42 at 240 given one per read, and a key
typed while scrolling appears in 16 ms (p95 23 ms). What is left at
240 reports a second is a 4-5 ms settle per read; merging wheel reports
across reads would change CHD-633's rule that each report is hit-tested
against current geometry, and is the owner's question (Q471).

`benchmark/window_frames.dart` repeats the measurement with no terminal.
It times whole frames and input handling, not build, layout and paint
apart: splitting them would need a public timing API in chord_tui's
`AppHost`, which this fix does not need.

## CHD-664: runApp holds wheel reports until the frame and merges them across reads (Q471, Q472)

This reverses CHD-633's rule that only reports from one read merge. A
trackpad in Ghostty sends each report in its own read, so at 240 reports
a second every report still dispatched on arrival. Each one rebuilt and
laid out the tree to hit-test against current geometry, 106-137 settles
a second, with the main isolate 84-92 % busy. The owner chose on Q471 to
merge across reads, and on Q472 to go on until a fast swipe reaches
60 frames a second.

`runApp` now keeps wheel reports and schedules a frame. When the frame
timer fires, the kept reports are merged by `coalesceWheel`'s rules (same
cell, modifiers and direction) and dispatched, and then the frame is
drawn. A report that arrives with no frame due goes through a zero-wait
timer, so a slow wheel is not delayed; a fast one waits at most one frame
interval. The merged report is hit-tested against the geometry current at
its dispatch, just before the frame it causes, which is what the person
sees then. The previous frame left that geometry settled, so routing needs
no rebuild, and each frame pays one build and layout whatever the report
rate. CHD-633's rule that a report is routed against current geometry
stays. Runs that differ in cell, modifiers or direction are dispatched in
order in the same frame. Any other input that arrives while reports are
kept dispatches them first, including the early input replayed at
startup and an escape-timeout flush, so input order is exact. Suspend and
exit drop kept reports, as they drop the parser's pending input.

Measured under `dart compile exe` with the launcher's VM flags in a
120x40 pty, over a resumed 5830-entry session, at 240 reports a second
one per read, medians of five interleaved runs: 43.5 to 58.2 frames a
second, the p95 gap between frames 34.9 to 21.6 ms and the longest gap
72.5 to 26.6 ms, a key typed while scrolling p95 53.2 to 27.9 ms. At
120 a second, 57.3 to 59.3 frames a second. Input settles fell to
11-17 a second and the main isolate to 45-62 % busy. What is left of a
frame is mostly the transcript's per-layout `_content` and
`SelectionScene.collect`, a few ms each.

## CHD-665: a list item built only to be measured keeps nothing and shapes no selection

Resuming a long session drew nothing for seconds. Measured under
`dart compile exe` with the launcher's VM flags in a 120x40 pty, over
generated sessions of 346, 2890 and 5830 transcript entries resumed through
the Dart fake: the first frame took 0.84, 4.2 and 8.4 s, and 99.9 % of it
was layout. The transcript gives the list no `itemExtentBuilder`, so
`RenderListViewport` builds and measures every item before it draws, about
1.45 ms an item. Reading and folding the record, the agent's startup and
building the transcript took 0.15-0.39 s together. Keys typed after the
first frame waited at most 38 ms. Keys typed during startup waited for the
whole measure, up to 8.7 s, and then arrived in one burst.

Each item measured out of sight also kept the selection source its build
made, for as long as its entry lived: 563 MB of live old generation after
the first frame at 5830 entries, a 659 MB footprint growing about 2.5 MB a
second while typing.

`ListView.isMeasuring(context)` tells a list item, and anything inside it,
that it is being built only to be measured. The viewport asks the new
`ListChildManager.measureItemAt` for such items. Adding a member to that
exported interface breaks an implementer outside the package; the list
element is the only one, and chord_tui is 0.x. While measuring, the
transcript makes no selection source for the item, and so keeps none.
Sources of items that were drawn are still kept after they scroll away,
because a source made again would give the item's code blocks and Markdown
nodes new ids, and a selected code block, the code picker's place or a
held selection in them would point at ids that no longer exist. A
selection shape made while measuring leaves out its selection fragments,
since an item's height needs only its rows and glyphs; a measured shape is
therefore never reused to draw. Heights measured this way equal the drawn
ones.

Medians of three runs, at 346 / 2890 / 5830 entries: the first frame
842 / 4238 / 8430 to 725 / 3297 / 6273 ms, the footprint at the first frame
105 / 367 / 659 to 55 / 74 / 100 MB and flat while typing. GC inside the
first frame rose from 625 to 846 ms at 5830 entries: with the old
generation small, the same allocation crosses its threshold more often,
in pauses of at most 4-10 ms. Every item is still laid out before the first
frame. On Q473 the owner chose to draw at once and measure the rest later;
that is CHD-666.

## CHD-666: a list measures only near its view and estimates the rest (Q473, Q474, Q475)

After CHD-665 a resumed 5830-entry session still waited about 6 s for its
first frame, because `RenderListViewport` measured every item of unknown
height before drawing, and keys typed during startup waited with it. The
design is `docs/design/CHD-666.md`. The owner accepted an approximate
scrollbar until heights are known (Q473), chose to measure only near the
view, never the whole history in the background, with Home and End exact
(Q474), and chose `↓ ~N lines below`, the tilde only while part of the
count is estimated (Q475).

A list counts each unmeasured item at the mean of the measured heights.
Each layout measures the view, a page above and a page below, and every
item a move of up to four pages passes, so line, page and wheel steps land
exactly and scrolling up from the tail leaves no estimate below. A longer
move is a jump: Home, End, `jumpToAnchor` and the code picker's reveal
place their item exactly and measure only their own page. Every explicit
jump keeps one pinned target that layout places by item, whether it was
asked for at once or from a scroll listener; a first fix per case kept
opening the neighbouring case, so the target is one path. `jumpToAnchor`
never resumes following by itself, so "go to its call" and the code reveal
keep their place when the target is the last screen; End follows. An
estimate is replaced only out of sight, so the view never moves by
itself. Items below the view whose version dropped, as when a turn ends
while scrolled up, are measured again in the next layout up to about four
pages; only a longer turn leaves the tilde until the view comes down. Lists
that read every row, pickers with their own rows and no
`itemExtentBuilder` and the background work log, pass
`ListView.builder(measureAll: true)` and measure everything as before;
long resume and file pickers keep that cost.

Measured under `dart compile exe` with the launcher's VM flags in a
120x40 pty, over generated sessions of 346, 2890 and 5830 entries resumed
through the Dart fake, medians of three interleaved runs, before and
after: spawn to the first transcript frame 825 / 3220 / 6648 to
169 / 223 / 404 ms, the frame itself about 20 ms at every length; keys
typed during startup p95 289 / 2837 / 5869 to 16 / 18 / 19 ms; wheel at
60 and 240 reports a second through unmeasured history held 59-60 frames a
second; idle after the first frame measures nothing. Keys after the first
frame, Home, End and footprint stayed as they were. After Home on a long
history the estimated count below can be off by tens of percent and
changes as pages are measured; an app-given height estimate would narrow
it if it is wanted.

## CHD-669: adapters at their latest release; /fast on codex's Speed (Q476, Q477)

Every registry agent moved to its latest release on 2026-12-16;
agoragentic left the ACP Registry and left chord's catalog with it.
codex-acp 2.16.0 replaced its two-value `fast-mode` option with a Speed
select of off, fast and ultrafast, listing only what the model offers.
The owner chose (Q476) that `/fast` keeps toggling between off and fast;
from ultrafast it sets off, and ultrafast is chosen only in the agent's
options picker. A model offering no fast speed is refused as before.

claude-agent-acp 0.117.0 holds a steer itself until the next tool
boundary instead of cutting open calls, so chord's own hold of a steer
to claude while calls are open is no longer needed for ordering. The
owner chose (Q477) to keep it: the steer stays queued in chord, and Esc
can take it back, until the calls end.

claude-agent-acp still logs "Unexpected case" for Claude Code's
`task_summary` and `post_turn_summary` messages at 0.118.0 (upstream
issue #1532); it is a stderr line only, and chord has nothing to change.

## CHD-670: every adapter at its latest stable release (Q478)

The owner chose (Q478) that every agent chord launches runs its latest
stable release, none at a preview. `tool/registry.dart` takes each
agent's name, launch words and environment from the ACP Registry as
before, but pins its package at the latest stable release on its own
index: npm's `latest` tag, or PyPI's `info.version`, which PyPI orders
not yanked first, then final, then by PEP 440; either is refused when it
is a prerelease or yanked, which means the project has no stable
release. The version the registry lists no longer decides, so a registry
that lags or lists a prerelease cannot move a pin; resolution is
automatic, with no list kept by hand. On 2026-12-22 that pinned grok at
1.0.116 (the registry listed 1.0.118, an npm alpha) and seven agents
past the registry's lagging versions.

Qwen Code's registry entry dropped `--experimental-skills`: from 0.30.3
the flag is hidden and ignored, as skills are on by default.

claude-agent-acp 0.119.0 sends Claude's narration between tool calls as
`agent_message_chunk`, part of the reply, and sends each thinking block
whole once its signature arrives, no longer delta by delta. codex-acp
2.16.1 sends the command Codex runs, shell wrapper included, as a
command approval's `rawInput.command`, so chord's request shows
`/bin/zsh -lc '…'` where it showed the bare command; titles still drop
the wrapper.

# Decisions of the Blood app

The entries of the port to Blood, from the local repository it was written in
(CHD-858). A path under `blood/` in them is the same path from the root of
this repository now; `docs/upstream/`, the drafts to Blood's authors, is not
in it. "Tried" names a program that was kept there under
`design/evidence/<key>/trials/`. An entry with a question's number is the
owner's. New entries go at the end.

## CHD-674: decided by the owner before the design

chord is ported to Blood in `blood/`, a local git repository that is neither
merged nor pushed for now. The screen stands on `pkg/tui` plus a general layer
of our own. Nothing is decided about the future of the Dart app.

## CHD-674: three packages, and the compiler keeps the pure one pure

Options: one package with namespaces; three packages; one per area. Chosen:
`core` (`caps: []`), `cellkit`, `app`. A package boundary stands only where the
compiler then enforces something: `core` cannot reach a clock, a file or a
process, and `cellkit` cannot name chord. Consequence: `cellkit.Now` and
`chord.session.Now` are two types, turned into each other in `chord.main`.
Tried: `runtime/entries`, `interface/seam`.

## CHD-674: a Flutter-shaped tree is not ported

The Dart framework keeps state across rebuilds in elements. In Blood state is
the app's own struct, `tui.View` is declared afresh each frame, and only laid
out rows are cached. Closures cannot be stored, so widgets are functions, not
objects.

## CHD-674: our own loop instead of `tui.run`

`tui.run` has no step for canvases and gives the app neither its runtime nor its
host, so no title, clipboard or editor. Options: `tui.run` with the transcript
as thousands of `v.rich` rows; a patched `tui`; a loop of ours over its public
`Runtime` and `Host`. Chosen: the last, about 190 lines. It must follow `tui`
when that changes. Tried: `framework/loop`, `runtime/window`.

## CHD-674: a frame is fit, draw, paint

Only `fit` changes state. The compiler refuses a call whose closures change what
another reads, and `tui` may run `draw` several times a frame. Heights are
therefore worked out by our arithmetic, not asked of `tui`.

## CHD-674: a list of rows drawn into a canvas, not a widget per row

`tui` lays out every node each frame. `List` keeps rows for the entries near the
view and paints cells. `tui.VList` serves as it is for the arithmetic. Selection
is by entry id and copy offset, so rows may be dropped under it. Tried:
`framework/list`, `framework/bench`.

## CHD-674: Markdown from `pkg/md`'s events, not its ANSI

`md.to_ansi` leaves long words whole and has to be rendered again for each
chunk. `md.EventStream` holds text back after a possible forward reference.
Chosen: `md.parse_events` from the last top-level block on. Link definitions,
which `md` does not report, are read beside the parser and drawn as written, as
in the Dart app; one inside a quote or a list works but is not drawn. A link to
a later definition shows its brackets until the reply ends. Tried:
`framework/markdown`.

## CHD-674: a text area of our own over `ui.doc`

`tui.TextInputState` has no selection, no placing of the caret, no soft wrap,
and drops CR. `ui.doc.Document` gives edits, undo and mapped selections. `Area`
keeps a second copy of the text, as `ui.doc` lends no view of it. Tried:
`framework/area`.

## CHD-674: two differences in what a selection copies

Blank rows between blocks copy as `\n\n`, where the Dart app gives `\n \n`; code
inside a quote or a list copies as its source, without the frame. Both give
better text to paste.

## CHD-674: actions are an enum, and no widget has focus

The Dart app binds strings through widgets. Here one table over an enum gives
dispatch, the keybindings file, hints and the panel, and the contexts that hear
a key are computed from the state. `tui.KeyChord` knows one stroke and no key by
its place; `ui.KeyRouter` belongs to the desktop package. Tried:
`interface/keymap`.

## CHD-674: what a build cannot do yet has no key, hint or row

While the port is incomplete the shortcuts panel is shorter than the Dart app's.
The keybindings file is still checked against every action, so one file serves
both apps. The other way, a panel of keys that do nothing, was set aside.

## CHD-674: one pure step for a session, and the screen follows it

The Dart app's conversation is an object with futures. Here `Session.step` takes
an event and the time and returns acts; `chord.main` carries them out. Waits live
in the session alone, answers name session, wait and option, and no key clears a
box or a draft by itself: the state's change does. Tried: `runtime/session`,
`interface/seam`.

## CHD-674: one thread for all processes, state on main

Options: two threads per agent; one I/O thread; everything in the terminal's
loop, which takes no other descriptor. Chosen: one I/O thread asleep in a poller,
owner of every process from start to reaping. State is on one thread and needs
no lock. It stands on our own spawn code (Q482, below). Tried: `runtime/io`.

## CHD-674: the end of an agent is its exit

Not the end of its stdout: a grandchild may hold the pipe, and an agent may close
it and live. What is left in the pipes has 1 s, as in the Dart app.

## CHD-674: main parses the agent's lines

Folding chunks on the I/O thread was cheaper in a trial, but routing needs the
session's state. Main parses at most the held batch in a frame. To be measured
with real rows in CHD-678.

## CHD-674: raw JSON stays text

Params, results and unknown parts are kept as the text that came; typed views
hold only what chord reads. A record therefore keeps the agent's own bytes, where
the Dart app encodes them again. Both apps read both. Tried: `runtime/record`,
`runtime/wire`.

## CHD-674: settings are read in CHD-675, not CHD-689

`chord agents --json` prints the problems of both settings files, so every key
has to be checked from the start. CHD-689 keeps writing them and the keys that
belong to later screens.

## CHD-674: the start page has no typed filter

CHD-681 names one; the Dart page has none. Read as the `offeredAgents` setting.

## CHD-674: MCP by hand over `pkg/http`

Blood has no MCP package, and `serve_handler` answers inside the handler, while
a tool may wait minutes for a person. Chosen: `http.Reactor` on its own thread
with an event stream for each waiting call. Tried: `runtime/mcp`.

## CHD-674: limits the team invented, all open to change

16 ms between frames; 1 MB of lines held for one agent; rows kept for 8 entries
around the view; 1000 undo steps; 2 s for a blocked terminal after a signal;
8 MB of unread output in `chord acp`, the only one never run. An entry's 4 GB is
a consequence of 32-bit offsets.

## CHD-674, Q482: agents are run by our own code over std's `ProcSys`

`std.sys.IoChild` hides its descriptors and cannot be woken from a read to write;
std cannot wait for a child's exit in a poller on Linux. Options: our own spawn;
`IoChild` with two or three threads per agent, for
which nobody has shown a way to write while another thread reads, and whose
`waitpid` reaps the child before its group can be killed safely; waiting for
Blood. The owner chose the first. Consequence: about 150 lines to keep up. How
Linux tells the exit is CHD-698's to choose. Tried: `runtime/io`.

## CHD-674, Q483: JSON-RPC by our own `Peer`

`pkg/jsonrpc` refuses fractional and very large ids, an answer whose id is `1.0`
and the error code `-32000.0`, which the Dart app takes, and its server answers
only inside the call, while a permission waits for a person. The owner chose
about 180 pure lines of our own. Tried: `runtime/wire`.

## CHD-674, Q484: a crash of chord may leave agents behind

The Dart app closes its agents on a crash and shows a crash screen. A Blood trap
runs no code of ours, an `atexit` handler included. Options: accept it and ask
Blood for a hook; a helper process per window; accept it for good. The owner
chose the first. **Given up for now**: agents get only the end of their stdin; one
that hangs, or a grandchild, stays. The helper comes back into question if that
is seen with real adapters; it kills only the groups it was told of. Tried:
`runtime/trap`, `runtime/agent`.

## CHD-674, Q485: the decoder's faults are accepted until Blood mends them

Options: accept; read the raw bytes in our loop; a patched copy of the package.
The owner chose the first. **Given up for now**: without kitty's keys ctrl+j sends
the draft, where the Dart app starts a line; a paste over 1 MiB, or with a ctrl+c
byte in it, is dropped and named in the status line; after 5 s of silence inside
a paste the rest arrives as keys, and a line end in it sends the draft. Our loop
moves the deadline on at each read, so a slow paste without such a silence stays
whole. Tried: `interface/keys`, `framework/loop`.

## CHD-674, Q486: 9 highlighted languages at first, then lexers of our own

`pkg/syntax` has 9, the Dart app 192. Options: those 9 and later table-driven
lexers in `cellkit`; the 9 only; `pkg/tree_sitter`, which ships no grammars and
needs tables, scanners and queries for each language. The owner chose the first.
**Given up for now**: every other language is plain. HTML and Markdown do not fit a
table and need lexers of their own. The later work is CHD-697, and it goes on until
the Dart app's languages are reached.

## CHD-674, Q487: gaps are reported to Blood's authors, drafts first

The drafts stand in `docs/upstream/`. The owner reads them
before anything is posted.

## CHD-674: macOS only for now

The owner's. The port is built and checked on macOS. Everything about Linux, the
exit of a child included, is CHD-698's.

## CHD-674: the port is finished when nobody notices a difference

The owner's. What the answers to Q482 to Q487 give up is where the port begins,
not where it ends. The design's §13 lists every difference known with the task that
closes it; if Blood has not mended a cause by then, our own code does. CHD-699
takes what no other task closes.

## CHD-674: pastes and ctrl+j by a filter before the decoder

Found after Q485 was answered: 40 lines before the decoder close all four faults
without touching the package, so CHD-677 can take them with the loop. Set aside:
waiting for Blood, and a patched copy. Tried: `framework/paste`.

## CHD-674: a selection copies as in the Dart app

Takes the place of "two differences in what a selection copies" above: better text
to paste is still a difference. CHD-684 copies blank rows as `\n \n` and quoted code
as it is drawn. For the same reason undo keeps the Dart app's 100 steps, not 1000,
and a drag past the edge does not scroll.

## CHD-674: the I/O thread ends chord, whatever else is stuck

The trials let main join a thread that waited for main, and had nothing against a
close, a join or a flush that never returns. Options: a deadline on main; a thread
of its own for the watch; the I/O thread, which makes no blocking call. Chosen: the
last. It starts stopping agents at the first trigger, holds one deadline of 15 s,
and ends the process itself if that passes, or after 1 s, as in the Dart app, when only the
terminal is stuck; this takes the place of the 2 s among the limits above. The contract is in the design's §11; it has not been run.

## CHD-675: the leave contract, written again

Takes the place of "the I/O thread ends chord, whatever else is stuck" where the
two differ. The first text had been neither run nor read by a second person. On
paper it left the 15 s without a guard once main joined the thread, gave the
thread a signal without its number, and ended otherwise than the Dart app: a
quit followed by TERM left with 0, a lost terminal counted as SIGHUP, a slow
frame looked like a stuck terminal, and a forced end showed a status in place of
the signal.

Chosen: the I/O thread alone ends the process, in a normal end as in a forced one.
Main cleans up, says so and waits; the thread looks for a signal once more and
decides. It reads the signals' numbers from the descriptor of std's watcher, the
only source, and nobody else may read there. The first real signal decides at
any time before that last look. Set aside: main ending the process, as two sides
could then end it at once; a queue of the thread's own for signals, which missed
one that came before it was open; a thread of its own for the watch, one more
thing to stop; and a status in place of the signal, which a parent can tell
apart. Tried: `design/evidence/CHD-675/trials/leave`.

A terminal that takes no output has no rule of its own. The first text ended
chord after 1 s, said to be the Dart app's way. Measured, the Dart app stays, its
agent with it, until the output is read: 25 s in two runs. Ours stops the agents
at once and gives up at 15 s.

The 15 s have no counterpart in the Dart app's window, whose agents take 6 s at
most each. They only guard against hanging. **What stays**: `posix_spawn` is
synchronous, so a program on a hung disk stalls the thread while it starts, and
in that moment nothing guards the end.

## CHD-675: a crash of the Dart app is not copied

The port is to work for a person as the Dart app does, but where that one falls
over with a stack trace there is nothing to match. Known so far, all in the
settings and `chord agents`:

- a number beyond a double (`1e999`) as an item of a list in the settings: the
  Dart app crashes, ours shows `Infinity` as the item and goes on;
- `chord agents -=x`: `Bad state: No element` and status 1 there, the refusal of
  an unknown option and status 2 here;
- output nobody takes, as in `chord agents | true`: a `FileSystemException` and
  status 1 there; here chord dies by SIGPIPE without a word, as other commands do,
  or names the error with status 1 when stdout is closed;
- an argument that is not UTF-8;
- a working directory that has been deleted.

## CHD-675: an argument with half a surrogate pair is refused

`ED A0 80` and its like are not valid UTF-8. The Dart app takes them, ours says
`chord: argument 4 is not valid UTF-8` and leaves with status 2, as for any other
such argument. This is no crash of the Dart app but a difference, accepted
because no keyboard and no completion of a shell writes these bytes.

## CHD-675: `posix_spawn` declared by us, beside std's `ProcSys`

std's `ProcSys` binds only `posix_spawnp`, which hands a script without `#!` to
`sh`; the Dart app says `cannot start ./x: Exec format error`. Options: one
symbol in an extern service of our own; more scripts starting than in the Dart
app, written down as a difference. Chosen: the first, within the spawn code that
is ours anyway (CHD-674, Q482). Consequence: the search of `PATH` is ours too.

## CHD-675: a colon in the working directory's name does not split `PATH`

With `PATH=.` in a directory called `a:b` the Dart app makes the entry absolute,
joins the list and splits it again at that colon. So it may not find the program,
or start another one of that name from `a`. Ours looks where `PATH` says. A
fault of the Dart app, not copied.

## CHD-676: every kind of update is folded now, whatever task draws it

`chord.transcript` folds all that the Dart app's `applyUpdate` does, compactions,
subagents and their messages included, though CHD-692 draws them. Set aside:
folding a kind with its screen. Then the same recorded traffic could not be fed to
both apps and the results compared, and each later task would reopen the reducer.

## CHD-676: the agent's messages are rewritten as in the Dart app

No text of the design named `enrich.dart` and `enrichers.dart`, which fill in what
adapters leave out before the reducer sees it. The same reducer alone would draw
real agents differently. What tool calls, permissions, subagents and the mode need
is ported here; questions are CHD-692's, costs and a model's window CHD-689's.

## CHD-676: forms are not offered until they can be shown

`initialize` declares what the Dart window does but `elicitation`. An agent that is
told nobody takes a form may ask in words; one that is told chord does would hear
cancel each time. CHD-692 adds it.

## CHD-676: Esc on a permission is decided in the session

An answer without an option lets `Session.step` pick by kind: the first
`reject_once`, else `reject_always`, else cancelled. So no caller can pick by place,
as a trial did and allowed a tool. An option that was not offered ends the request
as cancelled. The Dart app leaves the agent without an answer there; no key can
send one.

## CHD-676: the starting permission mode comes now, model and effort later

Main's. A person who asked for plan must not get an agent that may do more, and a
line on stderr is easily missed. An agent that lacks or refuses the mode is treated
as in the Dart app: the transcript says so and the session goes on.

## CHD-676: a fourth package, `cells`, for what `core` and `cellkit` both need

Takes the place of "`core` depends on `std` alone" in "three packages". The Dart
transcript keeps a command's output as a screen would leave it: cursor moves and
erasing carried out, the last 30,000 characters kept. That needs the width of a
character, and the table stood in `cellkit`, which `core` may not know.

Chosen, and agreed with main: `cells`, `caps: []`, on `std` only, with the width
table and this folding of output. `core` and `cellkit` depend on it and still not
on each other. Nothing goes in that only one side needs.

Set aside: `core` on `cellkit`, which brings `tui` and `terminal` with it from
CHD-677 on; a second table in `core`, as two would have to stay equal; raw output
in the transcript, folded when drawn, as the limit, the records and `chord acp`
would then differ from the Dart app; `std.text`'s widths, which differ for some
characters; Blood's `pkg/vt`, whose screen has a fixed size, which a command's
output does not have. Tried: a package with `caps: []` cannot lock `vt` at all, as it asks
for `.Env`, granted or not (`CapEscalation: Env in vt`).

## CHD-676: two differences in rewriting, kept

Both need input that no agent we know sends, and touch that one message only.

- The Dart app matches the answer to a mode change by the id's text before
  JSON-RPC is looked at: `1.0` for our `1` fills in no mode, while an answer
  without `jsonrpc` does. Ours goes by `Peer`, which alone decides what is an
  answer. A second way of matching ids was set aside.
- A `rawOutput` nested more than 1000 deep is left as it came, and that call's
  title is not remembered. The Dart app reads it.

## CHD-676: a result written out with indentation stops at 256 MiB

A `rawOutput` becomes a call's content as indented JSON. A line of 4.4 MB, nested
1000 deep, would grow past 4 GB that way, where a `str` traps and chord ends. The
bound is ours; the Dart app has none. Past it the message goes on as it came. A flat
line of 32 MiB, the longest the framing takes, stays under it.

## CHD-676: a cast error of the Dart app is not copied as words

An agent that answers `session/new` without a text `sessionId` fails to start in
both apps. The Dart app shows `type 'Null' is not a subtype of type 'String' in type
cast`; ours says `The agent answered session/new with {…}.`, the words both use for
an answer that is no object. As with its crashes, there is nothing to match. The
same goes for any other such error that leaks.

## CHD-676: an option id that means both yes and no is never sent

An agent may offer `allow_once` and `reject_once` under one `optionId`. The Dart app
sends that id for Esc, which the agent can take for a yes. Ours sends an id only if
all options that carry it are of one side: they allow, they reject, or their kind is
unknown, which the person can still choose as in the Dart app; else Esc looks at the next rejecting
option, and the request ends as cancelled. A difference on purpose: nothing but the
person's choice may allow a tool. No agent we know does this.

Two more, both while a session starts in a mode: a current mode that is no text
counts as none; and a prompt from elsewhere whose `messageId` is no text starts no
work, where the Dart app throws and never says that the session is ready.

## CHD-676: a setting still being changed when the agent ends

The Dart app tells of the failed change before "The agent exited." when the pipes
end first, and after it when the exit is read first; the two race there. Ours always
does the former, as the session is not told which came first. Set aside: passing
that order on from the host, for one line above or below another.

## CHD-676: subagents nest 100 deep at most

An agent that announces one subagent inside another 3000 times crashed the
transcript, and 1000 times the interim `:state`, as every walk over them calls
itself for each level. Chosen: one announced by a subagent at level 100 is placed
beside it, not under it, and shown as any other. This also protects what later draws the tree. Set
aside: treating it as one of an unknown parent, which both apps drop without a word;
walks without recursion, which each later walk would have to follow; and
leaving it, as a crash ends chord and may leave agents behind. The limit is ours;
no agent we know nests more than a few levels.

## CHD-677: links are data, and no OSC 8 reaches the terminal

CHD-674's `Rows` had links painted on cells with `terminal.link_slot`. The Dart app
writes no OSC 8 anywhere, so a terminal would underline or open what it leaves
alone there. The address stays in `Rows`, for what a click may do later.

## CHD-677: a reply is drawn again when its set of definitions changes

Takes the place of "drawn once more when it ends", and of "when a definition's line
is whole" in the design's §13, row 9. Run, the Dart code reads the unfinished last
line too: `[d]: h` already makes the link, and one that becomes invalid while it
arrives turns back into brackets. Ours does the same. Cost: the whole reply once a
frame while such a line arrives.

## CHD-677: colours in a command's output come with CHD-678

The Dart app turns SGR into styles (`parseAnsi`). `cellkit` strips them in this
task; the tool looks that need them add it.

## CHD-677: bidi controls go to the terminal, as in the Dart app

`cellkit` drew a space for U+061C and U+2066 to 2069. The Dart app sends them, so a
terminal that applies bidi would show the text otherwise. Ours sends them too. The
risk is the same in both apps: an agent's text can reorder what a person reads, a
permission request included. Ending that is a matter for both, not a difference to
make here.

## CHD-677: the encoder's cursor move after a doubtful grapheme stays

Blood's encoder moves the cursor to the next cell after each grapheme whose width
terminals disagree on: emoji, joined clusters, bidi controls. The Dart app does not.
Where the terminal agrees with our widths the screen is the same. Where it does not,
the rest of the row should stand shifted in the Dart app and in its column in ours;
that is read, not seen in a real terminal. Set aside: matching the Dart app's bytes,
which for the clusters means changing Blood's encoder, and would only bring the
shift back.

## CHD-677, Q490: text is split into characters by our own code

`std.text.next_grapheme` differs from the Dart app's `characters`: it joins a linker
to the next Indic consonant without looking at what stands before, and it seems to
follow a newer Unicode. Khmer, Burmese, Javanese and Balinese differ in ordinary
words, so rows and the caret would. std lends no tables. Options: our own splitting
on a generated table with the Dart app's version of the rules; leaving it and
reporting the bug; cutting again what std joins too much, which needs most of the
tables and still differs in places. Chosen: the first, answered by main as the
owner's delegate, to be confirmed by the owner. So it stays behind the one function
`cells.grapheme_end` and can be taken back there. The bug is drafted as a report for
Blood.

## CHD-677: a paste whose Esc came alone is still a paste

A slow line can cut a paste's opening mark after its first byte. The Dart app gives
out the Esc after 30 ms and then types the paste as keys, line ends included, which
could answer a request. Ours gives out the Esc too, but takes `[200~` right after it
as the opening, however late. A difference on purpose: pasted text never acts as
keys. A `[` typed by hand after Esc waits no longer than the decoder waits for an
unfinished sequence.

## CHD-677: a whole opening mark always opens a paste

`ESC [200~` in a row, outside a paste, opens one whatever sequence was unfinished
before it: alt+shift+O, half a mouse report, a reply the terminal never ended. The
Dart app types some of those pastes as keys. A difference on purpose, for the same
reason as the one above, and one rule in place of a list of cases. C1 characters
typed as keys are dropped by Blood's decoder; no keyboard sends them.

## CHD-677: after a stop from outside, ours goes on working

Stopped with SIGTSTP and brought back with `fg`, the Dart app stays without raw mode
and without a new frame, and echoes a paste. Ours takes the terminal again, draws,
and keeps the draft; std does it. A fault of the Dart app, not copied. Also accepted
with it: std puts the extended keys on again at once, where the Dart app does not
ask the terminal anew.

## CHD-677: `List` stands on two `tui.VList`s, with the Dart app's rules round them

Tried against the Dart list, 1,200 cases of 24 frames: `tui.VList` alone differs in
68,244 of 442,756 lines, since it moves by rows it only guesses. One PageUp from the
end skips ten entries nobody has seen, and "lines below" counts otherwise. So what is
measured, what holds the view and how steps land are ours; the sums are `VList`'s,
one for the measured heights and one for the entries not yet measured. No difference
is left. Set aside: sums of our own, as exact, 379 lines against 400, slower on every
frame (307 against 122 us unchanged at 50,000 entries) but a resize and the first
layout, where two trees are filled anew (1.5 and 3.6 ms there; single runs).

## CHD-676 Q488, CHD-677 Q489: the Dart app's bugs are copied

The owner's, and the rule for the whole port: the Dart app is not touched, its bugs
are recorded on the board and nowhere mended, and where the port behaves the same,
that is parity and stays. So the permission requests that get no box and "Working"
that stays (Q488), and a key that answers a request whose choices are out of the
window (Q489), are as in the Dart app, and tests pin them. Such a bug is not asked
about any more: it is copied and named in the task's report.

## CHD-677, Q490 is confirmed by the owner

Text is split into characters by our own code, as decided above.

## CHD-677, Q491: Markdown is parsed by a port of the Dart app's parser

Takes the place of "Markdown from `pkg/md`'s events". Tried, structure only:
`pkg/md` differs from `package:markdown` 7.3.1 in 4 of 2779 sections of real files, in
60 of 8169 cuts of them and in 865 of 3000 generated texts. Part of that can be
corrected round it; where some lists, quotes and tables begin and end cannot, nor can
definitions inside containers be drawn. Options: a port of the Dart parser with only
the rules the app switches on; `pkg/md` with corrections and a second reader; `pkg/md`
nearly as it is. Chosen: the first, answered by main as the owner's delegate, to be
confirmed by the owner. It stands behind one interface of blocks and spans, so that
`pkg/md` could take its place. We keep it up ourselves.

## CHD-677: the list's selection is its own until CHD-684

In the Dart app one selection spans the whole window, the transcript, the text under
it and the draft. The mouse comes with CHD-684, and with it the window's selection;
`List`'s functions for it are opened again there.

## CHD-677: uses of link definitions add at most 16 MiB to one text

A definition with an address of 256 KiB used 16,384 times fits in a reply of 320 KiB
and would be drawn as 4 GiB, where a `str` traps and chord ends. Counted in the order
of the text, what such uses add stops at 16 MiB; later ones stay as written, as if
nothing defined them. `cmark` bounds the same thing. The limit is ours, and no reply
we know comes near it.

## CHD-677: a growing reply always looks as if drawn from nothing

The Dart app settles blocks while a reply streams and sometimes too early: `> foo`, a
line with `*`, then `*bar**` leaves two blocks there, where the whole text gives one
quote. What it shows hangs on where a frame cut the text, so there is no one answer to
copy. Ours equals the Dart parser's reading of the same text from nothing, at every
cut.

## CHD-677: the colours of code stay as `pkg/syntax` can give them

With a table for each language and a few rules round it, 89 (shell) to 100 (JSON,
diffs) in 100 characters of real files have the Dart app's colour. The rest needs
lexers after that app's grammars, CHD-697. The owner's: that task comes after the
whole port and may not be done; until then other languages stay plain and the small
differences in these are accepted.

## CHD-677, Q492: the text area keeps its own text and steps

Takes the place of "a text area of our own over `ui.doc`". Tried: `ui.doc` widens
every edit to characters as `std` splits them (44 of 1,879 single deletions in texts
of odd characters take more than asked, and it cannot be turned off), undo puts the
caret at the edit and not where it was, and it lends no view of its text. Options:
one text and two lists of steps of ours, about 30 lines; `ui.doc` with every edit
given as the whole text, about 200 MB after a paste of 1 MB and 100 letters; `ui.doc`
as it is. Chosen: the first, answered by main as the owner's delegate, to be
confirmed by the owner. How many steps, what is one step and where the caret goes on
undo and redo are the Dart app's.

## CHD-677, Q493: very large rewrites are paired as `pkg/diff` pairs them

`pkg/diff` ends its exact search after a fixed number of steps and goes on coarsely;
it has no setting. Of 72 generated texts 13 differ from the Dart app, all with 3,000
lines or more and about 2,900 added and removed: other lines are paired, and in 8 the
counts are off by 1 to 25. Up to 2,000 lines none does. Set aside: a search of our own
for those cases, about 60 lines. Main's, as the owner's delegate, to be confirmed by
the owner: the diff is still a correct one, almost nobody meets such a rewrite, and
the Dart app stands still for 0.4 to 3.1 s in each.

## CHD-677: a request shows all its options, also where one wraps

In the Dart app the box is a row short when an option takes two rows, and leaves the
last one out, often the refusal; with the highlight on it neither is on the screen.
It comes and goes with the keys pressed before. Ours shows every option. By main's
word a shared bug is not mended, but none is built in on purpose either, and this one
hides how to say no.

## CHD-677: idle, the I/O thread is woken once a second by Blood's runtime

A wait inside a `scope` looks each second whether the scope was cancelled, whatever
timeout it gets (`std.sys.CANCEL_POLL_BACKSTOP_NS`); a program that only waits shows
it, 11 switches in 10 s against none outside a scope. Main sleeps and nothing is
written. Left so: about 10 us of CPU a second, and the way round it is a kernel call
of ours past std. A draft for Blood names it.

## CHD-678: a wrapped line is cleaned before its indent is taken off

The Dart app's `wrapLines` splits the text into lines, takes each line's indent off and
drops controls and broken escapes last. Ours cleans the whole text first, as `Rows` does
with everything (CHD-677, A4). Two things differ, both only in text with controls or a
broken escape in it: blanks at the start of a line and with them where a later tab ends
(BEL, two blanks, `a`, a tab, `b`), and an escape that runs over a line end, which goes
whole here and leaves its text standing there (`ESC ]` and its end in two lines). Set
aside: a second order of cleaning for this one path. A command's output does not get this
far with controls in it, and no agent we know sends them in other text.
`tool/compare/ansi.dart` leaves those cases out of its `line` part; its `word` part keeps
them.

## CHD-678: a reply right after a Remote Control turn stays one entry

When the first piece of such a reply is read together with the turn's answer, the Dart app
shows the reply as two entries (5 of 5 runs); with a pause between them it shows one, as its
own test expects. Ours always shows one. Seen on the screen, the cause not traced. Set
aside: copying it. A bug that both share stays, but none is built in on purpose (CHD-677,
the request's options), and this one hangs on how the pipe was read. To see it: `remoteafter`
and `remoteafter late` in `evidence/CHD-678/player.ts`.

## CHD-678: a compaction right after a turn says `while idle` however it was read

The same race as in the entry before. A compaction the agent starts by itself after a turn,
read together with that turn's answer, is `Conversation compacted` in the Dart app and
`Conversation compacted while idle` in ours; 30 ms later both say `while idle`. By its code
the Dart app has not closed the turn yet at that moment (`_opensUnasked`); read, not traced.
Ours stays, for the same reason. To see it: `idlecompact`, `idlecompact-soon` and
`idlecompact-late` in `evidence/CHD-678/shots.txt`; the golden is `idlecompact-soon`.

## CHD-678: a subagent that ends right after its turn has its row however it was read

The third case of that race. Where a subagent's end is read together with the answer that
ends the turn, the Dart app takes it as ended within the turn and shows no row for it; ours
shows the row, as both do 30 ms later. Ours stays, for the reason given for the reply after
a Remote Control turn. To see it: `agentends` in `evidence/CHD-678`. The rule for any more
of these: what came after the turn's answer is after the turn, however the pipe was read.

## CHD-678: the wheel goes by what the last frame showed

The Dart app lays the window out before each report of the wheel. Ours takes the places of
the last frame, so between news and the next frame a wheel over
where a new request is about to stand still scrolls the transcript. That is what the person
sees under the pointer, and the rule a key follows too (CHD-677, B3: a request has the keys
once it was drawn). Set aside: laying out before each report, which would count a request as
drawn that nobody has seen.

## CHD-678: the limits of the flood stay, and a paragraph gets none

Measured in the whole window at 120x40, one run: 64 MB in one line without a blank were
drawn after 49.6 s, the longest pause between two writes was 1.38 s, and a letter typed
meanwhile showed after 0.5 and 0.9 s. In CHD-677 the Dart app did not get there in 5
minutes, with the fake's flood of the same size; it was not run again. So 1 MB of lines held for
one agent and 16 ms between frames stay, and are no longer proposals. The rows for "8
entries around the view" of CHD-674 were never built: since CHD-677 `List` keeps those of the
entries in view, of a page above and below it, and of an entry that grows. That stays: 1000
rounds, some 5,000 entries, take 14 MB after 1 to 5 minutes idle, the Dart app 100 after 1 and
76 after 2 to 5. No other
number was tried.
The 8 MB of unread output is CHD-688's to measure.

A paragraph without an end is laid out whole for each frame, about 30 ns a byte, and passes
16 ms from some 500 KB on. Options: a bound per frame, with the rest shown later; none.
Chosen: none. No agent we know writes such a paragraph, both letters typed during the 64 MB showed
within a second, and a bound would show an unfinished screen in place of a late one.

## CHD-678: a part of a 24-bit colour over 255 counts as 255

The Dart app passes `38;2;300;0;0` on as it came, and what shows is up to the terminal. A
colour here is three bytes, so ours is cut to 255. No program is known to send one.
`tool/compare/ansi.dart` cuts the Dart app's the same way before it compares.

## CHD-679, Q494: a paste goes into the draft while a request with a long option waits

When a request waits between turns and one of its options wraps, the Dart app drops text
pasted into the draft without a word, while typed letters go in. To see it at 80x24: end a
turn, let the agent ask with an option of about 100 characters, paste `ab`; the draft stays
empty. Ours takes the paste, as it does under every other request between turns. Set aside:
dropping it too, which loses the person's text and has no exact rule to copy: the Dart
framework hands a paste on only once its layout settles within two passes (`handlePaste`,
`host.dart:276`), and which windows settle varies (with Yes and No, 9x30 took it and 10x30 did
not). Main's, as the owner's delegate. The Dart fault is CHD-716. `tool/compare/prompt_cases.ts` makes no such
case.

## CHD-680, Q495 and Q496: a held key and a bound digit answer as in the Dart app

Under a permission request a kept-down Enter or digit answers, the next request too. To see it:
keep down the Enter that sends a prompt while the agent asks 0.6 s later. And the list of choices
hears Enter and 1 to 9 before the keybindings file: with `"1": "confirm:no"`, 1 allows the tool.
Both are the Dart app's faults, copied. Set aside for both: a repeat, or the same key again within
500 ms, does not answer; the file wins over the list. Main's, as the owner's delegate, after Q489:
what the port shares with the Dart app is parity. They are CHD-719 and CHD-720, and what is decided
there is done here too, so one function decides whether a key answers a request.

## CHD-680, Q497: a request is answered only once it has been seen

Since CHD-677 a key answers a request only after a frame has drawn it with the keys, and what
came in the same read as an answer is dropped. The Dart app does neither. To see it, let two
requests wait and send keys in one read: `11` allows both there, the second before it was on the
screen, and the first only here; `1abc` leaves `abc` in the Dart draft and nothing in ours. It
shows on a slow connection or when a program types, and the letters have to be typed again. Ours
stays: it only stops a yes to what nobody has seen. Set aside: as the Dart app. Main's, as the
owner's delegate; the Dart side is a comment on CHD-719.

## CHD-680, Q498: a keybindings file that the Dart app crashes on opens the window

With `"up up": "history:previous"` in Chat and `up` left at its default, the Dart app shows its
crash screen in place of a window: one key is the start of the other. Ours opens and `up` works
as usual; the longer sequence is never reached and nothing says so. Set aside: naming it as a
mistake, a message the Dart app does not have. Main's, as the owner's delegate, and the rule for
the rest of this task: where the Dart app crashes and ours works, ours stays and is listed.

## CHD-680, Q495 anew: a held key does not answer a request

This replaces what the entry on Q495 and Q496 above says of a held key; Q496, a bound digit, stays
as in the Dart app. The owner's: the port mends it. Under a permission request Enter and 1 to 9 do
not answer when the terminal marks them as a repeat, or when the same key was last heard less than
500 ms before. It counts wherever it was heard, so the Enter that sent the prompt counts, and each
ignored press starts that time anew. An ignored press does nothing else either. Arrows, j, k, Esc
and scrolling stay as they are. What a person notices: the same digit or Enter for two requests
within half a second has to be pressed again. Not covered: a terminal without repeat marks whose
first repeat comes 500 ms after the press or later. The Dart fault is CHD-719.

## CHD-680, Q499: a held key is told by 700 ms, not 500

This replaces the number in "Q495 anew" above; the rest of that rule stays. A Mac with nothing set
waits 500 ms before it repeats a held key and then sends one every 83 ms (read from
`NSEvent.keyRepeatDelay`, not measured with a key held down in a terminal), so the first repeat
fell on the old limit. Nor do repeat marks help: the window asks for kitty's keys at level 5, as
the Dart app does, which has none; one that comes is still heeded. What a person notices: the same
digit or Enter for two requests within 0.7 s has to be pressed again. **Not covered**: a Mac whose
delay is set to 0.7 s or longer. Set aside: to ask terminals for the marks as well, since every key
would then report its release, unlike in the Dart app; and 500 ms. Main's, as the owner's delegate.

## CHD-681, Q500: Tab does not put the list of agents out

On the Dart app's start page Tab moves the focus off the list: nothing is lit, and arrows, digits
and Enter do nothing until Tab is pressed again. To see it: `chord` with no agent named, Tab, Enter.
The port has no such focus and would have to build the fault in on purpose. Ours does nothing on Tab
and the list goes on working. Main's, as the owner's delegate, and the rule for others of exactly this
kind: a fault of the Dart framework that the port does not have by itself, and whose absence costs
nobody anything, is not built in; it is listed in §13 of CHD-674 and named in the report. What allows
a tool, loses a draft or quits is still asked.

## CHD-681: a signal beside a missing command ends chord by the signal

The agent picked on the start page has no command on PATH, and its line for stderr is held up, as
by a pipe nobody reads. A TERM, INT or HUP that comes then ends ours by that signal; the Dart app is
already on its way out and ends with 1. It follows from the leave contract (CHD-674 §11, rule 2: the
first signal decides) and was seen only in that arranged case, with `tool/gap.ts`. Set aside: a rule of
its own for this moment.

## CHD-682, Q501 to Q503: shift+tab, notes and early commands are as in the Dart app

Three faults of the Dart app are copied. A held shift+tab goes on through the modes, Bypass
permissions included. A problem in the keybindings file, or "Nothing waits on you", hides the mode on
the status line also after it has changed, until the draft or caret does. `/effort VALUE` and `/fast`
sent during the start are gone without a word, all four commands after a start that failed; ↑ brings
the text back. Set aside: ignoring a shift+tab less than 120 ms after the last; taking the note away
when the mode changes; leaving the text in the draft. Main's, as the owner's delegate: what the port
shares is parity, and the exception for held keys (Q495) is for permission requests alone. The first
two are with the owner as a possible exception, so each is decided in one place.

## CHD-682, Q504: the mode chord fills in after an answer is as in the Dart app

An agent may take a change and say nothing of its mode; chord then fills it in. Two cases can show a
mode that the agent never reported. A: the mode and another option share one id, or an id is used
again, and a change of that other option is answered with `{}`. B: `session/set_mode` is answered
with `null`; the transcript says that it failed and the status line shows the mode. Both apps do it.
Copied. Both were run in the Dart app (`modetwice`, `modenull`); in ours they are read in the code so
far. No agent we know of does either, but the adapters were not looked at; if one of chord's list
turns out to, this is asked again. Set aside: not filling the mode in there. Main's, as the owner's
delegate.

## CHD-682: a picker whose list is gone still hears Esc

When an open picker loses its list, because the window gets very low or the agent has nothing left to
choose from, the Dart app's focus is on no part of it. With no turn running its Esc does nothing until
the list is back; with one running, Esc interrupts the turn and the picker stays. To see it: `/model` at
87x24, make the window 32x7, press Esc. Ours closes the picker, as its hint says, and the turn goes on
(`plowturn`, `pnothing`, run in both apps). And where
a picker was opened in a tiny window that then grows, the Dart list has scrolled further than ours. Both
come from the Dart framework and the port does not have them by itself, so by Q500 neither is built
in; so too Tab and shift+tab in an open picker, which take the focus off the Dart list and do nothing
here.

## CHD-682, Q505: the highlight on an id that is listed twice

Where an agent lists the same id twice and the second one is lit, ctrl+c lights the first in the Dart app
and an answer that changes nothing does not; in ours it is the other way round. Enter asks for the same
thing on both rows, and only the mark and where the next arrow goes from differ. Ours stays: no agent we
know of lists an id twice. Set aside: another round to match it. Main's, as the owner's delegate.

## CHD-682, Q506: a key sequence is let go when a picker loses its list

A sequence of the keybindings file is begun over an open picker, such as `ctrl+k` of `ctrl+k m`, and the
window gets too low for the list and larger again. In the Dart app the next key still completes it; in
ours it does nothing and the keys have to be pressed again. Ours stays: it takes a resize in the middle
of a sequence. Set aside: holding it as the Dart app does. Main's, as the owner's delegate.

## CHD-682, Q507: two options with one id in `/config`

Where an agent gives two options the same id, Enter on the second one opens the first, and the note after
a change names the last one. Both apps do it, run in both; copied. What the values belong to is said truthfully over
them, and the request has only the id. Everywhere else Enter takes exactly the row that is marked, also a value listed
twice (Q505). Set aside: opening the marked option. Main's, as the owner's delegate.

## CHD-683, Q508: letters by `std`, one small table of our own, and our own matcher

The search and the order of commands take small letters and what counts as a letter from `std`. One
table of our own, 4,448 bytes in `cellkit/letters.blood` and made by a tool in `tool/`, lets `resume` find
`Résumé`, for which `std` has nothing. What differs from the Dart app is in §13 of CHD-674: 485 rare
capitals, none in everyday Latin, Russian or Greek, that `std` lowers and the Dart SDK (3.13.5) does not;
1,290 characters below U+10000, mostly vowel signs of Hebrew, Arabic, Devanagari and Thai, that are a letter
to one and not to the other, which can change the order of hits; an accent written as a character of its own;
a capital sigma at the end of a word, and İ. Both numbers were counted twice, independently. Command
names are nearly always ASCII. Set aside: generated tables for all of it, some 64 KB; no table, so that
`resume` does not find `Résumé`. Main's, as the owner's delegate. Further rare letters of this kind get a
line in §13 and no question.

The matcher is a port of the Dart app's. Blood's `pkg/fuzzy` 0.1.0 was tried first and gives another
order: over 487 short queries on two realistic lists, 93 came out in another order and 53 of these with
another first row; it often agrees on bare names. With `Switch model /model` and `Cycle permission mode
shift+tab` in the palette, `cm` puts the model first in the Dart app and the permission mode first by
`pkg/fuzzy`, and Enter takes the first. Nor does it find `café` by `e`.

## CHD-683: three shared faults stay as in the Dart app, by the owner

The owner decided that these are recorded and not mended, so the port does as the Dart app does: a held
shift+tab goes on through the modes, Bypass permissions included (Q501); a note can hide the mode on the
status line until the draft or the caret changes (Q502); the list under `/` lights the first command of the
whole list by name if it matches at all, not the best match, and Enter runs the lit row (CHD-730). This ends
the wait that the entry on Q501 to Q503 above speaks of. Nothing is kept ready for another way.

## CHD-684, Q509: the palette and splash stay outside the selection

Main, as the owner's delegate, for the owner to confirm. Dart lets one drag
take a palette title or the splash mark and startup text together with the
transcript behind it. Nobody is known to copy them. Like the other lists
above the prompt, they add no text and a drag there starts nothing.

## CHD-684: text goes to the terminal by OSC 52 alone

The Dart app offers text to the terminal, which can be on another machine.
A local clipboard program could write to the wrong clipboard. We start
none. With a nonempty `TMUX` we wrap the offer for tmux to forward, even
over SSH. A terminal can refuse it silently, so the note says `sent`.

## CHD-684: what c copies when picked code changes

Main decided under Q500. A pick follows the code the person saw. If only
the picked text is replaced in place, c copies nothing. Dart copies the
replacement. We keep an exact match in place, then look for a unique match elsewhere in the
reply. Only then can a growing reply keep the pick on longer code in the
old place. A plan is replaced whole. This keeps the pick through a swap
or a duplicate where Dart can lose it. If growth brings another block
with the old text, that exact text wins even under another language.

## CHD-684: the selection stays with its text

The lead decided these differences under Q500. A release while chord is
stopped can go unheard and leave the Dart transcript frozen. On resume
we let go of a held drag. A request arriving mid-drag leaves the selected
text lit because it will still be copied. Dart can hide the highlight.
A new block leaves the last paragraph selected, and growth around two
consecutive rules keeps the gaps and words that Dart can lose.

The lead also kept the ordinary drawing and copy rules at the edges
listed in CHD-684 part B. A lone accent costs no line break. A tab in
a code label neither cuts the copied label short in a quote nor leaves
a hole beside `[copy]` outside it. A code box one cell wide uses the
same cells for pressing and highlighting as a wider one. Matching Dart
would mean introducing those faults for these cases alone. Once every
entry below the view has been measured, we give the exact count even
where Dart still shows `~`. There is no estimate left to mark.

## CHD-684: code in a narrow window

“One cell wide” above means one cell inside the frame. At six columns
or fewer the apps can pick different blocks. The lead kept every finished
block in a reply available by key, even without room to draw its frame,
so resizing the window does not take that code away.

## CHD-685: file walks and ignore rules

Blood's `walk` uses ripgrep's rules and continues past unreadable folders.
Dart drops the whole list on a read failure. We ported `ignore.dart` with
its licence and follow the same links as Dart. Main kept even links back
to an ancestor. Two can keep a walk busy indefinitely.

Under Q500 main decided to end a walk when its list goes away, its prompt
is interrupted or chord quits. Dart keeps walking. The result has no
reader left and a pair of looping links can keep using two cores.

## CHD-685: file searches between frames

The lead kept the last drawn frame for Tab or Enter waiting on a search.
If a resize leaves no room before the next frame, Dart measures again
and drops the key. We honour the key pressed on the visible list.

The lead also kept the first files visible during a search when the draft
goes to `@@` and back to a file in one read. Dart clears the rows then.
Both show the first files when the keys arrive separately.

## CHD-685: a held Enter in bash mode

The owner kept Dart's behaviour. Main withdrew the stricter rule.
A repeat can start a command once a bash draft has the keys. The guard
against repeats applies only to permission answers. See CHD-685 part B.

## CHD-685: a command's group and its output

A background process can close both pipes and stay in the group after
the command ends. We leave the shell unreaped while another process
remains in its group. That keeps the number ours to signal on exit.

A child that calls `setsid` can hold a pipe open outside the group.
Dart waits for that child on quit. Main decided that once the command's
own group is stopped, chord leaves with the usual status and terminal
modes. Waiting cannot stop the child, which survives in both apps.

## CHD-685: file searches confirmed

Main confirmed both choices under “File searches between frames” above.

## CHD-685: Home after a burst of long replies

Main decided under Q500 to keep Home going straight to the top. CHD-685
uncovered an older difference at 80x24 where Dart needs a second press
(CHD-674 §13). Estimates for entries Dart has yet to measure may explain
the first stop, but the cause is unconfirmed.

## CHD-686, OWNER, 2026-12-24: a missing final newline (CHD-740)

Dart can join two valid lines and lose both on replay. Before the first
append and after a failed write, chord checks the last byte. If a nonempty
file lacks its newline, the same write supplies it before the new lines.
A torn line stays in place. Both readers ignore an extra blank line if
another writer finished a line meanwhile. A short write in that gap can
still join two lines. So can an unreadable last byte, which we treat as
a newline. If the file size is unknown we report failure and write nothing.

## CHD-686, OWNER, 2026-12-24: a new record's first write (CHD-742)

Without a session line the picker and `--continue` miss the file forever.
After a failed first write, the next append to a missing or empty file
includes the session line, any history supplied by the agent, the opening
and settings. The failed batch's other lines are lost.

## CHD-686, MAIN, 2026-12-24: a torn session line (CHD-742)

Only the first line can identify a record. If our own first write cut
that line, the next write starts a new file under a new id for the same
session. Leave the torn file untouched. Allow one replacement per session
so repeated failures cannot keep creating files.

## CHD-686, MAIN, 2026-12-24: two writers (Q500)

Dart seeks to the end on opening and can overwrite a later append,
including one of ours. We use `O_APPEND` and one write per batch per file.
To stay below the macOS write limit we split batches over 1,000,000,000
bytes at line ends, giving a longer line a write of its own.

A short write fails the batch. Continuing could put the rest of a line
after another writer's lines. The warning gives the byte counts alone
because a short count tells us no cause.

## CHD-686, MAIN, 2026-12-24: uncounted turns until CHD-689

Dart's `/cost` silently skips turns without usage lines. For a turn that
reports cost or tokens we write one `usage` line marked `uncounted`.
Its id includes the opening time and turn id under an `uncounted-` prefix.
Reusing the turn id alone could replace an earlier turn's cost in Dart.

## CHD-686, lead, 2026-12-24: entries awaiting their screens

Keep the lines for later tasks intact. Where replay cannot yet show an
entry Dart shows, count it as omitted and give Dart's notice once at the
end. Otherwise the transcript could look complete. CHD-686 part A lists
the entries and CHD-674 §13 assigns them to CHD-687 and CHD-692 to 695.

## CHD-686, lead, 2026-12-24: failures on reopening (Q498)

Apply main's rule for Dart crashes. With neither state variable set,
give the missing setting message alone. If this folder rejects the
agent's command and the saved folder has no definition for that unknown
agent, report the invalid command. Both calls fail with status 1.
Neither needs a stack trace.

## CHD-686, lead, 2026-12-24: growing the pick page (Q498)

After two changes of directory scope and a resize, Dart can exit over
a row height mismatch (`pickthrown`). Our list can still draw the choices,
so it stays open.

## CHD-686, lead, 2026-12-24: a picker six columns wide or less

Keep the picker's own scrolling when the frame has no room for the list.
After widening, the lit choice can stand at the top instead of the bottom.
Moving while narrow can change which choice is lit. Enter takes the one
shown. From seven columns up the lists agree.

## CHD-686, lead, 2026-12-24: ids for an agent's own cycles

Use the opening time and a counter in place of Dart's random UUID.
Readers only need to associate the lines of a cycle with one another.

## CHD-686, lead, 2026-12-24: team receipts until CHD-696

For a record without a prompt, check a `run_team` receipt by identity
and name. A damaged receipt could qualify where Dart checks roles too.
No known writer produces that case. Full validation belongs with teams.

## CHD-686, lead, 2026-12-24: a subagent with conflicting parents (Q505)

Replay can show one fewer `Kid stopped` if a subagent is its own child
or has two parents. Matching that count would serve only an agent that
breaks its protocol. None is known to do so.

## CHD-686, lead, 2026-12-24: the spelling of updates

Keep the agent's JSON text with the fields chord fills in. Re-encoding
as Dart does can change number and escape spelling. Both readers accept
either spelling and fields chord does not know survive.

## CHD-686, lead, 2026-12-24: scanning saved sessions

Dart reads eight files at once. The records thread reads one at a time
in steps of up to 256 KiB so writes can go ahead between steps. The scan
must give the same order as Dart, with the earlier file name first on a
tie. See `design/evidence/CHD-686/cost.txt` for timings in both apps.

## CHD-687, MAIN, 2026-12-24: a steered prompt and the next words (CHD-747)

Keep the wire order of CHD-678. When one read brings `injected` followed
by the agent's words, put the prompt first on screen and in the record.
Dart shows and saves the words first. It replays our order as written
(`steersoon`, `replayinto`).

## CHD-687, lead, 2026-12-24: two identical code blocks (Q500)

Keep the picked block lit when more text arrives in the same reply.
Dart can lose the pick while still offering `c copy`. Here c copies the
highlighted block (`pickgrows`, see CHD-684).

## CHD-687, lead, 2026-12-24: an agent exiting below the view (Q500)

Leave `↓ new output` off when nothing arrived. At 84x12, after a code
block and a `startedNewTurn` answer, scroll up one row. Dart can show
the hint when the agent exits.

## CHD-687, lead, 2026-12-24: estimated lines below the view (Q500)

Allow `~N lines below` to differ by one while heights are estimates.
Once all rows are measured the counts must agree.

## CHD-687, lead, 2026-12-24: Home after long replies (CHD-685)

The cause of the first stop is confirmed. Dart counts back from the last
measured row using estimated heights. The header measures one row taller
than its estimate, so Home stops one row short. Main's Q500 choice stands.

## CHD-687, lead, 2026-12-24: selection in a subagent's work (Q498)

Keep drawing the open transcript. Only the comparison program has shown
Dart throwing `Mounted selection geometry must agree…` with a subagent's
work open. We do not reproduce the failure.

## CHD-688, MAIN, 2026-12-24: unattended permissions (Q505)

Keep the scope of `--dangerously-skip-permissions` in `-p`, even for
subagents and unknown session ids. Refuse any safety review. Dart can
allow one it cannot read (`askreviewodd`).

## CHD-688, MAIN, 2026-12-24: signals in `-p`

Stop the agent group before dying by INT, TERM or HUP. Dart can leave
an agent working after Ctrl+C. Keep inherited ignores for scripts and
`nohup`.

## CHD-688, MAIN, 2026-12-24: a broken pipe in `-p`

Stop the group and die silently by SIGPIPE on a broken stdout or stderr,
as for `chord agents`. Dart prints a trace on losing stdout and exits 1,
or exits 255 on losing stderr.

## CHD-688, MAIN, 2026-12-24: closed descriptors

Fill closed standard descriptors with `/dev/null` before opening pipes.
Both commands then see empty input or discard output. Dart can read its
own pipe forever or fail on the first write.

## CHD-688, MAIN, 2026-12-24: a client that stops reading (Q500)

Drop the proposed 8 MB threshold. Pause agent reads while stdout waits.
Keep hearing the client and signals so chord can still stop the agents.
Give final output 500 ms, even if that cuts a line short. Stderr waits
separately without a size limit. Accept that after TERM the part chord
never read reaches neither the client nor the record, even on reopening
(`stallquick`).

## CHD-688, MAIN, 2026-12-24: forms, links and plans

Offer forms and links even under `-p`. Without the offer Claude can drop
a tool. Decline forms with their message and cancel links and plans.
In `chord acp` pass forms and links to the client and ask permission
for plans. The window boxes and individual questions wait for CHD-692.

## CHD-688, lead, 2026-12-24: one read in `-p`

Keep wire order for notices and requests. A permission just before the
turn result still gets its answer, even an allowance under the flag.
Dart can cancel it. After the result always cancel (`askopen`, `endaskone`).

## CHD-688, lead, 2026-12-24: I/O failures in `-p`

For a write failure other than a broken pipe, give the error in one line
and exit 1.

## CHD-688, lead, 2026-12-24: failures at an agent's end

Keep a fixed order for simultaneous failures of titles, settings, queued
turns and steering. Dart follows the order its futures were made. Notices
and transcript entries can move. Record lines must agree (`ends.ts`).

## CHD-688, lead, 2026-12-24: a failed title beside a turn

After the agent closes stdout and lives on, allow the next `running`
before the title error. Dart can send the error first. The answer and
final state agree (`acp_ends.ts`).

## CHD-688, lead, 2026-12-24: a refusal and withdrawal together

Keep wire order. On an immediate refusal send the agent's rejecting
option even when a withdrawal follows in the same read. Dart can cancel
or answer another withdrawal first. Neither allows the tool.

## CHD-688, lead, 2026-12-24: requests waiting for records

Take independent requests of one read in order. Dart can answer as each
is ready. Only their order can differ (`acp_kept.ts`).

## CHD-688, lead, 2026-12-24: forms at client EOF (Q500)

Send nothing more to the client. Dart still withdraws one open form or
link. Both cancel with the agent (`eofforms`).

## CHD-688, lead, 2026-12-24: an unreadable neighbour (Q500)

Open the requested record alone. Dart looks for children in all records
and one unreadable file blocks every load and resume. Revisit with
children in CHD-694 (`locked`, `locked_resume`).

## CHD-688, lead, 2026-12-24: a reused request id (Q505)

Keep sending the second session's commands when two `session/new`
requests share an id. Dart says nothing of that session (`sameid`).

## CHD-688, lead, 2026-12-24: a bad update (Q498)

Keep serving the other sessions when one agent sends an update that
ends Dart's whole server with a type error.

## CHD-688, lead, 2026-12-24: a stuck shutdown (Q500)

End silently at the 15 s deadline. Dart names the unsettled session and
the process group it killed. Read in code only.

## CHD-688, lead, 2026-12-24: an inherited ignore in `chord acp` (Q500)

Handle INT, TERM and HUP even when inherited as ignored. After stopping
the agents exit with 128 plus the signal number. Skip Dart's 500 ms
wait for a signal that cannot end the process.

## CHD-689, MAIN, 2026-12-24: saving a setting (CHD-759)

Copy all three faults. Replacing the file can replace a link, lose the
old permissions and change unrelated values on reading and writing JSON.
Keep the choice of where to write and which mode to give the file in
one place. See `CHD-689.md` part B before the first caller in CHD-690.

## CHD-689, MAIN, 2026-12-24: a failed record write (CHD-748)

Keep the warning before the reply. Only an immediate answer put it after
the reply in Dart. There is no delay in Dart to copy. See `CHD-689.md`
part D.

## CHD-689, lead, 2026-12-24: prices in the binary

Keep 39 KB of text in our own format and read it at each lookup. Only
613 of 2,540 models can be reached by name alone. Nothing needs reading
at startup.

In the developer's small programs Dart's JSON added 710 KB to the binary
and the first lookup took 3.7 ms. Typed tables added 330 KB and took
1.5 ms. Our text added 149 KB and took 0.35 ms.

## CHD-689, lead, 2026-12-24: costs before the first opening

Leave out the `Before …` row and its calculation. The running Dart app
never shows it. Its record reader skips the step that supplies the figure
(`CHD-689.md`, part A).

## CHD-689, lead, 2026-12-24: account updates in one read

Keep wire order as in CHD-678. Dart can place an `auth/status_update`
elsewhere among the answers to one read in `chord acp`.

## CHD-689, MAIN, 2026-12-25: an account repeated during close (Q505)

Keep sending `unknown` when the agent exits. If it repeats its account
while the session is closing, Dart tells the client `unknown` at once.
The messages and final account agree. No known agent does this. See
`CHD-674.md` §13, case 230.

## CHD-690, lead, 2026-12-25: a request over the theme picker

Keep the frame timing. A request can take the picker away just before
the turn ends. Both apps reopen it on the current theme if they draw
in between. A pause shows this in both (`CHD-690.md`, `themebetween`).

## CHD-690, lead, 2026-12-25: a counted put

Ignore a vim `p` or `P` that would put in more than 2^28 bytes. A count
like `999999999p` can ask for an enormous allocation and is outside
ordinary editing. Nobody tried that put in Dart.

## CHD-690, lead, 2026-12-25: vim case changes (Q508)

Use std for `~`, leaving modern Georgian alone as Dart does. The remaining
differences concern rare letters (`CHD-674.md` §13). They do not warrant
a separate case table.

## CHD-690, MAIN, 2026-12-25: Ctrl+C during editing (Q510, CHD-762)

Keep Dart's handling of SIGINT. Chord and the editor share a process
group, so Ctrl+C while an editor waits can end chord and lose the draft.
Ignoring SIGINT in chord during the loan would change how the person
can quit. Leave that change to the owner.

## CHD-690, MAIN, 2026-12-25: unread editor keys (Q511, CHD-763)

Keep Dart's return from the editor. Keys it left unread can answer a
permission request before the person sees it. Reading them before the
first frame would bring them under Q497 and change which keys count as
answers. Leave that change to the owner.

## CHD-690, lead, 2026-12-25: leaving during editing

Main agreed to the exception in `CHD-674.md` §11, rule 4. Dart waits
for the editor without a limit. Forcing an exit while it owns the
terminal could leave it running. Allow the full 15 seconds from its
end if chord has already begun to leave.

## CHD-690, lead, 2026-12-25: caret shape

Include the steady block and restoration of the terminal's own shape
here. Main agreed. The shape is visible in both vim modes and must
also be restored when the editor takes the terminal.

## CHD-690, lead, 2026-12-25: failure before the editor starts

Keep the editor's name in the failure message if chord cannot restore
ordinary terminal modes. Neither app starts the editor. Only the words
differ and no way is known to reach this failure in use.

## CHD-690, lead, 2026-12-25: image paths (Q500)

Open only regular files as images. Main agreed. A pipe named as an
image can hold a prompt forever in Dart if nobody writes to it.

## CHD-690, lead, 2026-12-25: slow image files

Share the file search thread. A slow read delays searches, mention
links and other image files until it ends, but leaves the window,
clipboard, records, session picker and signals free to proceed.

## CHD-690, MAIN, 2026-12-25: image after an emoji (CHD-765)

Main decided for the owner to put the image at the caret on Ctrl+V.
Copying Dart's position could split a character and send both broken
halves to the agent. Pasted paths already agree.

## CHD-690, MAIN, 2026-12-25: paste during a key sequence

Main decided for the owner to let the hint go with the paste. With
shortcuts on `f 1`, pasting after `f` in an empty draft changes only
how long the hint stays. The same text reaches the draft in both apps
(`CHD-690.md`, `keyhelpseq`).

## CHD-690, lead, 2026-12-25: correction to failure before the editor starts

Both apps name the editor when restoring ordinary terminal modes fails.
Only the reason differs. Dart reports a `StateError` and the port gives
the system error. Keep that difference. No way is known to reach it
in use. See `CHD-690.md` part C.

## CHD-691, MAIN, 2026-12-25: terminal bytes (Q512)

Write the notification in `cellkit`. Blood's `write_notification` ends
OSC 9 and 777 with ST where Dart uses BEL, adds a blank before a leading
digit and replaces a semicolon in OSC 777 with a blank instead of a comma.
Blood lacks OSC 7501 and 1337. Use its `write_passthrough` for tmux.
Treat controls in agent text as Dart does, including ESC, BEL and ST.

## CHD-691, MAIN, 2026-12-25: status while stopped

Main confirmed the CHD-677 choice for an external SIGTSTP. Clear the
status when giving the terminal back and report it again after `fg`.
Leave `chord_session` in place. Dart leaves the status in place too.

## CHD-691, lead, 2026-12-25: terminal and notice differences (Q500)

Keep the choice lit on Tab as in other pickers. Use the settings file's
temporary naming rule for dismissals. Keep focus reports (`?1004`).
They neither mark work seen nor enter the draft. On a signal clear
the status without flashing `idle` first. If terminal output stalls,
a quit by key can drop a notification that has yet to start. Finish one
already begun so the terminal never gets half an escape. Keep wire order
(CHD-678) when the agent starts work in the same read as a turn ends.

## CHD-692, MAIN, 2026-12-25: checking a form's values (Q513)

Neither std nor Blood's packages check a value against a JSON Schema.
`grammar` turns a schema into a token mask and needs FFI. Check the
keywords of ACP's flat forms in `core`, in the Dart app's order and
words. A keyword left out is ignored and the others still count. Set
aside: porting the whole `json_schema` package.

## CHD-692, MAIN, 2026-12-25: patterns in a form (Q514)

`core` may depend on Blood's `regex`, which is pure. Its `compile_pcre`
differs from Dart's `RegExp` in `\w`, `$`, `.` and what it refuses, so a
small reader stands before it. Common patterns agree with Dart. An exotic
one, or one that reaches the step limit, leaves the value unchecked and
the agent decides. Set aside: `compile_pcre` alone; an engine of our own.

## CHD-692, MAIN, 2026-12-25: the host of a link (Q515)

Read scheme and host in `core` as Dart's `Uri.parse` does. `std.url`
reads as browsers do and would offer Open where Dart does not. Dart's
faults are copied. In none of 97 links did it show one ordinary host
where the rules of browsers lead to another.

## CHD-773, OWNER, 2026-12-25: unread editor keys (Q511, CHD-763)

This replaces the CHD-690 decision on Q511 and is the fourth agreed mend.
Keys typed while the editor has the terminal, and not read by it, never
answer a permission request once chord is back. Without a request they
stay typed text for the draft. The Dart app keeps the fault.

## CHD-692, MAIN for the owner, 2026-12-25: keys and the new boxes (Q516)

Keys the editor left unread reach no box of any kind, only the draft. The
boxes for forms, questions, links and plans are under Q497, as permissions
are: answered only once a frame has drawn them. The Dart app does neither.
Two things are copied from it there (CHD-774): a key held down after the
box is on screen answers, as Q495 and Q499 cover permissions alone, and so
does a key in a window too small to show the choices.

## CHD-777, OWNER, 2026-12-25: what counts as an answer (Q517)

The fifth agreed mend. A permission, a plan with its own box and a link
take a yes only from a key pressed while the box is in view, after it
came up. This replaces what the entry on Q516 copies of CHD-774 for a
held key on plans and links. No box of any kind answers while something
covers it, and Esc then belongs to the cover. A held key in forms and
questions stays as in the Dart app, which keeps CHD-774 and CHD-775.

## CHD-777, MAIN for the owner, 2026-12-25: text typed as a box comes up (Q519)

The guard of Q499 knows only the same key, so `1. yes, go on` and Enter
allowed a tool in both apps. On a permission, a plan and a link Enter or
a digit now counts only when the box has been in view for 300 ms, no
text key came in the 700 ms before, and it is not the first Enter after
letters that fell on the box. Esc, Ctrl+C and moving are never kept off.
Two cases stay: a prompt begun with a digit later than 300 ms after the
box, and the Enter after a pause of a text that ended before the box.
A digit with no choice in the box is always text; one kept off by the
300 ms alone is not (settled by the lead in review).
Text typed into a plan's Note did not fall on the box: Enter at its end
needs no 700 ms after the last letter, as there it only ever keeps
planning. A held Enter and the first 300 ms in view still do nothing. Back on a choice
the whole rule holds from the last letter on (settled by the lead).

## CHD-777, MAIN, 2026-12-25: the same key for the next request (Q520)

Keep Q499. The same key within 0.7 s of its last press answers nothing,
as chord cannot tell it from a held key. Another key needs only what
Q519 asks of it. Set
aside: waiting 0.12 s for a repeat, which fails where repeats are slower;
asking terminals to mark repeats, which is untried.

## CHD-692, MAIN, 2026-12-25: a plan while a picker is open (Q518)

The plan pushes the picker away, as a permission, a form and a link do.
In the Dart app the picker stays, dead, and the plan is never drawn, yet
Enter accepts it.

## CHD-778, OWNER, 2026-12-25: Ctrl+C while the editor is open (Q510, CHD-762)

This replaces the CHD-690 decision on Q510 and is the sixth agreed mend.
chord does not end by SIGINT while the editor has the terminal, also not
by one sent to chord alone. The editor starts with the default handling of
SIGINT, not an ignored one. SIGTERM, SIGHUP and Ctrl+\ stay. The Dart
app keeps the fault.

## CHD-778, MAIN, 2026-12-25: a second Ctrl+C right after the editor (Q522)

An editor that ends by the first of two Ctrl+C gives the window back
within some 12 ms, and the second cleared the draft. A Ctrl+C now does
nothing for 700 ms after the last SIGINT chord got while the editor had
the terminal. An ignored one does not start the time anew. Without such
a SIGINT a Ctrl+C after the return acts at once. The cost: clearing the
draft, or stopping a turn from its open form, right then takes one more
press. A key held for longer than the
700 ms acts as always: it clears the draft and can then quit.

## CHD-692, MAIN, 2026-12-25: questions of a started agent on reopening (Q523)

The port draws them once, always, as they were live. The Dart app draws
them twice when no `→ to Agent …` row comes before them. From here on in
CHD-692, where the Dart app only draws something wrong and the right
picture costs less code, the port takes the right one, with a line in
section 13 and in the report.

## CHD-692, MAIN, 2026-12-25: page keys while a link has the keys (Q524)

PageUp, PageDown, Home and End scroll the transcript over a link's box,
as over a permission. In the Dart app they do nothing there. The same
holds for a plan's box where it has no use of its own for these keys.

## CHD-692, MAIN, 2026-12-25: Ctrl+W beside a plan and an image in the draft (Q525)

The image stays in the draft, whatever has the keys in the plan's box.
In the Dart app Ctrl+W cuts an image right before the caret out of the
draft there, and nothing brings it back. That fault is not copied.

## CHD-692, MAIN, 2026-12-25: a search when a plan comes, and Cmd with a letter

An open history search closes when a plan gets the keys, as it does for a
permission, a link and a form. The draft stays, the typed query is lost.
In the Dart app the search stays, drawn over the plan's box. Cmd with a
letter types nothing in a text row of the question box; by its code the
Dart app types the letter.

## CHD-692, MAIN, 2026-12-25: a plan after a search beside it has closed

The plan takes its keys again once it has been in view for 300 ms, and
Esc keeps planning. In the Dart app such a plan hears no key, and Esc
cancels the whole turn. That fault is not copied.

## CHD-780, OWNER, 2026-12-25: links and modes when saving settings

The seventh agreed mend covers two parts of CHD-759. Saving a setting
follows symlinks and replaces the target in its own folder. The new file
keeps the old mode and the temporary file is never more open. A broken
link, a loop or an unwritable target behind a link stops the save.
A plain read-only file can still be replaced and stays read-only.
New files follow Dart. Saving can still change unrelated JSON values.
Saving dismissed notices still replaces a link.

## CHD-693, MAIN, 2026-12-25: opening and making a fork

A saved fork opens like any session. Its `forked` line gives the name
and local time. Making a fork needs another agent beside the first, so
`/fork`, calling the agent's `session/fork` and writing that line belong
with the window over several sessions in CHD-694.

## CHD-694, MAIN, 2026-12-25: what is open for one agent closes on a switch

Decided by main for the owner. When another agent comes to the front, a
picker that belongs to the one before closes: `/model`, `/config` with its
inner lists, `/mcp` and anything else that would then act on the new one.
Nothing is chosen and the draft stays. In the Dart app such a picker stays
and Enter changes the agent now in front. A picker of the whole window, as
`/theme`, does what the Dart app does.

The `/` list closes too and opens anew from the draft of the agent in
front. The Dart app crashes there (Q498).

## CHD-694, MAIN, 2026-12-25: a plan's note stays over a switch

Decided by main for the owner. What was typed in a plan's Note and the
choice made there are kept per session, as half-filled forms are. In the
Dart app both are gone after a look at another agent.

## CHD-694, MAIN, 2026-12-25: a fork does not come up under typing hands

Decided by main for the owner. A fork that is ready comes to the front only
if the draft in front at that moment, whoever's it is, is empty and nothing
is open. Otherwise it stays behind, and `Forked into NAME` and the agents
list tell of it. The same holds for any other switch that no key of that
moment asked for. In the Dart app the fork always comes up, and what is
being typed goes on in it, Enter included.

## CHD-793, OWNER, 2026-12-25: `/resume` while main works

The eighth agreed mend. `/resume` refuses while a turn of main runs,
whoever is in front. What counts is what counts for main in front, a
waiting permission or box included. If the list is open when main's turn
begins, the choice is refused. In the Dart app the refusal looks at the
agent in front only, and `/resume` from an idle child stops main's turn
without a word. A turn that runs only in another child does not count, as
in the Dart app.

## CHD-694, MAIN, 2026-12-25: a failed fork with a draft stays

Decided by main for the owner. A fork that fails to open and has a draft,
in front or not, stays as `failed to start`, with its text, until the
person closes it. The agent it was forked from says `Could not fork: …`
all the same. Without a draft the fork goes, as in the Dart app, where the
text goes with it for good.

Copied from the Dart app: drafts go with the agents that close. `/clear` on
main closes main's own children and keeps main's draft and the forks.
`/resume` closes all children, forks too.

## CHD-798, OWNER, 2026-12-25: a prompt whose image is read is sent, whatever is lit

The ninth agreed mend (Q527, in place of the wider Q526 on CHD-764). When
the image file named in a prompt has been read, the prompt that Enter was
pressed on is sent, whatever is in the box by then. What was typed meanwhile
stays in the box, and a list open under it stays open. No lit command runs
without an Enter of its own. In the Dart app it runs, and the prompt is
lost. The other refusals stay as they are there: with another agent in
front, or with the session gone, the prompt is not sent.

## CHD-802, OWNER, 2026-12-25: a child closed by an agent keeps the person's draft

The tenth agreed mend (Q528 on CHD-799). When an agent closes a child in
which the person has a draft, the agent is closed, but its row stays with
the text until the person presses `x`, as the row of a failed fork does.
Without a draft it goes as in the Dart app, and main comes up if the child
was in front. In the Dart app the draft is lost, and the next letters land
in main's box.

Main, the same day: an editor or a paste still under way in the child holds
the person's text and counts as a draft. Something merely open over the
child does not keep the row: it is treated as at any other switch, so an
agent's picker closes with nothing chosen (CHD-805 in the Dart app).

Whether prompts of the person's that still wait in the child's queue keep
the row too is open. Until it is answered they go as in the Dart app,
unless a draft keeps the row: then they come back before it.

## CHD-694, lead, 2026-12-25: when a call of chord's tools ends

Settled by a probe of the Dart app's server alone, no agent in it. A
connection that drops takes only the way back for the answer: the call runs
on, the MCP session lives, and the lost answer comes on no other stream.
`notifications/cancelled`, a DELETE and the end of a launch end the way back
too, and the work only where the tool can be withdrawn. We do the same. A
call of an ended launch that still waits for its turn is dropped. One that
has begun runs on as in the Dart app, checks its launch where that does, and
its answer goes nowhere. CHD-674 section 7 said that a hang-up ends a call.

## CHD-694, lead, 2026-12-25: chord's server decides on its own thread

`pkg/http` answers a request at once or as a stream whose head goes out at
once; it has no public way to answer plainly later. So the pure step that
knows tokens, sessions and open calls runs on the server's thread, and only
a call that it hands out goes to main's thread, where the tools run. Checks,
pings and lists never wake the window. Main asks again whether the launch
still stands when it takes a call and after every wait, since the launch can
end between the two threads.

A waiting call or GET gets its head early, where the Dart app sends it with
the end. Status and bytes are the same, and what is refused or answered at
once keeps its own status. This is a line of CHD-674 section 13. A server of
our own over the sockets was the other way, for something no client sees.

## CHD-808, OWNER, 2026-12-25: a task's form or link does not take the keys

The eleventh agreed mend (Q530 on CHD-806). A task asks for a form or shows
a web link while the agent that started it has no turn running. It then
waits as that agent's own does, `between turns`, and `ctrl+x a` leads to it.
With a turn running it has the keys as in the Dart app.

Lead, by the running Dart app: one that has the keys as that turn ends keeps
them until it is answered or left. One that has not had them yet waits. An
agent's own form gives them back to the draft at that moment, in both apps
(CHD-809).

In the Dart app it takes the keys at once. Letters typed into the owner's
box land in the form, and Enter, meant for that box, answers the task's
agent or opens the page it chose. A task's permission already waits there;
the form is passed on without the same mark.

## CHD-811, OWNER, 2026-12-25: tags of chord's own inside a text are escaped

The twelfth agreed mend (Q529 on CHD-800). Chord frames what one agent says
to another in tags. A text that holds such a tag itself, opening or closing,
can end its frame early and pass the rest off as another sender's words, or
as the person's. We escape message and team tags inside a text when chord
frames it for an agent. All other text stays as it is, and the person sees
what was written, also after a resume. The Dart app escapes nothing. The
team's part comes with CHD-696.

## CHD-811, MAIN, 2026-12-25: which tags are escaped, so that code stays code

Decided by main for the owner. An agent may copy a message's code back into
a file, so code must reach it unchanged. `message` and `team` tags in lower
case are escaped, opening and closing. In another case only an opening tag
with the attribute of our frame is, `from="` for message and `role="` for
team. `Vec<Team>`, `<Message text="x">` and `</Message>` stay as written,
and `</Message><Message from="chord">` still opens no false message.

The record keeps the text as written, and only what goes to the agent is
escaped. A session that chord has no record of shows the frame as it was
sent when its agent tells it back, in both apps.

## CHD-812, OWNER, 2026-12-25: an agent hears which of its calls were cut off

The thirteenth agreed mend (Q531 on CHD-801). A call of chord's tools can be
cut off before it reaches chord. The row then says that chord tells the
agent at its next turn. The Dart app tells it nothing. We do, by the words
and rules of the TypeScript app (`ts-final:src/session/cut_off.ts`,
`docs/design/CHD-417.md`): a sentence for each call, in the order they were
made, a message with its recipient and the start of its text.

## CHD-802, OWNER, 2026-12-25: queued prompts keep the row too

Q532. Prompts of the person's that still wait in the queue of a child that
an agent closes come back into its box, as `/clear` brings them back, and
the row stays until `x`, also without a draft. This closes what the entry
on Q528 left open. Messages of other agents in that queue still go, as in
the Dart app, and keep no row.

## CHD-812, MAIN, 2026-12-25: where the note on cut-off calls goes

Decided by main for the owner. The note goes to the agent and not into the
record: the Dart app would show a message that follows such a note with the
note and its tags before the sender's words. Unlike the TypeScript app, the
note does not go ahead of a prompt that begins with `/`. It waits for the
next ordinary one, so that it never keeps an agent from taking its command.
The note of `/new` goes ahead of such a prompt as in the Dart app.

## CHD-814, OWNER, 2026-12-25: chord's notes wait behind a command

The fourteenth agreed mend (Q533 on CHD-813). A prompt of the person's that
begins with `/` goes to the agent exactly as typed. All notes of chord's,
what `/new` opened, a task the person stopped and calls that were cut off
(CHD-812), wait for the next prompt that does not begin so, and none is
lost. In the Dart app a note goes ahead of the command, which Codex's
adapter then does not take for one.

## CHD-814, MAIN, 2026-12-25: shell output waits too, and a note comes back

Decided by main for the owner, as part of CHD-814. The output of `!`
commands also waits for the next prompt that does not begin with `/`, so
that `/compact` alone goes out when the person sends it alone. A queued
prompt that has taken a note and comes back into the box with Esc gives the
note back, and the next prompt that may carry it does. In the Dart app the
output goes ahead of the command (CHD-813) and the note is lost (CHD-815).

## CHD-694, OWNER, 2026-12-25: first the port, faults only onto the board

The port gets no new agreed mends. A fault it shares with the Dart app is
copied, named in the report and filed; it is not looked for. CHD-802, CHD-808
and CHD-811 are built and stay as they are. CHD-812 and CHD-814 are put off
until after the port, which leaves twelve agreed mends: until then an agent is
not told which of its calls were cut off, and chord's notes and the output of
`!` go ahead of a prompt that begins with `/`, as in the Dart app. The entries
on both above say what is to be built later. A fault of the port itself, where
it is worse than the Dart app, is mended as before.

## CHD-694, MAIN, 2026-12-25: `@@` takes no keys while the list of agents has them

Decided by main for the owner. `@@` follows `/` and `@`: while the list of
agents has the keys, ↑ ↓ and Enter are the list's. In the Dart app `@` and
`@@` take them as an agent comes to the front, so that Enter picks a name
that nobody asked for (CHD-810).

## CHD-694, lead, 2026-12-25: the picked code of a sent message is marked

The Dart app leaves its frame grey, so nothing shows which block `c` or `r`
will take. Copying that needs more code than the right picture, which is an
exception main has settled (a wrong drawing where the right one costs less).

## CHD-694, lead, 2026-12-25: where a returned message is drawn

A message that was on its way into a turn and comes back is drawn in the
queue where it will go. The Dart app leaves its row where it was held, above
some that go before it. Both send in the same order; ours needs no second
order for the drawing.

## CHD-694, lead, 2026-12-25: messages are taken as they come

The window's loop took messages once in 16 ms, so each call to chord's server
waited for a frame. Messages are now taken at once. Only the word that lets
the agents' thread send its next batch keeps the pace of the frames, so an
agent's output still has one batch under way. The loop gives that batch free
on every way out: held back, it kept chord from leaving before the forced
exit. The wait on a streamed word (CHD-769) is another one and stays.

## CHD-694, lead, 2026-12-25: two orders that stay as they are

Main hears of a task that failed to start once its agent's process is gone,
and the owner's record can hold a task's first lines ahead of the agent's own
`tool_call`. In the Dart app the order is mostly the other one. Nothing is
lost and records open the same, so neither is changed.

## CHD-694, lead, 2026-12-25: what chord's server refuses in its own way

Chord's MCP server is reached on loopback alone, by agents that chord itself
started with a key. Where Dart's HTTP and MCP packages and ours differ only
for input that no known agent sends, ours keeps what costs least code and
never takes more than Dart takes: a missing or empty `Host` is refused with
400 instead of 403; a header of 20 kB or 60 headers with 431, by Blood's own
reader; an `Origin` with user information or a percent-encoded host is
refused; malformed JSON and bad UTF-8 are answered in fewer words; `params` of
a method that is not there are not looked at; and the stateless requests of
MCP `2026-07-28` are refused, as every call needs a session.
The early headers of a waiting call stand in the entry on the thread that
chord's server decides on. CHD-674 §13 has each case.

## CHD-694, lead, 2026-12-26: a program has either the fixtures or the real readers of the limits

`get_budgets` reads a provider's limits by starting its own program, with the
person's sign-in behind it. So `chord.limits.Source` has no default and each
entry fills it: `fake.main` with the fixtures alone, `chord.main` with the
real readers alone. No flag, option or variable chooses between them, and one
check looks for the words of either side in both programs. The Dart app
chooses by a flag at compile time. A flag was set aside: forgotten once, it
would let a test start the person's `claude` or `codex`.

The readers' programs run on the agents' thread, as agents do, so that every
way of leaving ends them too. A read whose agent is let go starts nothing
more, even if a step of it was done already.

## CHD-694, lead, 2026-12-26: the settings tool saves what nothing reads yet

An agent can save `teamSelection.intent`, `teamSelection.prefer.agent` and
`teamSelection.prefer.model` with the person's yes, in the Dart app's words,
though no team is picked by them before CHD-696.
Leaving it out would have made the tool's description another one than Dart's,
for a gap that closes by itself.

## CHD-694, MAIN, 2026-12-26: a running child's id can be loaded in `chord acp`

`session/load` and `session/resume` of the id of a child or task that is
still running are accepted, as in the Dart app, so two agents then write one
record. The rule that a child's record never has two writers holds for all
that chord starts by itself; this is its one exception.
The refusal was proposed and is filed for after the port: until then no
mends are added to those agreed (the owner, 2026-12-25).

## CHD-694, lead, 2026-12-26: one `App` for each session of a client

In `chord acp` each session of the client has an `App` of its own with that
session as its main, as each has its own host in the Dart app. The numbers
of processes, sessions and launches go in steps of 2^25, each App from a start
of its own, so that an event or an answer can only reach the session it
belongs to. Past the last number chord refuses.
Shared by all are chord's server and the one place for a settings change.
Each session reads the limits for itself: the Dart app shares its reader but
nothing it has read. The way out waits for the reads of all.

## CHD-695, part 1, 2026-12-26: one background view for the window

Two adapters can give their subagents the same id. Enter and x follow
both the owner and the id shown. If that item ends before the next frame,
neither key acts on its replacement (CHD-828). An empty log takes no rows.
Reaching the top of a log keeps the window open (CHD-827, Q498).

## CHD-695, part 2, 2026-12-26: a monitor ends with its process group

A process outside the group can keep stdout open indefinitely. Once the
shell and its group are gone, chord reads what is ready and reports the
end without waiting for that process. For a line over 256 KiB it keeps
only the start for the flood message (Q536).

## CHD-696, part 1, 2026-12-26: drafts when a lead exits (Q537)

CHD-802 keeps members' drafts and queued prompts when main closes the
lead with `close_agent`. If the lead's agent exits, its members close and
their text is lost, as in Dart (CHD-832). The mend covers an agent's
explicit close only.

## CHD-696, part 1, 2026-12-26: team files (Q538)

Core uses Blood's `pkg/yaml` to read team files. The package cannot write
the form Dart uses, so `core/yaml_text.blood` ports `lib/yaml_stringify.dart`.
The reader gives its own reason and the line number in the file. It refuses
flow lists, flow maps and quoted text continued at column zero, a tab before
the first key, `|#c`, keys over 1,024 characters and raw DEL, all read by
Dart. It accepts a line containing only a tab and incorrect `!!` tags that
Dart refuses. A bad file stays in the list with its problem.

## CHD-696, part 1, 2026-12-26: YAML error locations (Q538)

Chord gives the line in the file only when the reader knows it. A list
or mapping that contains itself gets a reason alone.

## CHD-696, part 2, 2026-12-26: saving a proposed team (Q539)

As in Dart, chord checks the destination before asking. An existing file
gets `Replace` even if it is broken. Only an offered yes saves the team.
CHD-777 applies to the box. An interrupt, cancellation or end of the turn
without approval saves nothing. Chord writes a file beside the destination
and renames it over the destination without checking again. A file created
or changed while the question is open can be overwritten (CHD-833).

## CHD-696, part 2, 2026-12-26: team commands

`/team stop` closes the run like x on its lead and loses the members'
drafts. `/team show NAME` shows the first matching open run, even when
another run has that exact name. An open lead's id identifies its run.
The job in the note to main follows CHD-811. For an unreadable folder
the window reports the error under the command (Q498). CHD-674 §13 lists
the differences in the picker, mode warnings and proposal hint.

## CHD-696, part 3, 2026-12-26: modes for one run (Q541, CHD-837)

As in Dart, main can select a mode that allows work without permission.
Chord does not ask the person to approve the mode. After checking every
role against the settings and known runtime choices, `decide_modes` in
`core/selection.blood` decides once for the whole run before any start.
A successful `session/set_mode` confirms the mode if the agent reported
none while the request was open. A different reported mode still counts.

## CHD-696, part 3, 2026-12-26: late receipts

A receipt belongs to the session that began recording it. Its session
number still identifies the file after a clear or resume. A late line
then goes to that file alone. When two sessions share a file, receipts
of different runs can trade places without changing which receipt each
run shows. Chord keeps the run's state until its agents have closed and
its pending calls have answers.

## CHD-696, part 3, 2026-12-26: receipts in the resume list

Only a record without a prompt needs a team receipt to qualify. The list
checks the whole receipt until the first valid prompt, then skips receipt
lines. Without a prompt it keeps the last valid receipt's team.

Developer timed the full list by hand on 3,000 made-up records with
`compare.main` on macOS (M3 Pro). Each run had 12 receipts of nine roles.
Times in milliseconds are the medians of eight cached reads after one
warm-up, shown as ranges over the last two of four rounds. Other work
disturbed the first two rounds. The machine was in use. No chord or agent
ran. These figures cover Blood alone. The timings have no saved fixture.

| Records | Before (9d8fb1f5) | Check all (a7bc1e9c) | Skip after prompt (8a96b3d0) |
| --- | ---: | ---: | ---: |
| Prompt first, 100 with a run (41 MB) | 108–109 | 124 | 96–97 |
| Prompt first, all with a run (199 MB) | 464–468 | 1050–1069 | 111–117 |
| No prompt, all with a run (36,000 receipts) | 466–478 | 1048–1054 | 1046–1049 |

## CHD-700, 2026-12-27: upgrading and installing

- Q542. The entry decides which advice to give for an unknown install.
  `release.main` names the archive. `chord.main` gives the Blood build
  command so a rebuild keeps the port.
- Q543. Blood's HTTP client lacks proxies, IPv6 and gzip. Use the public
  package interfaces for the exchange and std for gzip. Leave roots, chain
  and host checks to `http.Tls`. Accept TLS 1.3 only and Blood's reasons
  for TLS and protocol failures. Bound replies to 64 MiB unpacked and
  silence to five minutes. Each read opens its own connection. GET and
  CONNECT identify only chord, without a version or machine details.
- Pass the environment unchanged. Replace invalid UTF-8 with U+FFFD only
  for the PATH search. Keep numeric order for large pre-release parts and
  take the last equally new Homebrew version (Q500). Fail with status 1
  if brew cannot start or its list is invalid UTF-8 (Q498). Replacing bad
  bytes could turn an unreadable version into a claim of success.
- Q544. Pack with npm offline behind the same wall as the trial install,
  scripts disabled, with private settings, prefix, cache and home. Check
  which settings npm reads before packing. Check the notices against the
  toolchain, locked packages, Dart sources and retained licence headers.
  A missing or empty notice stops the pack.
- Q545. Accept the macOS 15 minimum the compiler sets and print it at
  build time. Keep the formula without a minimum. Build only darwin-arm64
  (CHD-842, CHD-698). Keep all four optional npm dependencies but include
  only built targets in the formula. With no VM to configure the npm shim
  needs no extra variables and Homebrew can install straight into `bin`.
  Write the formula separately after packing so it uses the new sums.

### CHD-700, Q544 correction: separate network rules

The trial install allows the run's loopback listener (CHD-700 §5).
Packing denies all network access, including loopback. Before either
tarball is packed, npm must identify its built-in, project, user and
global settings files once each for both the platform and main packages.
All four paths must be inside the private folder for the run.

## CHD-700, 2026-12-27: trial installs

Keep the Dart app's install detection. Given both local tarballs by name,
npm installed the platform package beside `@chorded/chord` in a temporary
prefix offline. The shim gave the expected `--version` and `--help`, as did
the unpacked archive and the binary placed in the Cellar by hand following
the formula.

`chord upgrade -f --version 9.9.9` exited 1 in all three places without
starting a manager. The archive and the unrecognised npm layout gave the
release advice. The Cellar install explained the formula's version limit.
When the driver nested the platform package inside `@chorded/chord` in a
copy, the shim reached the stand-in for
`npm install --global @chorded/chord@9.9.9`. A registry install's layout
remains unverified.

In the Cellar, `fake.main` ran `brew upgrade ikatsuba/tap/chord` followed
by `brew list --versions chord` through a stand-in. No real brew ran.
See `docs/design/CHD-700.md` §10 for the guarded runs.

## CHD-771, 2026-12-27: named pipes in the ACP test

Keep the shell in `tool/acp_tests.ts` as in f4a68a1f (CHD-694). It opens
both ends of each pipe itself. The case passed 40 times in 40. With
`cat` in chord's place the earlier shell line hung 5 times in 3,000
after “Interrupted system call”, the present one 0 in 3,000.

Both counts are the designer's on macOS. The shell trial alternated the
line before f4a68a1f with that at efef7089, allowing five seconds each
(`pipes.log`, SHA-256 prefix `b23a5861`). In the export of efef7089 a
missing `lib/registry.dart` stopped the first attempt before any test or
app started (`loop.notables.log`, `c80fc4e4`). With the four Dart tables
in place the 40 runs used `fake.main` of 3fa7e00e behind the wall
(`5257e371`, `loop.log` `806c2569`).

## CHD-769 and CHD-804, 2026-12-27: a word and the first frame of a fork

Giving the batch back at the frame could make a streamed word miss it
(the wait left in CHD-694). Give the thread 3 ms to send again. In the
loop alone 2 ms still let a word miss a frame and 4 ms gained nothing.

If a large batch delays a frame that shows it, give it back right after
the flush. Otherwise each batch in a flood can wait a whole frame.
See `loop_probe.txt` and `flood_probe.txt` in `docs/design/evidence/CHD-769/`.
Both measure the loop alone. The same cause in the window is likely
but unproved.

A message that changes nothing on screen can come just before a fork
opens. Let one empty frame pass without starting another 16 ms wait.
Count the next even if empty, to bound the work.

In [nine rounds](design/evidence/CHD-769/results.md#after-the-mends)
a word every 10 ms reached the screen in 12.1 ms in the middle, against
26.0 before and 17.1 in Dart. At 20, 40 and 100 ms apart, words took
1.1–1.2 ms in both builds of the port and 18.0, 9.8 and 8.9 ms in Dart.
The flood took the same processor time but wrote more to the terminal,
15,127 bytes against 12,699. The reason is unknown.

## CHD-844: the move to Blood 0.0.25

We updated the locked packages from 0.0.19. Stricter ownership checks
required copies where a view outlived its source, a fallback moved a
value still in use or a test needed to change a borrowed value. The
code comparison now handles four more cases of `syntax` as plain (§5
of CHD-674). The port still colours the same nine languages.

`blood rewrite --from 0.0.23 --to 0.0.24` gave 784 notes by method name
alone. We applied none. Blood now accepts the examples from #857, #635
and #399, but dropping our workarounds would simplify nothing here.
It still refuses the examples from #363, #388 and #459.

Four changes in Blood needed care to keep the Dart app's behaviour.

- EPERM has its own kind, `NotPermitted`. Keep “Operation not permitted”
  for it and “Permission denied” for EACCES.
- `syntax` calls the shell command `echo` a keyword. Keep it plain and
  colour it as a function name before `(`, even with spaces in between.
- The decoder drops modifiers on an arrow for a number above 256.
  Keep the low bits as Dart does, after subtracting one.
- `yaml` joins two escaped surrogate halves in a double-quoted string.
  Reject those `\u` escapes in team files as Dart does. Check for invalid
  escapes separately and report other errors from the original text.

Like Dart, the 0.0.25 reader now refuses duplicate keys written with an
alias or as `1` and `0x1`, as well as `&a[b]` and `!!str[a]`.

The tests wait on real processes and threads. We switched off
`sleep_in_test` in `blood-lint.json`. The tests still sleep.

Release notices now read the locked packages from Blood's shared cache.
The Apple silicon build took 12 s with a warm store and came to 8,236,576
bytes. The Intel build (CHD-842) links since #6212 and came to 9.9 MB.
Both have a minimum macOS version of 15.0. Only `--version` and `--help`
were tried under Rosetta. Both ran. Intel stays out of the release.

## CHD-699, main: the keeper and the crash screen

The shell waits for the keeper so the terminal and exit status stay with
chord after a crash. The keeper starts the running file anew and checks
the suspended child's build. A child of `fork` cannot safely use Apple's
libraries before `exec`. Blood runs no cleanup hook on a trap.

Show the report for every window crash with a terminal and a crash message,
including the start page. Dart shows it only for drawing failures. Begin
cleanup at the crash so a report left on screen keeps no agent working
just because nobody pressed a key.

After a crash, signal only individual processes proven to belong to chord.
Group numbers can be reused. Check identity through macOS at run time and
look up the private `proc_signal_with_audittoken` by name. If it is absent,
skip the signals. Never fall back to a pid alone. See CHD-699 A §§1–3.

## CHD-699, owner: earlier comparisons

Keep the comparisons made in their own tasks. The trial of older scenes
found known differences and timing variations. The owner stopped the
replay there. CHD-699 B §3 lists the omissions.
2026-12-27 (owner): The Blood port is now the reference. Comparisons with Dart end here. Leave §13 and the evidence as they stand. CHD-845 covers removal of the comparison tools and their text.

## CHD-848, ship: the website in Blood

The site has its own package. A Wasm probe drew `chord.ui.StartPage` from
it and kept state between calls (658 kB raw). In `site/package.blood` the
`chord` dependency needs `.Clock .Env .Fs .Net .Process .Random .Scheduler
.Stdio .Tty` and `allow_ffi: true`. No workspace grant is needed. CHD-849
will add that dependency.

Like chord, the site draws through cellkit and tui. `cellkit/hosted.blood`
takes the place of the tty loop. Six items in `loop.blood` lost `priv`.
The SHA-256 of `chord.main` stayed the same.

Keep two sections, APP and INSTALL. The recordings belong on the chord
page. Unfinished pages say so. Paths under `/chord_tui` return “not found”
until CHD-851 settles them.

Split block letters by grapheme. Draw one box per missing grapheme.

Pinned wterm paints ↗, ⏺ and ▶ as white colour glyphs. In `@wterm/dom`
0.6.0, `dist/gpu-renderer.js` lines 215–218 treat extended pictographs
(`\p{Extended_Pictographic}`) outside the first 0x250 code points as colour.
Keep ↗ as in the reference. Use ► in place of ▶ in FIG. 1's caption.
The owner has yet to decide whether to fix wterm.

By the owner's rule of 28 December 2026, use only ego-browser. A screenshot
hangs on a still page in a background space, so the driver moves a corner
pixel while taking it.

The default release build of `site.wasm` was 791,390 bytes raw and
294,789 bytes with `gzip -9`. No size limit was set.

## CHD-849, ship: four live screens on the chord page

`/chord` uses chord's own prompt, permission box, plan and start page.
No agent, process, file or network stands behind them. A whole `Window`
with a scripted session worked too, but the site would have to handle
the shell, `/new`, files and settings. The Wasm took 6,524,727 bytes,
2,441,002 with `gzip -9`.

Use `StartPage` directly and the other three through `app/ui/alone.blood`.
They share five functions with `Window`. In core, `Wait.of_nobody` makes a
permission request without an agent. The saved screens in `app/ui` check
that chord still behaves as before. Moving lines alone changes the SHA-256
of `chord.main`.

One correction to CHD-848. Blood requires all nine capabilities listed
there in the site's own `caps` too. A build test checks that `site.wasm`
imports nothing. With chord's drawing code it grew from 791,390 bytes
to 1,711,668, or from 294,789 to 654,478 with `gzip -9`.

These choices differ from the Dart site. Tap a screen to enter it, its
tag or anywhere outside to leave. Ctrl+Q leaves the screen and stays on
the page. The wheel scrolls the page. The plan loops and starts over for
each prompt sent. Omit the fixture's Ctrl+T. The text offers only what
works here. Keep chord's own “1–9” hint even with four agents.

Keep wterm's keyboard exit. Tab right after Esc leaves the terminal.
Its text layer updates after 150 ms without drawing, so the text there
stands still while the plan works.

The index says ENTER OPENS until CHD-850 adds playback. A test checks
all 30 files in `site/recordings/` and compares the lengths shown with
the 120x36 recordings.

Since CHD-848 every page lost the first tap after the window shrank.
On press, wterm 0.6.0 scrolled the terminal to its hidden input, so the
press and release fell on different rows. On 28 December 2026 the owner
approved `overflow: clip` on `#terminal` in the site's own page (Q546).
Safari supports it from version 16. Keep wterm pinned. A browser test
checks that the first tap works.

## CHD-850, ship: the recordings and their player

On a recording's page use 120x36 only if its bar is in sight. A wide,
low window gets 80x20. FIG. 1 still goes by width alone. Pan only sideways
since the page scrolls up and down. Shift+← and Shift+→ reach the program
through wterm.

One frame makes a still, whatever the file's name. Labels mark steps.
Without labels every frame is a step. Only the last of several frames at
the same time shows, so step back to the latest step strictly before the
shown frame's time, or to zero. Played or stepped to, the last frame says
ENDED and keeps its own label if it has one.

At another size keep the same step and the time into it, short of the
next step. Start over if the step counts differ. Ended stays ended.

For visitors without a keyboard, a tap on the plate plays or pauses and a
row of buttons offers the controls. F1 lists Tab only where it leads
somewhere. The playback tests use made-up recordings because the thirty files
may be made again.

On 28 December 2026 the owner approved turning vertical swipes into wheel
events in the site's own script on every page (Q547). Pinned wterm 0.6.0
scrolls only for the wheel. Leave it unpatched.

Less than a cell's travel in both directions still counts as a tap.
A swipe never taps or glides. Like the wheel it does nothing over the
menu or the F1 panel. Two fingers leave pinch zoom to the browser.

A cut recording follows a sideways swipe cell by cell through the Wasm
export `site_pan`. Cellkit drops sideways wheel events and changing it
would change `chord.main`, which kept its SHA-256. We checked emulated
touch in ego-browser only. No real phone or iOS Safari was tested.

The default release build of `site.wasm` grew from 1,711,668 bytes to
1,744,324, or from 654,478 to 666,820 with `gzip -9`.

## CHD-851, ship: installing chord and finding old pages

`/install` offers the released chord. FROM SOURCE still builds the Dart
app. Copy the whole chain from clone through compile, with `&&` so a
failure stops it. Run `chord claude` in the visitor's project folder.
Leave the folder out of the command.

The owner kept Homebrew first even though the tap was at 0.74.0 (Q549).

Every card and the shell block have a COPY button. A tap elsewhere only
selects, so it cannot replace the clipboard by accident. Show COPIED only
when the browser confirms the write, NOT COPIED on refusal or without a
clipboard. Only the last copy's answer counts, and only until we leave
the page.

Replace `/chord_tui` and paths under it with the home address so Back goes
past them. On the 404 page a trailing … marks a path too long to show.

Keep the wide cream background on FIG. 1. The designer proposed ending it
at the edge of the recording. That choice is still the owner's.

Playback checks use made-up recordings because the real ones will be made
again. We tried emulated touch and a substitute clipboard in ego-browser.
We did not test on a real phone, in Safari or with a real clipboard.

The default release build of `site.wasm` grew from 1,744,324 bytes to
1,764,914, or from 666,820 to 675,253 with `gzip -9`.

## CHD-853, ship: recording chord on Blood for the website

The scripted agents wait for cues. Take each frame once the screen stands
still. Sampling at intervals as the Dart tool did would catch different
frames on each run. Keep the file when only clocks and lights change.
Ignore which of the three marks is lit. Ignore a call’s or group’s pulse
only when the screen says it is running.

Refuse a recording that shows details of the machine. Replacing them
would change what chord drew. Keep the same SHA-256 check as for live
runs so only approved builds start. That costs one more commit per release.

The player draws each row alone. Repeat at its start the colours tmux
carries over from the row above. Without them box edges lost their colour.

Chord on Blood could show all ten sessions. In resume (0:38), Enter on
`/exit` leaves an empty terminal and “started again” labels the picker.
The team members join one at a time. The reply in codeblocks (0:26)
arrives at a steady pace. Proposal runs for 0:03, edit and permission
for 0:04 each. We did not try a real phone.

## CHD-856, ship: chord on an Intel Mac

Chord's system calls needed no change. The layouts and constants we
checked agree on both targets. In both builds the compiler's IR declares
and calls `open`, `openat`, `fcntl` and `ioctl` as variadic. Each target
has its own calling convention.

Blood passes a struct to an `extern` function by pointer unless marked
`move`. Signalling a process by token needs the pointer. When we passed
the token by value the probe caught the failure on x64 alone.

We link `select` where the x64 headers ask for `select$1050`. In a
separate C program on x64 under Rosetta the two gave the same answers
in ten cases. On arm64 there is only `select`.

`chord upgrade` always named the darwin-arm64 archive. It now names the
archive for the running build. Blood's `std` gives no processor at compile
time. We use `uname` because macOS tells an x64 program under Rosetta
that it runs on x86_64. Check Linux separately in CHD-698.

Chord picks no adapter binary by processor. It starts `npx` or `uvx` with
a package name, an installed CLI or the command in settings.

On 29 December 2026 the owner approved reading Claude and Codex limits
on Intel Macs too (Q550). Linux still refuses until CHD-698. On arm64 we
checked the readers' answers with fixtures and scripted programs. On x64
we checked only that each reader reached the search on PATH. We ran
neither the real `claude` nor the real `codex`.

In CHD-696 one forced cut at 15 seconds on arm64 lost all three
`cancelled` updates. In CHD-856, once on arm64 and once on x64 under
Rosetta, each task had one `subagent_update` instead of two. The counts
did not identify the missing state. A later x64 run passed the revised
check. We kept no records from it, so either outcome was possible.

For `stuck` alone, `leaving.ts` accepts records missing all three
`cancelled` updates, one for each running task. Losing just one or two
still fails the check.

We ran x64 under Rosetta. We had no Intel Mac to check the build's
requirements (x86-64-v3, including AVX2 and BMI2, and macOS 15), timing
or real provider limits. The Intel kernel may also answer the private
calls for process identity and signalling by token differently. No public
header describes the version field used to identify a process.

## CHD-698, ship: chord on Linux

The same code starts agents, watches commands and closes a session on
both systems. The host supplies the calls, layouts and numbers that differ.
On Linux we bind `posix_spawn_file_actions_addchdir_np` directly. Blood
0.0.25 looks it up by name, which would require `std.Unsafe` in every
test that supplies a live kernel.

A window, `-p` and `acp` refuse to start without a readable `/proc`.
They need it to tell which processes are theirs. Help, version and
`agents` still work. We identify a process by its pid and start tick,
kept as an integer throughout. We accept the risk of a pid being reused
within the same 10 ms tick. The pair survives an exec.

Linux cannot start a program suspended as macOS does. With a keeper,
the window starts a copy of itself as a gate, even for the editor.
`/proc/self/exe` gives the running build to both window and gate even
after an upgrade. Under Rosetta a removed file cannot start again.

The window tells the keeper who it started before it sends the byte
that lets the gate run the program. If the window dies first the socket
closes and the gate exits. A stopped child could wait forever. A shell
would change the environment and speak for a failed exec. We could not
count on Blood being safe after a fork in a threaded window.

The window watches the socket alongside the pipes so it can still leave.
It holds back news of the child until the gate answers. A failed exec
returns its errno and chord reports the failure once. After five seconds
without an answer chord kills the group, or the editor alone.

The keeper becomes a subreaper only to anchor groups the window named.
An orphan might just as well be a browser meant to stay open. Before
reaping an orphan the keeper peeks at its pid, then reads the window's
messages. Reading first could miss a leader named between the two.
After the window dies the keeper leaves leaders unreaped. Before each
group signal it checks that the leader is its child and still has the
identity the window gave. If unsure it sends nothing and tries again.
Only the named editor can hold the terminal. An unreadable process
elsewhere cannot delay the crash screen as in CHD-854.

Linux can report success for a signal to a group of zombies. One walk
of `/proc` can miss a child forked behind the walk just before its parent
exits. It takes two consecutive walks that agree on every identity, with
nobody missing or alive, to count the group empty. After KILL one walk
suffices because no fork gets past it. We report an empty group as ESRCH
and keep EPERM for a refusal.

An epoll queue watches a pidfd for each child. Where `pidfd_open` fails,
including under Rosetta, a 20 ms timer asks `waitid` about that child
alone. The keeper blocks signals and reads them through signalfd.
Ignoring a signal could discard one already waiting. The window uses
Blood's own signalfd. Only the writing thread blocks SIGPIPE and takes
it after a broken pipe so children inherit no change. We restore Linux
terminal modes without discarding output. A dead session leader does
not hold up the last write there.

For images try `wl-paste` on Wayland, then `xclip` on X11 if the first
tool is missing. Ask for types first and prefer PNG. Both calls share
one timeout and one stop. Links open separately with `xdg-open`. In WSL
outside SSH and containers prefer Windows PowerShell when available.
We tested that choice with fixtures. We tried neither WSL nor a real
Wayland or X clipboard.

On 29 December 2026 the owner kept the Dart app's rule for Linux
(Q551). Chord refuses to read Claude and Codex limits on either
processor. It looks up neither program for that purpose. Upgrades
use `linux-arm64` or `linux-x64` according to the running machine.

The live checks need both halves of the wall. The container has only
loopback, a read-only root and a read-only checkout. Each home has its
own unprivileged uid so concurrent runs cannot write in each other's
homes or signal each other's processes. Root checks the scripts, build
and confinement outside the home, then drops its rights. It executes
nothing from a home and follows no links when reading results.

In the Debian 13 builds only `fmod` in the fork clock needed glibc
2.38. Taking the remainder in whole milliseconds brings the minimum
down to 2.34 for both binaries. Arm64 needs `libc.so.6` and
x64 also needs `libm.so.6` for `trunc` and `floor`. An older glibc is
the loader's to refuse before chord can say anything, even for `--help`.
We read the minimum from symbol versions alone. We did not try
Debian 12, Ubuntu 22.04 or Alpine. There is no musl build.

Blood defaults to Armv8.2 with dotprod and x86-64-v3. The x64 binary
carries no ISA note. It can start on an older processor and die at the
first unsupported instruction. For live checks under Rosetta we
cross-build with `BLOOD_CPU=generic` on arm64. That leaves the default x64
code and the pidfd path untested by those checks. CHD-857 decides which
builds to ship.

Under Rosetta a Blood program sent SIGSEGV exits with code 139.
Rosetta leaves the one-shot signal handler in place. A small program
in QEMU showed that the x64 Linux kernel resets it. `print_tests.ts`
skips only that case and only when its probe finds this behaviour
under Rosetta.

For CHD-857, `--symbols` takes the Linux arm64 chord binary from 8.2 MB
to 51.9 MB. Running `strip --strip-debug` afterwards leaves 13.2 MB.
A small program still named its own frames after stripping. We did
not try a crash of chord itself built with `--symbols`.

We had no physical x64 Linux machine. In QEMU we limited the suite to
`app/host`. We did not run the whole `blood test` on Linux x64. Only
a test covered chord's refusal to start without `/proc`.

## CHD-857, ship: release builds for four systems

Ship both Linux binaries with `BLOOD_CPU=generic`. With Blood's defaults
an older processor can start chord and crash partway through a session
at the first unsupported instruction. Both binaries still contain crypto
instructions. We saw processor checks but did not trace every path or
run on processors without those instructions.

Set `BLOOD_NO_RELR=1` for both. Blood packs relocations only when building
for its own host with glibc 2.36 or later. With packed relocations glibc
2.35 refuses the binary for lack of `GLIBC_ABI_DT_RELR`. Without them the
symbol versions require glibc 2.34. Both binaries started on Ubuntu 22.04
(2.35) and Debian 12 (2.36). Ubuntu 20.04 (2.31) refused x64. We did not
try arm64 there.

Keep macOS 15.0 and Homebrew's `:sequoia` for both Macs.
`MACOSX_DEPLOYMENT_TARGET=14.4`, the lowest Blood takes, built an arm64
binary that started on the builder's newer macOS. We did not try it on
14. CHD-842 takes that up. Each Mac build gets a fresh store so it
cannot reuse code built with other settings. Drop the deployment
target and all `BLOOD_*` variables except `BLOOD_PKG_CACHE` and
`BLOOD_CACHE_DIR` so Blood uses its defaults.

As in the Dart app, neither the npm launcher nor the formula checks for
musl or an old glibc. The Linux packages' `libc` field tells npm to skip
them on musl. When the package is missing the launcher names the minimum
systems. The loader refuses an old glibc. The main npm package carries
the port's own README so its build commands and requirements match chord.

## CHD-858, developer: Deno keeps apart from the adapter's `package.json`

At one root Deno 2.9.7 takes the Bun tooling's `package.json` for its own: with
`bun install` not yet done, type checking the scripts under `tool/` fails with
"Could not find "@types/node" in a node_modules folder". `deno.json` at the
root now says `"nodeModulesDir": "none"`. Deno finds it from the script's own
folder, so it also reaches the scripts that the live scripts start themselves,
with an empty environment. The tests and `deno check` pass with
`node_modules/` there and without.

Set aside: `--no-config` and `DENO_NO_PACKAGE_JSON=1` work too, but have to
stand in every command and every start; an empty `deno.json` changes nothing;
one each in `tool/` and `site/tool/` is not found by commands that reach both.
Neither Bun nor Blood needed anything: each reads only the members it names.

## CHD-861: the project's tools in Blood

The owner decided on 29 December 2026 that tools kept in this repository
are written in Blood. Deno is for temporary scripts and those outside. The
owner also chose the shape: one command line for the project, as
`bun dev` was in TypeScript and `tool/dev.dart` in Dart. It is the package
`dev`, run as `blood run dev.main -- <command>`. The release's builds,
NOTICES, archives, npm packages and formula moved there first. What is
still in Deno joins it with CHD-863.

`dev` has its own folder, `tool/dev`. `tool/release` keeps only the entry
of the shipped binary, because NOTICES covers every source under it. All
programs of a release start through one service, which tests replace and
which CHD-862 can use for a dry run.

The notices stage runs on any system: the website's build takes its
NOTICES from it, on Linux in CI. The other stages still ask for a Mac
with Apple silicon.

The control of npm's wall and launcher is `tool/walling`, a program and
not a `blood test`, as it starts the one reviewed node.

GitHub's Mac runs the tests without the tag `clock`. On main's run
52530562842 it passed all 3039 others, but failed 4 of the 93 tagged ones
even one at a time, because that machine stalls for tens of milliseconds by
itself. Wider bounds would have hidden real delays. Both Linux jobs run the
tagged tests, and on a Mac they are run by hand before a release. The four:

- `cellkit`, loop: keys, a paste in pieces and an escape alone are heard,
  and nothing after the key that quits.
- `cellkit`, loop: without the terminal it goes on with messages and what
  is due, until it is to take it again.
- `cellkit`, loop: a batch that holds a frame up is given back behind it,
  and those that take as long after it with their frames.
- `chord.host.watching`: the first that has it end is told, a silent stop
  is not, and what comes after is dropped.

## CHD-862, lead: how the release signs, notarises and publishes

The model is the Dart release at `dart-final`. Its order, options, words and
refusals stand unless this entry says otherwise.

Stages: `install`, `quality`, `build`, `sign`, `selftest`, `notarise`,
`notices`, `pack`, `formula`, `publish`. `build` is Dart's `compile`;
`notices` and `formula` were part of its `pack`.

- **Local runs.** A run of nothing but `install`, `quality`, `build`,
  `selftest`, `notices`, `pack` and `formula`, without `--bump`, `--channel`
  or `--dry-run`, and with no release unfinished, needs no sign-in, guard,
  lock or state. CI's site build uses `--only notices` this way, and that
  run alone never looks at a state. Its Mac binaries are signed ad hoc and
  `pack` says they are not notarised. Everything else is a release.
- **Only recorded bytes go out.** In a release `pack` takes the Mac binaries
  only at the sums `notarise` recorded. It unpacks every archive and npm
  tarball and compares the binary inside with the one it was made from.
  Dart installed the tarballs with npm; the port's npm has no network.
- **A dry run changes nothing outside `build/`.** Dart's made the version
  commit and dropped it, could run `npm login` and submitted to Apple. Ours
  reads, runs the stages from `install` to `formula` for real except
  `notarise`, and prints what the bump, `notarise` and `publish` would do.
  With `--bump` the binaries therefore still say the version of the tree,
  and it says so. `sign` does use the Developer ID, as in Dart. The run
  takes the lock and lets it go. Scratch folders in the system's temporary
  folder are allowed, as npm's box must stand outside the tree. They go when
  the run returns; one that is killed may leave them, and nothing reads them
  again. Blood may fill its own caches.
- **Each stage works on what this release made.** `sign` and `selftest` need
  `build`, `notarise` needs `sign`, `pack` needs `notarise`, `formula` and
  `publish` need `pack`. A missing one is refused before anything begins, and
  a stage that runs clears the later ones that were done. Dart asked this of
  `pack` and `publish` alone, so a new build could have been tested while an
  earlier one was published.
- **An npm publish cut short.** Dart asked npm once and published again. Ours
  asks for two minutes first, and if the second publish fails waits as after
  the first. npm takes a version once only, so nothing is published twice.
  Whatever npm turns out to have must match the tarball's sha512.
- **`--bump` needs `publish`.** Dart's run without `publish` committed the
  version and dropped it at the end, by signal handlers if need be. The dry
  run covers that rehearsal without touching the branch.
- **A failed push.** Dart kept the version commit for the next run. Ours
  asks origin first: if it has the commit, the push went through; if it has
  another, the commit is undone with `git reset --keep` and the state goes;
  if origin cannot be asked, the commit stays and the next run settles it.
- **Reading origin.** `git ls-remote` in place of `git fetch`, which writes
  to the clone.
- **The identity.** Dart listed the keychain's identities with `security`.
  Ours signs a throwaway copy of a small binary under `build/` before any
  other work and reads the team back from the signature. Nothing but
  `codesign` and `notarytool` touches the keychain, and the key, the
  certificate and the timestamp service are proven at once.
- **The version commit** holds `core/version.blood` alone. The saved answers
  leave the version out. The website's recordings name it, but making them
  takes a reviewed sum in `BUILDS` first and they are in no package. The end
  of the run says that they are due, and that `build/release/chord.rb` waits
  for the tap (CHD-852).
- **`quality`** asks `gh` whether the job `check` of CI passed for the
  commit the release starts from. If so it leaves out `blood check` and the
  suite. `blood lint`, which CI does not run, and the `clock` tests always
  run. A version commit on top of it does not count as another commit.
- **The self-test** starts each release binary with `--version` alone, in an
  empty environment: x64 under Rosetta, Linux in a container without a
  network. Dart also drove a window, `-p` and `acp` on its fake agent. The
  release binary may not be started that way here, because its window reads
  the person's real limits. The live checks do it on `fake.main`.
- **The state** has format 2, so one that the Dart release left is refused.

## CHD-866, main: the saved screens keep one version

The version commit of 0.79.0 turned main red: the header and the start page
draw the version, so every saved window had 0.78.0 in it. CHD-862 said that
the saved answers leave the version out, which is not so for the screens.

`unlike` now reads the version drawn as `SAVED_VERSION` before it compares
or writes a screen. A release changes no screen as long as its version is as
long as that one. A longer or shorter version, `1.0.0` say, moves what is
centred and cut, and the screens are then taken anew with it.

## CHD-869, ship: blood mode

The owner chose the look from mockups and named the command `/blood-mode`
(Q554), so that `/blood` stays the skill of people who write Blood.

- **The setting** `bloodMode`, "on" or "off", stands beside `theme` and not
  among its values: the mode changes the reds of whichever theme is in use.
- **The last command.** `/blood-mode` stands at the end of the `/` list, not
  by letter. The first command that matches is lit, so by letter `/` and
  Enter would have switched the mode.
- **`/blood`.** Chord's names win ties, yet an agent's command typed in full
  goes ahead of `/blood-mode`. No other tie changed: `/e` still lights
  `/clear` where an agent has an `e`.
- **The flood** is a function of time, size and two grids in `cellkit`, which
  knows nothing of chord. The mockup's noise came from a sine whose last
  digits differ between machines. An integer hash gives the same shapes
  everywhere, so a test can hold a frame.
- **What ends the flood.** A key, a paste or a mouse press ends it and is
  handled as ever. So does a request or a question that arrives. It does not
  begin while any agent of the window waits for the person, as nothing may
  cover what waits.
- **A running item** is marked in #dc1f3a on a dark ground, not in the accent
  #ff3b52, which is too near the error's #ff6b80 for a mark that stands
  alone.
- **The permission dialog** keeps its colours, and with them the green of the
  path to a subagent that asks. Diffs, warnings, errors and the agents' own
  colours stay too.

## CHD-872, ship: limits are read on Linux too

On 31 December 2026 the owner took Claude and Codex limits on Linux into
0.81.0. This replaces the rule of 29 December (Q551, under CHD-698).

- **What kept Linux out** was a check of the system alone, `is_supported`.
  It now takes macOS and Linux on arm64 and x86-64. Any other system is
  refused in the same words as before. Nothing else in the reading had to
  change. Its deadlines, output caps and requests are the same on both.
- **What was checked.** The real reader ran against stand-ins. For Codex
  that is a script started by `env` and a `node` of ours, as npm installs
  it, on arm64. The end of its whole group was seen after an answer, a
  timeout and a cancel, with a child that ignores SIGTERM.
- **Claude's stand-in is the probe `tool/hosting` itself**, reached by a
  link named `claude`. The reader takes only a native program for Claude,
  and `blood test` can build none. It ran on arm64, and on x64 under
  Rosetta.
- **What was not checked.** No signed-in `claude` or `codex` was started on
  Linux, and nothing ran on a real x64 machine. README and the guide say so
  until the owner has tried the real programs there.

## CHD-874, ship: the move to Blood 0.0.29

We updated the locked packages from 0.0.25. Chord's behaviour, keys, saved
answers and saved screens stay as they were. `blood rewrite` ran once, from
0.0.25 to 0.0.29, as each step on the way refuses names that a later version
renames. Its 231 notes by method name alone were not applied.

- **TLS** now needs a provider. `chord upgrade` is the only user of it, and
  takes `tls.Unaudited`, Blood's own, which is what it ran on before.
  `tls.awslc` would add an outside library to the binary. It is provided
  once for an exchange, redirects included, in `app/upgrading/registry.blood`.
  A connection that does not come to TLS is given back, and we close it.
- **Two entries moved.** Blood gives an entry nothing of the system when
  other packages depend on its package. `chord.main` is now in `tool/chord`
  and `dev.main` in `tool/command`. The commands are the same. Only building
  an entry shows this fault. `blood check` and `blood lint` stay clean.
- **A package must be declared to be named.** `core` may not name `chord.ui`,
  even in a test, so the words on where the window shows runs of teams moved
  to `core`.
- **Whole numbers beyond 64 bits** in a team file stay numbers, by main's
  decision. `yaml` no longer reads a plain integer as a float, which would
  have made text of them. `core/yaml_value.blood` checks for the digits itself.
- **A line feed** is ctrl+j to the decoder too, so `cellkit/input.blood` no
  longer rewrites it. A test holds Enter, ctrl+j and alt with either, from
  terminals with and without kitty's keys and in a paste.
- **`{ CONST }` in a pattern** always binds a new name and the compiler says
  nothing. None of some 3,700 struct and variant patterns meant the constant.
- **Colours from 16 up** come back from `terminal.pack_color` as the palette's,
  also where `terminal.ansi` made them. Chord asks `ansi` for the first 16
  alone, so nothing on screen changed. A test helper did ask for more.
- **`addchdir_np` keeps its binding of ours.** On Linux `actions_dir` still
  makes the compiler refuse each test that provides `Kernel.Live`.

Of the three issues CHD-844 names, #363 is fixed. #388 and #459 are open.
No copy in the code says that it was made for #363, so none was removed.

## CHD-876, ship: `chord mcp` reads MCP with chord's own code

Blood has an MCP package since CHD-674: `pkg/mcp`, on `pkg/jsonrpc`. We
read its source at v0.0.29 and did not build it. `chord mcp` shares
`core/serving` with chord's HTTP server instead, for four reasons.

- The package has elicitation for the 2026-07-28 protocol alone. In
  2025-06-18 and 2025-11-25 it cannot send `elicitation/create`, and the
  client's answer has no event.
- It leaves the check of a tool's arguments to its caller. Ours is there.
- It answers `server/discover` as a server of 2026-07-28. We refuse it with
  -32601, so that a client goes on to `initialize`.
- It reads JSON-RPC by `pkg/jsonrpc`, which Q483 (CHD-674) decided against.

With it chord would have two servers' worth of MCP code.

## CHD-876, ship: when a mode or a model named to `chord mcp` holds

An outside client may name the mode an agent works under. Its first prompt
goes out only if the agent is known to be in it. The same goes for a model.

- A success of `session/set_mode` or `session/set_model` confirms. ACP gives
  them no other answer, so asking for more would refuse sound agents.
- `session/set_config_option` answers with the options and their values. It
  confirms only if the value asked for is among them, or if an update names
  it after the request went out. What chord fills in for an agent that leaves
  the options out is no confirmation. Only the option that was asked for
  counts, by its id. Another of the same category confirms nothing.
- The agent's last word counts, in the order it came. An update that came
  before the answer to `session/new` is older than that answer. Another mode
  or model told after the success and before the first prompt goes out is a
  refusal, as is none at all.

Nothing changes for `chord acp`, for the window or for an agent's own tools.
There a mode that is not confirmed is still taken as set.

## CHD-876, ship: when a reply of `chord mcp` counts as read

A call may be taken back just as its answer goes out. The client then drops
an answer that held a reply, and the model never sees it.

- An answer that is handed over makes its replies and refusals read. If the
  client takes that call back later, they are unread again, once.
- With nothing unread `read_reply` gives again all that was last given for
  that agent, each with `"read":true`. An answer that got lost without a word
  from the client is found that way.
- So no session id is given twice in the life of a `chord mcp`, and an agent
  that failed is kept for a while after its end was told. A late word of the
  client must not reach another agent.

## CHD-876, ship: who decides what in `chord mcp`

- **Permissions are the person's**, by the owner's word of 1 January 2027.
  Where a call names no mode, the settings for that agent hold, as in the
  window. There is no read-only default and no cap. chord cannot tell
  whether the person asked for the mode a caller names. Before the agent
  starts, only the client's own prompt for the call can show it to them.
- **A request beyond the mode** goes to the person by elicitation, or is
  refused and told. It waits for a call to that agent: the 2025 versions of
  MCP neither forbid nor promise one outside a call, and we found no word
  that Claude Code or Codex shows it there.
- **A call waits 50 s.** Codex documents a limit of 60 s for a tool, the
  shortest we found. The time stands still while the person is asked.
- **A cancel ends the wait alone.** Clients cancel also where they only lose
  patience, and the turn has cost money by then. `close_agent` stops it.
- **The name `chord-mcp`** is advised for the client's own configuration.
  codex-acp 2.16.1 leaves out a server it is given under a name that Codex's
  configuration has. chord gives its own as `chord`, and as `chord-2` only
  where a server it hands over itself has that name.
- **The guard looks at the parents too**, as Codex starts an MCP server with
  a few variables of its environment. Only `open_agent` is refused below
  another `chord mcp`, so that the agent is told why.

## CHD-877: every adapter at its latest stable release again

The rule of CHD-670 (Q478) held: npm's `latest` or PyPI's `info.version`, no
prerelease. Fifteen pins moved on 2 January 2027. grok is at 1.0.122, where the
ACP Registry lists 1.0.124, an npm alpha. Launch words and variables stayed.

- **Claude's mode after a resume is the adapter's.** claude-agent-acp 0.120.1
  no longer resumes in `bypassPermissions`. It takes the `defaultMode` of
  Claude's settings, or else `auto` or `default`. The record does not put the
  old mode back: what asks for no permission is chosen anew.
- **A background command of Claude's shows its output as it runs.** Those
  updates are not a cycle of the agent's own, and do not keep it at work.
- **Claude's cost after a resume goes on from the saved total**, as the Agent
  SDK's words for `total_cost_usd` say. The first turn counts from the
  record's last cost. A total below it has begun anew and counts from nothing.
  An old transcript without a saved total can so have one turn counted too
  low, if that turn alone costs as much as all before it. Forks stay as they
  were: we found no total among what the SDK copies.
- **Codex's text at a command's end takes the place of its terminal's output**
  where codex-acp 2.18.0 sends both. Only the end of the command counts.
- **codex-acp 2.18.0 still leaves out** a server it is given under a name that
  Codex's configuration has, so the advice of CHD-876 stands.
- **Droid's questions are not confirmed.** The text of their form cannot be
  read in droid 1.44.1's package, as in 1.39.0's (CHD-671). Where it changed
  they show as a plain form, which can still be answered.

## CHD-879: the release brings up Docker and its Linux container itself

The owner's word of 2 January 2027: a release starts what it needs, and no
script has to run before it.

- **It comes after the checks that only ask**, and before the npm sign-in and
  the version commit. A failed start so costs nothing that cannot be undone.
  A run without `build` and `selftest` does not touch Docker.
- **Docker is started by its context**, OrbStack or Docker Desktop, and stays
  on. With another context or `DOCKER_HOST` the release says what to do.
- **The container goes back to how it stood.** One that was missing is
  removed, one that was stopped is stopped, one that ran is left alone. It is
  acted on by its id and only with the label of `box.ts`. `box.ts down` would
  remove the machine of the live scripts as well. The image stays.
- **A cleanup that fails is told** and changes nothing about how the run ended.
- **Ctrl+C ends the program that runs**, and the release then refuses the
  stage, cleans up and gives its lock back. Under `blood run` the prompt is
  back before that is done. A closed terminal or a KILL leaves the container.
