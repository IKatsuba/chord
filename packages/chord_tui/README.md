# chord_tui

The Flutter way, for the terminal: a Dart framework for rich terminal interfaces, compiled to a native binary or WebAssembly.

Widgets, state, layout in cells, rich text and keyboard actions, with a headless tester. Written from scratch, with no dependency on another terminal UI framework. Supports macOS, Linux and browsers.

## Install

```sh
dart pub add chord_tui
```

Requires Dart 3.11.0 or later. Import `package:chord_tui/chord_tui.dart` in your app. Compile it with `dart compile exe` to run without a Dart runtime.

## The idea

```dart
import 'package:chord_tui/chord_tui.dart';

void main() => runApp(const App());

class App extends StatefulWidget {
  const App({super.key});

  @override
  State<App> createState() => _AppState();
}

class _AppState extends State<App> {
  var expanded = false;

  @override
  Widget build(BuildContext context) => Actions(
    bindings: [
      Binding('ctrl+o', 'Toggle tool details',
          () => setState(() => expanded = !expanded)),
      Binding('ctrl+q', 'Quit', () => exitApp(context)),
    ],
    child: Column(children: [
      Expanded(
        child: Fold(
          title: 'Run checks',
          open: expanded,
          child: Code(r'$ dart analyze', language: 'shell'),
        ),
      ),
      const KeyHelp(),
    ]),
  );
}
```

Ctrl+O opens or closes the fold; Ctrl+Q quits. The same app is in [example/main.dart](example/main.dart).

## What the framework gives

- **Widgets and state:** `StatelessWidget`, `StatefulWidget`, `setState`, `InheritedWidget` and `ErrorBoundary`.
- **Layout in cells:** flex rows and columns, constraints, stacks, anchored overlays, focus scopes and scroll views. Focus survives eligible moves within a tree; crossing scopes cancels pending chords.
- **Text measured in cells:** block-glyph display text, graphemes, emoji, CJK and ANSI styles, wrapping and truncation without splitting graphemes.
- **Keys and actions:** bindings, chords, grouped help, `KeyHelpBoundary` for embedded widgets and runtime rebinding; kitty keyboard support with legacy input.
- **Rich widgets:** Markdown, highlighted code, numbered diffs, virtualised lists with bottom following, multiline editing with selection and movement by logical lines and displayed rows, fuzzy pickers, command palettes, folds, tables, dialogs, buttons, links, scrollbars, validated forms and recorded terminal playback.
- **Terminal services:** themes, cursors, clipboard copy, external editing, notifications, terminal user variables, system link opening (PowerShell on Windows and supported WSL setups; only failure to start the opener is reported), captured mouse drags and semantic text selection.
- **Rendering and tests:** changed cells are written per frame; the first frame waits only for the background answer, a device attributes (DA1) reply or 100 ms, without waiting for kitty keyboard support. Widgets can be rendered and driven without a terminal.

`TextArea` binds OpenTUI's default editing keys, with descriptions for key help: character and word moves, word and line deletes, undo/redo and Shift selection. Super/Command+A selects all; Super/Command+Z and Super/Command+Shift+Z undo and redo. `TextArea.editingKeys` lists the bindings; pass keys in `unhandledKeys` to leave them to the app. Home/End are left out by default; pass an empty set to enable them.

Super/Command+Left/Right and Alt+A/Alt+E move to the displayed row's start/end. `TextAreaController.moveToRowStart(layout)` and `moveToRowEnd(layout)` use a `TextAreaLayout`; row end stays before the last grapheme when the line continues. Ctrl+A/Ctrl+E move to logical line ends, stepping over the break when already there; Ctrl+U at a line's start joins the lines.

`TextAreaController.selection` is a `TextSelection` in grapheme offsets; `selectedText` reads it and moves with `select: true` extend it. Typing, paste, character and word deletes replace it. Plain horizontal moves collapse it to an edge; vertical moves clear it before moving. `TextArea.selectionStyle` overrides `Theme.selection` over the text's own styles. No copy key is bound.

On macOS and Linux, `StdioTerminal` sets raw mode through libc, falling back to `stty`, then Dart's input modes. It keeps the original terminal attributes across editor handoffs; a failed libc restore is retried at the next handoff or exit and reported unless its own tty input has ended and flushing also fails.

`Terminal.setUserVariable(name, value)` sets an OSC 1337 user variable; `StdioTerminal` forwards it through tmux. Names must be nonempty and contain only ASCII letters, digits and underscores. `userVariableBytes` builds the sequence with a base64 UTF-8 value; `tmuxPassthrough` wraps bytes for tmux with `allow-passthrough` enabled.

`FilledButton` and `OutlinedButton` take an `action` id from an ancestor `Actions`; `Actions.maybeBindingOf(context, id)` reads its current binding. Buttons show the rebound shortcut; `dense: true` puts it inside a one-row face. `Link` opens a URI or invokes an action. Set `canRequestFocus: false` on buttons and links when their containing list owns focus. `Box` and `DecoratedBox` accept `titleStyle` separately from their border style.

`ListView.builder` measures the view and a page above and below it; moves of up to four pages also measure the rows they pass. Unmeasured items count at the measured heights' rounded mean, at least one row, and stay estimated until approached. `ItemExtents.estimate` gives that height and `ItemExtents.unknownCount` counts unmeasured items. `ScrollController.isEstimated` marks approximate totals and positions, including the scrollbar; `rowsBelowEstimated` marks an approximate `rowsBelow`. Visible rows stay exact and anchored as estimates change. Home, End and `jumpToAnchor` place exact targets; `jumpToAnchor` never resumes following. A distant `jumpTo(row)` lands in estimated row space.

For exact heights everywhere, give a pure `itemExtentBuilder` or use `measureAll: true` for short lists that need every item measured before layout; do not combine them. With `itemExtentBuilder`, appends compute only new heights at unchanged width and a stable non-null `itemExtentVersion`. Change it when data, order or height inputs change. A null version, smaller count, changed width or new version recomputes all heights.

`ListView.isMeasuring(context)` is true for items built only to measure, then released without drawing. Skip drawing and selection work while keeping the same height; it is false for visible items and outside a list. Custom `ListChildManager` implementations provide `measureItemAt(index)` for these items.

A `SelectionChildDelegate` can take an optional `indexOfCodeBlock` callback returning the logical item index for a code block. `SelectionController.revealCodeBlock` then shapes only that item to find the block; a missing, out-of-range or wrong hint falls back to searching the list.

`SingleChildScrollView` scrolls a live widget tree with a `ScrollController`; `Scrollbar` draws its position. `Scrollable.ensureVisible(context)` reveals a descendant, and `Scrollable.rowOf(context)` gives its content row. `scrollsOnWheel` defaults to true on the scroll view and false on `ListView`. `runApp` merges adjacent wheel reports across reads when their cell, modifiers and direction match. A step waits at most one frame and uses the geometry current at dispatch. Other input dispatches kept reports first; suspend and exit drop them.

`CommandPalette` searches named `CommandGroup`s of `Command`s by label and trailing key or command. `CommandGroup.fromActions` reads the focused bindings, including rebound keys. `showCommandPalette` opens it over an `Overlay`; Enter closes it and runs the highlighted command, Esc closes without running. A `CommandPaletteController` can close it from outside. [example/command_palette.dart](example/command_palette.dart) shows grouped commands and actions.

`DisplayText` draws scalable text from a built-in 5x7 block-glyph table. `DisplayText.rich` colours individual runs; `DisplayText.measure` gives the cell dimensions for a `DisplaySize`.

## Browser apps

Import `package:chord_tui/web.dart` for `WebTerminal`. The page supplies `globalThis.chordTerminal`: its current columns and rows, a write function, and callbacks for input and resizing. For wterm (`@wterm/dom`), set up the host before starting the compiled Dart app:

```js
import { WTerm } from '@wterm/dom';

const listeners = { data: [], resize: [] };
const term = new WTerm(document.getElementById('terminal'), {
  autoResize: true,
  onData: (data) => listeners.data.forEach((f) => f(data)),
  onResize: (cols, rows) => listeners.resize.forEach((f) => f(cols, rows)),
});
await term.init();
globalThis.chordTerminal = {
  get cols() { return term.cols; },
  get rows() { return term.rows; },
  write: (data) => term.write(data),
  onData: (f) => listeners.data.push(f),
  onResize: (f) => listeners.resize.push(f),
};
const { compileStreaming } = await import('./main.mjs');
const app = await (await compileStreaming(fetch('main.wasm'))).instantiate({});
app.invokeMain();
term.focus();
```

Use this as a module script. The page needs a sized `terminal` element, wterm's stylesheet and module imports; [the site's host page](../../site/web/index.html) shows the complete setup. Save the Dart example above as `main.dart`, add `import 'package:chord_tui/web.dart';` and replace its `main` with:

```dart
final terminal = WebTerminal(mouse: true);

Future<void> main() => runApp(
  const App(),
  terminal: terminal,
  exitProcess: false,
  handleSignals: false,
);
```

Compile with `dart compile wasm main.dart -o main.wasm` and serve the output with the host page. Reuse one `WebTerminal` for the page's lifetime across `runApp` calls. It copies through `navigator.clipboard`, opens links in a new tab and sets the page title. `HostTerminal`, also in `web.dart`, accepts plain Dart write and size callbacks with input and resize streams for other hosts. Neither terminal can suspend for a process or run an external editor. Under Wasm, `runApp` returns on quit and completes with an error on failure.

## Recorded terminals and embedded help

`TerminalRecording` holds a terminal's size and timed `TerminalRecordingFrame` rows with ANSI styles and optional step labels; `TerminalRecording.fromJson` reads version 1 recordings. `PlaybackController` plays, pauses, seeks and steps through them. `Playback` draws the current frame, and `PlaybackBar` shows its time and step. While focused, Space plays or pauses, Left/Right or H/L step, R restarts and Shift+arrows pan a clipped recording. Dispose the controller when finished; [example/playback.dart](example/playback.dart) is a complete app.

Wrap an embedded widget in `KeyHelpBoundary` to keep its `KeyHelp` limited to its own active bindings. Its `taken` set hides bindings whose first key the host captures. The boundary changes help listings only; the host still handles those keys. `ExitScope(onExit: callback, child: widget)` intercepts `exitApp(context)` within an embedded widget.

## Examples

From this package's folder in the [repository](https://github.com/IKatsuba/chord), run `dart pub get`, then `dart run` with a path below:

- Start with [example/main.dart](example/main.dart); [example/demo.dart](example/demo.dart) cycles themes with Ctrl+T.
- Rich text: [Markdown](example/markdown.dart), [recorded copy/run actions](example/markdown_run_controls.dart), [code](example/code.dart), [diffs](example/diff.dart), [selected diff rows](example/diff_view.dart), [middle truncation](example/middle.dart) and [table/URL wrapping](example/markdown_wrap.dart).
- Editing: [text area](example/text_area.dart), [viewport and gutter](example/text_area_viewport.dart), [styled spans](example/text_area_spans.dart) and [key delegation](example/text_area_key_filter.dart).
- Keys, services and mouse: [key help](example/key_help.dart) (`--rebound`), [terminal services](example/terminal_services.dart) (`--scripted-editor`), [mouse](example/mouse.dart) and [selection](example/selection.dart).
- Layers and choices: [layers](example/layers.dart), [overlay visibility](example/overlay_visibility.dart) (`--passive`), [picker](example/picker.dart), [picker preview](example/picker_preview.dart), [fold and table](example/fold.dart), [dialog](example/dialog.dart) and [form](example/form.dart) (`--narrow --long-list`).
- Pages and controls: [scroll view](example/scroll_view.dart), [scrollbar](example/scrollbar.dart), [buttons](example/button.dart), [links](example/link.dart) and [display text](example/display_text.dart).
- Recorded terminals: [playback](example/playback.dart).
- Failure recovery: [error boundary](example/error_boundary.dart).

## Testing

Add `test` as a development dependency with `dart pub add --dev test`. Import `package:chord_tui/testing.dart` to render widgets, press keys and inspect their cells without opening a terminal:

```dart
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

void main() {
  testWidgets('Esc cancels a dialog', (tester) async {
    var canceled = false;
    await tester.pumpWidget(
      Dialog<void>(
        title: Text('Notice'),
        onCanceled: () => canceled = true,
        child: Text('Checks passed'),
      ),
      size: Size(80, 24),
    );
    expect(tester.screen, shows('Checks passed'));
    await tester.press('esc');
    expect(canceled, isTrue);
  });
}
```

Save the test under `test/` and run `dart test`. In the repository, this package's own tests also run with `dart test` from `packages/chord_tui/`.

## Repository and app

[Source, issues and contributing](https://github.com/IKatsuba/chord) live in the chord repository. The [chord app](https://github.com/IKatsuba/chord#readme), a terminal client for ACP coding agents, uses this framework and lives at the repository root.

## Credits

The fuzzy matcher is ported from [fzf-for-js](https://github.com/ajitid/fzf-for-js) by Ajit, under the BSD-3-Clause licence; its notice is retained in [fzf.dart](lib/src/text/fzf.dart).

`TextLayout.wrapAnsi` is ported from [wrap-ansi](https://github.com/chalk/wrap-ansi) 10.0.2 by Sindre Sorhus, under the MIT licence; its notice is retained in [wrap_ansi.dart](lib/src/text/wrap_ansi.dart).
