// The status line's hints beside a wait: the line stands as it did before
// the command palette, its hint only on the plain line (Q446).
import 'package:chord/session/start_connection.dart';
import 'package:chord/session/transcript/types.dart' as model;
import 'package:chord/ui/app/state.dart';
import 'package:chord/ui/app/window.dart';
import 'package:chord/ui/start_state.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import 'permission_window_test.dart' show launch;

AppState waiting() => AppState(
  start: const StartState(phase: StartPhase.connected),
  transcript: model.Transcript(
    entries: const [model.UserEntry('turn', 'hello')],
    turn: model.AwaitingPermission('turn', 0, const [
      model.PermissionWait('held', title: 'Held request'),
    ], between: true),
  ),
);

void main() {
  for (final size in const [Size(80, 24), Size(120, 40)]) {
    testWidgets('a wait line has no palette hint and keeps ? for shortcuts, '
        'at $size', (t) async {
      final connection = StartConnection(command: 'unused', cwd: '.');
      addTearDown(connection.close);
      connection.app.value = waiting();
      await t.pumpWidget(
        TranscriptWindow(
          launch: launch,
          connection: connection,
          copyOnSelect: false,
        ),
        size: size,
      );
      final line = t.screen.lines.last;
      expect(
        line,
        contains(
          '● permission asked between turns · ctrl+x a to answer · '
          '? for shortcuts',
        ),
      );
      expect(line, isNot(contains('ctrl+p')));
      // The palette still opens from the prompt; the line stays as it was.
      await t.press('ctrl+p');
      expect(t.screen.text, contains('Search commands'));
      expect(t.screen.lines.last, line);
      await t.press('esc');
      expect(t.screen.lines.last, line);
    });
  }
}
