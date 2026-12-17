@Tags(['fake_agent'])
library;

import 'dart:io';

import 'package:chord/cli.dart';
import 'package:chord/session/leaving.dart';
import 'package:chord/ui/start.dart';
import 'package:chord/session/config.dart';
import 'package:chord/session/start_connection.dart';
import 'package:chord/session/transcript/types.dart' as model;
import 'package:chord/ui/start_state.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import '../../../tool/dev.dart' show shellWord;
import '../../fixtures/fake_harness.dart';
import 'window_fake_test.dart' as fixture;

Future<StartConnection> _connected(
  WidgetTester tester,
  Size size, {
  List<String> flags = const [],
}) async {
  final directory = Directory.systemTemp.createTempSync('chord-speed-window-');
  final pids = <int>[];
  final connection = StartConnection(
    command: fakeAgentCommand(null, flags).map(shellWord).join(' '),
    cwd: directory.path,
    agent: 'codex',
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
    );
    directory.deleteSync(recursive: true);
  });
  await tester.pumpWidget(
    StartWindow(
      launch: const Launch(
        name: 'codex',
        agent: null,
        agentCommand: 'fake',
        version: '0.0.1',
        directory: '.',
      ),
      connection: connection,
    ),
    size: size,
  );
  await fixture.until(
    () => connection.app.value.start.phase == StartPhase.connected,
  );
  await tester.pump();
  return connection;
}

String _speed(StartConnection connection) => optionsFromConfigOptions(
  connection.app.value.agent.configOptions,
).singleWhere((option) => option.id == 'fast-mode').current;

List<model.NotedEntry> _notes(StartConnection connection) => connection
    .app
    .value
    .transcript
    .entries
    .whereType<model.NotedEntry>()
    .where((entry) => entry.command == 'fast')
    .toList();

Future<void> _fast(WidgetTester t, StartConnection connection) async {
  final before = _notes(connection).length;
  await t.type('/fast');
  await t.press('enter');
  await fixture.until(() {
    final notes = _notes(connection);
    return notes.length > before && !notes.last.text.startsWith('Setting ');
  });
  await t.pump();
}

void main() {
  group('tester CHD-669: Speed command in fake windows', skip: fakeAgentSkip, () {
    for (final size in const [Size(120, 40), Size(80, 24)]) {
      testWidgets(
        'keys preserve focus through Ultrafast, refusal and narrow resize at $size',
        (t) async {
          final connection = await _connected(
            t,
            size,
            flags: ['--codex-speed'],
          );
          final focus = t.focusManager.primaryFocus;
          await connection.conversation.setOption('fast-mode', 'ultrafast');
          await _fast(t, connection);
          expect(_speed(connection), 'off');
          expect(
            _notes(connection).last.text,
            startsWith('Fast mode off for '),
          );
          await _fast(t, connection);
          expect(_speed(connection), 'fast');
          expect(_notes(connection).last.text, startsWith('Fast mode on for '));
          expect(t.screen, shows('Fast mode on'));
          await t.resize(const Size(26, 12));
          await _fast(t, connection);
          expect(_speed(connection), 'off');
          expect(
            _notes(connection).last.text,
            startsWith('Fast mode off for '),
          );
          await t.resize(size);
          await connection.conversation.setModel('fake-standard');
          await _fast(t, connection);
          expect(_speed(connection), 'off');
          expect(
            _notes(connection).last.text,
            'codex offers no fast mode for Fake Standard.',
          );
          expect(_notes(connection).last.failed, isFalse);
          expect(
            connection.app.value.transcript.entries
                .whereType<model.UserEntry>(),
            isEmpty,
          );
          expect(connection.app.value.draft, isEmpty);
          expect(t.focusManager.primaryFocus, same(focus));
          expect(t.exitRequested, isFalse);
        },
      );

      for (final scenario in ['cancelled', 'late', 'exited']) {
        testWidgets('/fast after a $scenario turn at $size', (t) async {
          final connection = await _connected(
            t,
            size,
            flags: ['--codex-speed'],
          );
          connection.conversation.send(
            scenario == 'cancelled'
                ? 'slow'
                : scenario == 'exited'
                ? 'crash'
                : 'late',
          );
          if (scenario == 'exited') {
            await fixture.until(
              () => connection.app.value.start.phase == StartPhase.gone,
            );
          } else {
            await fixture.until(
              () => connection.app.value.transcript.entries
                  .whereType<model.AssistantEntry>()
                  .isNotEmpty,
            );
            if (scenario == 'cancelled') {
              await t.press('esc');
            }
            await fixture.until(
              () => connection.app.value.transcript.turn is model.Idle,
            );
          }
          await t.pump();
          await _fast(t, connection);
          if (scenario == 'exited') {
            expect(_speed(connection), 'off');
            expect(_notes(connection).last.failed, isTrue);
            expect(
              _notes(connection).last.text,
              startsWith('Could not set Speed to Fast:'),
            );
          } else {
            expect(_speed(connection), 'fast');
            expect(_notes(connection).last.failed, isFalse);
            expect(
              _notes(connection).last.text,
              startsWith('Fast mode on for '),
            );
          }
          expect(connection.app.value.draft, isEmpty);
          expect(t.exitRequested, isFalse);
        });
      }
    }

    testWidgets(
      'two delayed toggles choose against each completed Speed response',
      (t) async {
        final connection = await _connected(
          t,
          const Size(80, 24),
          flags: ['--codex-speed', '--config-delay', '80'],
        );
        await Future.wait([
          connection.conversation.toggleFast('codex', 'fast-mode'),
          connection.conversation.toggleFast('codex', 'fast-mode'),
        ]);
        expect(_speed(connection), 'off');
        expect(_notes(connection).map((entry) => entry.text), [
          'Fast mode on for Fake Large with a 1M context window',
          'Fast mode off for Fake Large with a 1M context window',
        ]);
        expect(_notes(connection).every((entry) => !entry.failed), isTrue);
      },
    );

    testWidgets(
      'a hanging Speed request closes without changing another session',
      (t) async {
        final first = await _connected(
          t,
          const Size(120, 40),
          flags: ['--codex-speed', '--hang', 'config'],
        );
        final other = WidgetTester();
        addTearDown(other.dispose);
        final second = await _connected(
          other,
          const Size(80, 24),
          flags: ['--codex-speed'],
        );
        await t.type('/fast');
        await t.press('enter');
        await fixture.until(() => _notes(first).isNotEmpty);
        expect(_notes(first).last.text, 'Setting Speed to Fast…');
        await _fast(other, second);
        expect(_speed(second), 'fast');
        expect(_speed(first), 'off');
        await first.close();
        final notesAfterClose = _notes(
          first,
        ).map((entry) => entry.text).toList();
        await other.type('界👩‍💻e\u0301 draft');
        expect(second.app.value.draft, '界👩‍💻e\u0301 draft');
        expect(_notes(first).map((entry) => entry.text), notesAfterClose);
        expect(
          notesAfterClose.any((text) => text.startsWith('Fast mode on')),
          isFalse,
        );
      },
    );
  });
}
