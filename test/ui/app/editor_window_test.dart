// ctrl+g in the window, from the original's guide ("ctrl+g opens the prompt
// in your editor"): what the editor saves comes back with the cursor at its
// end; one that fails leaves the prompt and says so in the status line.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import '../../fixtures/async_completion.dart';

import 'package:chord/acp/connection.dart';
import 'package:chord/cli.dart';
import 'package:chord/session/leaving.dart';
import 'package:chord/session/start_connection.dart';
import 'package:chord/ui/app/window.dart';
import 'package:chord/ui/shortcuts/bindings.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

/// A terminal whose editor writes [saved] into the file and exits [code],
/// once [release] completes when one is given.
class EditorTerminal extends Terminal {
  EditorTerminal({this.saved, this.code = 0, this.release});
  final String? saved;
  final int code;
  final Future<void>? release;
  final drafts = <String>[];
  final paths = <String>[];

  @override
  Size get size => const Size(120, 40);
  @override
  Stream<String> get input => const Stream.empty();
  @override
  Stream<Size> get resizes => const Stream.empty();
  @override
  void write(String data) {}
  @override
  void enter() {}
  @override
  Future<void> leave() async {}

  @override
  Future<int> runEditor(
    String path, {
    String? command,
    String? workingDirectory,
  }) async {
    paths.add(path);
    drafts.add(await File(path).readAsString());
    if (saved case final text?) await File(path).writeAsString(text);
    await release;
    return code;
  }
}

/// A connection whose agent never starts, closed with the test.
StartConnection connection() {
  final hanging = Completer<Agent>();
  final c = StartConnection(
    command: 'fake',
    cwd: '.',
    agent: 'fake',
    owner: Owned(),
    open:
        ({
          required command,
          env,
          required cwd,
          required onTraffic,
          required onPermission,
          relay,
          cancellationToken,
        }) => hanging.future,
  )..start();
  addTearDown(c.close);
  addTearDown(() {
    hanging.future.ignore();
    hanging.completeError(StateError('over'));
  });
  return c;
}

const plainLaunch = Launch(
  name: 'fake',
  agent: null,
  agentCommand: 'fake',
  version: '0.0.1',
  directory: '.',
);

Future<StartConnection> window(
  WidgetTester t,
  Size size,
  Terminal terminal, {
  List<Object?> blocks = const [],
}) async {
  final hanging = Completer<Agent>();
  final c = StartConnection(
    command: 'fake',
    cwd: '.',
    agent: 'fake',
    owner: Owned(),
    open:
        ({
          required command,
          env,
          required cwd,
          required onTraffic,
          required onPermission,
          relay,
          cancellationToken,
        }) => hanging.future,
  )..start();
  addTearDown(c.close);
  addTearDown(() {
    hanging.future.ignore();
    hanging.completeError(StateError('over'));
  });
  await t.pumpWidget(
    TranscriptWindow(
      launch: Launch(
        name: 'fake',
        agent: null,
        agentCommand: 'fake',
        version: '0.0.1',
        directory: '.',
        keymap: readKeybindings(jsonEncode({'bindings': blocks})).keymap,
      ),
      connection: c,
      terminal: terminal,
    ),
    size: size,
  );
  return c;
}

/// Legacy frame drain for the unchanged controlled callers. IO completion
/// tests below wait for their own result through [pumpUntil].
Future<void> settle(WidgetTester t) async {
  for (var i = 0; i < 10; i++) {
    await t.pump(const Duration(milliseconds: 10));
  }
}

void main() {
  for (final size in const [Size(120, 40), Size(80, 24)]) {
    delayedIoWidgets('ctrl+g opens the draft and what the editor saves comes '
        'back with the cursor at its end, at $size', (t, io) async {
      final terminal = EditorTerminal(saved: 'edited\nsecond line\n');
      final c = await window(t, size, terminal);
      await t.type('draft');
      await t.press('ctrl+g');
      await pumpUntil(
        () => c.app.value.draft == 'edited\nsecond line',
        tester: t,
        description: 'the editor text to return to the draft',
      );
      expect(terminal.drafts, ['draft\n']);
      expect(c.app.value.draft, 'edited\nsecond line');
      expect(c.app.value.cursor, 'edited\nsecond line'.length);
    });

    delayedIoWidgets('an editor that fails leaves the draft and says so until '
        'the draft is touched, at $size', (t, io) async {
      final c = await window(t, size, EditorTerminal(saved: 'lost', code: 3));
      await t.type('kept');
      await t.press('ctrl+g');
      await pumpUntil(
        () => c.app.value.editorFailed != null,
        tester: t,
        description: 'the failed editor status to reach the window',
      );
      expect(c.app.value.draft, 'kept');
      String status() => t.screen.lines.lastWhere((l) => l.trim().isNotEmpty);
      expect(status(), contains('exited with code 3; the draft is unchanged'));
      await t.type('!');
      expect(status(), isNot(contains('the draft is unchanged')));
    });

    delayedIoWidgets('the editor follows the file, and a list open keeps the '
        'key it binds, at $size', (t, io) async {
      final terminal = EditorTerminal(saved: 'edited');
      final c = await window(
        t,
        size,
        terminal,
        blocks: [
          {
            'context': 'Chat',
            'bindings': {'ctrl+g': null, 'ctrl+e': 'chat:externalEditor'},
          },
          {
            'context': 'Autocomplete',
            'bindings': {'ctrl+e': 'autocomplete:dismiss'},
          },
        ],
      );
      // These key dispatches launch no IO; press already pumps their UI change.
      await t.press('ctrl+g');
      expect(
        io.editorStarts,
        0,
        reason: 'Unbound Ctrl+G must not launch an editor',
      );
      expect(terminal.drafts, isEmpty);
      // The command list open: its dismiss takes ctrl+e, not the editor.
      await t.type('/');
      expect(t.screen.text, contains('/config'));
      await t.press('ctrl+e');
      expect(
        io.editorStarts,
        0,
        reason: 'Autocomplete dismissal must not also launch an editor',
      );
      expect(terminal.drafts, isEmpty);
      expect(t.screen.text, isNot(contains('/config')));
      // Closed, ctrl+e is the editor's.
      await t.press('ctrl+e');
      expect(
        io.editorStarts,
        1,
        reason: 'The rebound editor key must launch exactly one editor',
      );
      await pumpUntil(
        () => c.app.value.draft == 'edited',
        tester: t,
        description: 'the rebound editor to return its text',
      );
      expect(terminal.drafts, ['/\n']);
      expect(c.app.value.draft, 'edited');
    });

    for (final code in [0, 3]) {
      delayedIoWidgets('an editor that ends after the window took another '
          'session gives it nothing, exit $code, at $size', (t, io) async {
        final release = releaseOnTearDown();
        final terminal = EditorTerminal(
          saved: 'late',
          code: code,
          release: release.future,
        );
        final first = connection(), second = connection();
        final current = ValueNotifier(first);
        addTearDown(current.dispose);
        await t.pumpWidget(
          ListenableBuilder(
            listenable: current,
            builder: (_) => TranscriptWindow(
              launch: plainLaunch,
              connection: current.value,
              terminal: terminal,
            ),
          ),
          size: size,
        );
        await t.type('mine');
        await t.press('ctrl+g');
        await pumpUntil(
          () => terminal.drafts.length == 1,
          tester: t,
          description: 'the editor to read the original session draft',
        );
        expect(terminal.drafts, ['mine\n']);
        // The same window, given another session while the editor runs.
        current.value = second;
        await t.pump();
        release.complete();
        await editorFinished(t, io);
        expect(second.app.value.draft, isNot('late'));
        expect(second.app.value.editorFailed, isNull);
        expect(t.screen.text, isNot(contains('the draft is unchanged')));
      });
    }

    delayedIoWidgets('an editor that ends after the window went publishes '
        'nothing, at $size', (t, io) async {
      final release = releaseOnTearDown();
      final terminal = EditorTerminal(saved: 'late', release: release.future);
      final c = connection();
      await t.pumpWidget(
        TranscriptWindow(
          launch: plainLaunch,
          connection: c,
          terminal: terminal,
        ),
        size: size,
      );
      await t.press('ctrl+g');
      await pumpUntil(
        () => terminal.paths.length == 1,
        tester: t,
        description: 'the editor to open its scratch file',
      );
      await t.pumpWidget(const SizedBox(), size: size);
      release.complete();
      await editorFinished(t, io);
      expect(c.app.value.draft, isNot('late'));
    });
  }
}
