// A request that takes the keys while the command palette is open closes
// the palette first, as Esc would: the draft stays, the request has the
// keys, and the palette does not come back once it is answered.
import 'package:chord/session/start_connection.dart';
import 'package:chord/session/transcript/types.dart' as model;
import 'package:chord/ui/app/state.dart';
import 'package:chord/ui/app/window.dart';
import 'package:chord/ui/start_state.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import '../../../tool/permission.dart';
import 'permission_window_test.dart' show launch;

bool open(WidgetTester t) => t.screen.lines.any((l) => l.contains(' esc │'));

const plan = model.PlanWait('p', model.PlanAgent.cursor, toolCallId: 'call');

final requests = <String, model.Transcript>{
  'permission': model.Transcript(
    entries: const [model.UserEntry('turn', 'go')],
    turn: model.AwaitingPermission('turn', 0, [permissionFixture()]),
  ),
  'plan': const model.Transcript(
    entries: [model.UserEntry('turn', 'go')],
    turn: model.Working('turn', 0),
    planAsks: [model.PlanAsk('turn', plan)],
  ),
  'form': const model.Transcript(
    entries: [model.UserEntry('turn', 'go')],
    turn: model.Working('turn', 0),
    asking: [model.FormWait('f', 'Set up the project')],
  ),
};

void main() {
  for (final size in const [Size(120, 40), Size(80, 24)]) {
    for (final MapEntry(key: kind, value: transcript) in requests.entries) {
      testWidgets('a $kind arriving closes the palette; the draft stays and '
          'the $kind has the keys, at $size', (t) async {
        final connection = StartConnection(command: 'unused', cwd: '.');
        addTearDown(connection.close);
        connection.app.value = const AppState(
          start: StartState(phase: StartPhase.connected),
          transcript: model.Transcript(
            entries: [model.UserEntry('turn', 'go')],
            turn: model.Working('turn', 0),
          ),
        );
        await t.pumpWidget(
          TranscriptWindow(
            launch: launch,
            connection: connection,
            copyOnSelect: false,
          ),
          size: size,
        );
        await t.type('my draft');
        await t.press('ctrl+p');
        await t.type('zz');
        expect(open(t), isTrue);
        connection.app.value = AppState(
          start: const StartState(phase: StartPhase.connected),
          transcript: transcript,
          draft: connection.app.value.draft,
          cursor: connection.app.value.cursor,
        );
        await t.pump();
        await t.pump();
        expect(open(t), isFalse);
        expect(t.screen.text, isNot(contains('zz')));
        expect(connection.app.value.draft, 'my draft');
        final app = connection.app.value;
        expect(requestHasKeys(app) || inputHasKeys(app), isTrue);
        // Keys typed now are not the palette's and not the prompt's.
        await t.type('q');
        expect(connection.app.value.draft, 'my draft');
        expect(open(t), isFalse);
        await t.press('ctrl+p');
        expect(open(t), isFalse);
        // Answered: the palette does not come back.
        connection.app.value = AppState(
          start: const StartState(phase: StartPhase.connected),
          transcript: const model.Transcript(
            entries: [model.UserEntry('turn', 'go')],
            turn: model.Idle(),
          ),
          draft: connection.app.value.draft,
          cursor: connection.app.value.cursor,
        );
        await t.pump();
        expect(open(t), isFalse);
        expect(t.screen.text, contains('my draft'));
      });
    }
  }
}
