import 'package:chord/session/transcript/types.dart' as model;
import 'package:chord/ui/app/keys.dart';
import 'package:chord/ui/app/state.dart';
import 'package:chord/ui/prompt/history.dart' as history;
import 'package:chord/ui/prompt/search.dart' as search;
import 'package:chord/ui/shortcuts/bindings.dart' as bindings;
import 'package:chord/ui/shortcuts/state.dart';
import 'package:chord_tui/chord_tui.dart' show Chord;
import 'package:test/test.dart';

import '../../../tool/permission.dart';

List<Step> press(
  String key, {
  AppState state = const AppState(),
  bool canEdit = true,
  bool picking = false,
  bool viewKeys = false,
  bool splash = false,
  bool palette = false,
}) => keySteps(
  Chord.parse(key),
  KeyContext(
    state: state,
    history: const history.History(),
    rows: 24,
    canEdit: canEdit,
    picking: picking,
    viewKeys: viewKeys,
    splash: splash,
    palette: palette,
  ),
);

void main() {
  test('app:commandPalette is a Global action on ctrl+p, described', () {
    expect(
      bindings.actions['app:commandPalette']!.context,
      bindings.KeyContext.global,
    );
    expect(bindings.actions['app:commandPalette']!.keys, ['ctrl+p']);
    expect(windowKeyDescriptions['ctrl+p'], 'Open the command palette');
  });

  test('from the prompt it opens, after the completion closes', () {
    final steps = press('ctrl+p');
    expect(steps.whereType<OpenPalette>(), hasLength(1));
    expect(steps.whereType<CloseCompletions>(), hasLength(1));
    expect(steps.last, isA<OpenPalette>());
  });

  test('over the ? panel it closes the panel first', () {
    final steps = press(
      'ctrl+p',
      state: const AppState(shortcuts: ShortcutsState(help: true)),
    );
    expect((steps.first as Dispatch).action, isA<ShortcutsChangedAction>());
    expect(steps.last, isA<OpenPalette>());
  });

  test('nothing while a picker, list, request, search or code pick has the '
      'keys, or the palette is open', () {
    expect(press('ctrl+p', canEdit: false), isEmpty);
    expect(press('ctrl+p', picking: true), isEmpty);
    expect(press('ctrl+p', viewKeys: true), isEmpty);
    expect(press('ctrl+p', splash: true), isEmpty);
    expect(
      press('ctrl+p', state: AppState(search: search.emptySearch)),
      isEmpty,
    );
    expect(
      press(
        'ctrl+p',
        state: AppState(
          transcript: model.Transcript(
            turn: model.AwaitingPermission('turn', 0, [permissionFixture()]),
          ),
        ),
        canEdit: false,
      ),
      isEmpty,
    );
    expect(press('ctrl+p', palette: true), isEmpty);
    // Under the palette, the window's other keys do nothing either.
    expect(press('ctrl+o', palette: true), isEmpty);
    expect(press('shift+tab', palette: true), isEmpty);
  });
}
