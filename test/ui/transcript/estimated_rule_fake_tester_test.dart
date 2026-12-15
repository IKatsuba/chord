@Tags(['fake_agent'])
library;

import 'package:chord/session/sessions.dart';
import 'package:chord/session/start_connection.dart';
import 'package:chord/ui/app/window.dart';
import 'package:chord/ui/start_state.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import '../../../benchmark/window_frames.dart' show writeRecord;
import '../../fixtures/runtimes.dart';
import '../app/selection_window_test.dart' show selectionLaunch;

String? _rule(WidgetTester t) {
  for (final line in t.screen.lines) {
    if (line.trimLeft().startsWith('── ↓')) return line;
  }
  return null;
}

void main() {
  group('tester CHD-666: estimated rule lifetime after fake resume', () {
    for (final size in [const Size(80, 24), const Size(120, 40)]) {
      testWidgets('idle, resize and paging keep the draft and clear the tilde '
          'only after visiting history $size', (t) async {
        final runtimes = TestRuntimes();
        final record = '${runtimes.home.path}/record.jsonl';
        writeRecord(record, 4, runtimes.home.path);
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
        await t.pumpWidget(
          TranscriptWindow(launch: selectionLaunch, connection: connection),
          size: size,
        );
        for (var i = 0; i < 1500; i++) {
          if (connection.app.value.start.phase == StartPhase.connected &&
              connection.app.value.transcript.entries.length > 20) {
            break;
          }
          await t.pump(const Duration(milliseconds: 20));
        }
        expect(connection.app.value.transcript.entries.length, greaterThan(20));
        await t.pump();
        await t.type('draft 界🙂é');
        final focus = t.focusManager.primaryFocus;
        await t.press('home');
        expect(_rule(t), contains('↓ ~'));
        final rule = _rule(t);
        await t.pump(const Duration(seconds: 10));
        expect(_rule(t), rule, reason: 'idle does not measure more history');
        await t.resize(
          size.width == 80 ? const Size(120, 40) : const Size(80, 24),
        );
        expect(_rule(t), contains('↓ ~'));
        var steps = 0;
        while (_rule(t)?.contains('~') ?? false) {
          expect(
            steps++,
            lessThan(500),
            reason: 'paging must reach measured tail',
          );
          await t.press('pagedown');
        }
        expect(steps, greaterThan(1));
        await t.press('end pageup');
        expect(_rule(t), isNotNull);
        expect(_rule(t), isNot(contains('~')));
        expect(connection.app.value.draft, 'draft 界🙂é');
        expect(t.focusManager.primaryFocus, same(focus));
        await t.press('end');
        expect(_rule(t), isNull);
      });
    }
  });
}
