@Tags(['fake_agent'])
library;

import 'dart:io';

import 'package:chord/session/sessions.dart';
import 'package:chord/session/start_connection.dart';
import 'package:chord/session/transcript/types.dart' as model;
import 'package:chord/ui/app/selection.dart' as copy;
import 'package:chord/ui/app/window.dart';
import 'package:chord/ui/start_state.dart';
import 'package:chord/ui/transcript/selection.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import '../../../benchmark/window_frames.dart' show writeRecord;
import '../../fixtures/fake_harness.dart';
import '../../fixtures/runtimes.dart';
import '../app/selection_window_test.dart' show selectionLaunch;

Future<void> _until(WidgetTester t, bool Function() done) async {
  for (var i = 0; i < 1500 && !done(); i++) {
    await t.pump(const Duration(milliseconds: 20));
  }
  expect(done(), isTrue, reason: t.screen.text);
}

void main() {
  group('tester CHD-665 B2: live fake turns after a cold resume', () {
    for (final size in [const Size(120, 40), const Size(80, 24)]) {
      testWidgets(
        'stream, cancel, late answer and exit retain old code $size',
        (t) async {
          final runtimes = TestRuntimes();
          final record = '${runtimes.home.path}/record.jsonl';
          writeRecord(record, 3, runtimes.home.path);
          final connection = StartConnection(
            command: runtimes.commandOf('fake'),
            env: runtimes.env,
            cwd: runtimes.home.path,
            agent: 'fake',
            open: runtimes.opener,
            resume: Resume(
              sessionId: '6640a000-0000-4000-8000-000000000664',
              cwd: runtimes.home.path,
              record: record,
            ),
          )..start();
          addTearDown(() async {
            await connection.close();
            runtimes.dispose();
          });
          final writes = <String>[];
          await t.pumpWidget(
            TranscriptWindow(
              launch: selectionLaunch,
              connection: connection,
              copy: (text, _) {
                writes.add(text);
                return const copy.CopyResult.sent();
              },
            ),
            size: size,
          );
          await _until(
            t,
            () =>
                connection.app.value.start.phase == StartPhase.connected &&
                connection.app.value.transcript.entries.isNotEmpty,
          );
          final entries = connection.app.value.transcript.entries;
          expect(entries.length, greaterThan(20));
          final source = TranscriptSources(Object()).source(
            entries.whereType<model.AssistantEntry>().last,
            width: size.width,
          );
          final expected = source.codeBlocks.last.text;

          Future<void> oldCodeCopies() async {
            await t.press('ctrl+x b c');
            expect(writes.last, expected);
          }

          await oldCodeCopies();
          await t.type('text');
          await t.press('enter');
          await _until(t, () => t.screen.text.contains('came in chunks.'));
          await _until(
            t,
            () => connection.app.value.transcript.turn is model.Idle,
          );
          await oldCodeCopies();

          await t.press('end');
          await t.type('costwait');
          await t.press('enter');
          await _until(
            t,
            () => t.screen.text.contains('Working until stopped.'),
          );
          await t.press('esc');
          await _until(
            t,
            () => connection.app.value.transcript.turn is model.Idle,
          );
          await oldCodeCopies();

          await t.press('end');
          await t.type('late');
          await t.press('enter');
          await _until(
            t,
            () => t.screen.text.contains('Late, after the answer.'),
          );
          await oldCodeCopies();

          await t.press('end');
          await t.type('crash');
          await t.press('enter');
          await _until(
            t,
            () => connection.app.value.start.phase == StartPhase.gone,
          );
          await oldCodeCopies();
          expect(File(record).existsSync(), isTrue);
        },
        skip: fakeAgentSkip,
      );
    }
  });
}
