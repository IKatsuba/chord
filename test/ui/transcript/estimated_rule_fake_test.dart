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
import '../../fixtures/fake_harness.dart';
import '../../fixtures/runtimes.dart';
import '../app/selection_window_test.dart' show selectionLaunch;

Future<void> _until(WidgetTester t, bool Function() done) async {
  for (var i = 0; i < 1500 && !done(); i++) {
    await t.pump(const Duration(milliseconds: 20));
  }
  expect(done(), isTrue, reason: t.screen.text);
}

/// The transcript's rule, if one is drawn.
String? _rule(WidgetTester t) {
  for (final line in t.screen.lines) {
    if (line.trimLeft().startsWith('── ↓')) return line;
  }
  return null;
}

void main() {
  for (final size in [const Size(120, 40), const Size(80, 24)]) {
    testWidgets('a long resume: Home marks the count estimated, End clears '
        'it, page up from the tail never shows it, at $size', (t) async {
      final runtimes = TestRuntimes();
      final record = '${runtimes.home.path}/record.jsonl';
      writeRecord(record, 12, runtimes.home.path);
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
      await _until(
        t,
        () =>
            connection.app.value.start.phase == StartPhase.connected &&
            connection.app.value.transcript.entries.length > 100,
      );
      await t.pump();
      expect(_rule(t), isNull, reason: 'following the tail');

      // Up from the tail by pages: every row below is measured.
      for (var i = 0; i < 6; i++) {
        await t.press('pageup');
        final rule = _rule(t);
        expect(rule, isNotNull, reason: 'page $i');
        expect(rule, isNot(contains('~')), reason: 'page $i');
      }

      await t.press('home');
      expect(t.screen.lines.first, contains('chord v'));
      expect(_rule(t), contains('↓ ~'));

      await t.press('end');
      expect(_rule(t), isNull);
      await t.press('pageup');
      expect(_rule(t), isNot(contains('~')));
    });
  }
}
