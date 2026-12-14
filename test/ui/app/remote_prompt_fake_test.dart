// Prompts sent to a Claude session from elsewhere through Remote Control
// (CHD-663), in the window on the fake agent: drawn as typed prompts in
// order with the replies, the turn they start held as chord's own.
@Tags(['fake_agent'])
library;

import 'dart:io';

import 'package:chord/cli.dart';
import 'package:chord/session/leaving.dart';
import 'package:chord/session/start_connection.dart';
import 'package:chord/session/transcript/types.dart' as model;
import 'package:chord/ui/start.dart';
import 'package:chord/ui/start_state.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import '../../../tool/dev.dart' show shellWord;
import '../../fixtures/fake_harness.dart';

const _launch = Launch(
  name: 'fake',
  agent: null,
  agentCommand: 'fake',
  version: '0.0.1',
  directory: '/workspace/demo',
);

Future<void> _until(WidgetTester tester, bool Function() condition) async {
  final deadline = DateTime.now().add(const Duration(seconds: 15));
  while (!condition()) {
    if (DateTime.now().isAfter(deadline)) {
      fail('window state did not arrive before deadline');
    }
    await Future<void>.delayed(const Duration(milliseconds: 10));
  }
  await tester.pump();
}

/// A window on the fake named as Claude's adapter, connected.
Future<StartConnection> _connected(WidgetTester tester, Size size) async {
  final directory = Directory.systemTemp.createTempSync('chord-remote-');
  final pids = <int>[];
  final connection = StartConnection(
    command: fakeAgentCommand(null, [
      '--adapter',
      'claude',
    ]).map(shellWord).join(' '),
    cwd: directory.path,
    agent: 'fake',
    open: fakeSessionOpener(pids.add),
    owner: Owned(),
  )..start();
  addTearDown(() async {
    await connection.close();
    expect(
      pids.where(
        (pid) => Process.runSync('kill', ['-0', '$pid']).exitCode == 0,
      ),
      isEmpty,
      reason: 'the fake agent is still running',
    );
    directory.deleteSync(recursive: true);
  });
  await tester.pumpWidget(
    StartWindow(launch: _launch, connection: connection),
    size: size,
  );
  await _until(
    tester,
    () => connection.app.value.start.phase == StartPhase.connected,
  );
  return connection;
}

List<String> _prompts(StartConnection connection) => [
  for (final entry in connection.app.value.transcript.entries)
    if (entry is model.UserEntry) entry.text,
];

bool _working(StartConnection connection) =>
    connection.app.value.transcript.turn is model.Working;

void main() {
  group('remote prompts in the window', skip: fakeAgentSkip, () {
    for (final size in [const Size(120, 40), const Size(80, 24)]) {
      testWidgets('two prompts from the phone draw as typed ones, each a '
          'turn that holds a typed prompt until it ends, at $size', (t) async {
        final connection = await _connected(t, size);
        await t.type('remoteprompt');
        await t.press('enter');
        await _until(
          t,
          () => _prompts(connection).contains('Hello from the phone'),
        );
        expect(_working(connection), isTrue);

        // Typed while the remote turn runs: queued, not sent.
        await t.type('text');
        await t.press('enter');
        await t.pump();
        expect(connection.app.value.queue.map((q) => q.text), ['text']);

        // Once its reply and usage come, the typed prompt goes.
        await _until(
          t,
          () => connection.app.value.transcript.entries
              .whereType<model.AssistantEntry>()
              .any((e) => e.text.text.contains('came in chunks.')),
        );
        expect(_prompts(connection), [
          'remoteprompt',
          'Hello from the phone',
          'text',
        ]);
        final replies = [
          for (final entry in connection.app.value.transcript.entries)
            if (entry is model.AssistantEntry) entry.text.text,
        ];
        expect(replies.take(2), [
          'Remote Control is connected.',
          'Hello! I am here.',
        ]);

        // The second prompt from the phone, later, in order.
        await _until(
          t,
          () =>
              _prompts(connection).contains('How are you?') &&
              connection.app.value.transcript.turn is model.Idle,
        );
        expect(_prompts(connection).last, 'How are you?');
        expect(t.screen, shows('How are you?'));
        expect(t.screen, shows('Doing well; the build is green.'));
      });

      testWidgets('Esc stops a remote turn and gives the queue back, at '
          '$size', (t) async {
        final connection = await _connected(t, size);
        await t.type('remoteprompt');
        await t.press('enter');
        await _until(
          t,
          () => _prompts(connection).contains('Hello from the phone'),
        );
        await t.type('later');
        await t.press('enter');
        await t.pump();
        await t.press('escape');
        await _until(
          t,
          () => connection.app.value.transcript.turn is model.Idle,
        );
        expect(connection.app.value.queue, isEmpty);
        expect(_prompts(connection), ['remoteprompt', 'Hello from the phone']);
        expect(t.screen, shows('Hello from the phone'));
        expect(t.screen, isNot(shows('I am here.')));
        // The prompt typed meanwhile is back in the box, as after any Esc.
        expect(t.screen, shows('› later'));
      });
    }
  });
}
