import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

MouseEvent _pointer(MouseEventKind kind, int x, int y) =>
    MouseEvent(kind, position: Offset(x, y), button: MouseButton.primary);

void main() {
  group('tester CHD-666: logical copy across unknown heights', () {
    for (final size in [const Size(80, 24), const Size(120, 40)]) {
      testWidgets(
        'a drag copies unvisited items completely and in order $size',
        (t) async {
          final selection = SelectionController();
          final scroll = ScrollController();
          addTearDown(selection.dispose);
          addTearDown(scroll.dispose);
          final texts = [for (var i = 0; i < 2000; i++) 'record $i 界🙂é'];
          final sources = [
            for (var i = 0; i < texts.length; i++)
              SelectionSource.text(
                id: i,
                revision: 0,
                text: TextSpan(texts[i]),
              ),
          ];
          final builds = <int>[];
          await t.pumpWidget(
            SelectionArea(
              controller: selection,
              selectionStyle: Style.inverse,
              child: ListView.builder(
                controller: scroll,
                itemCount: sources.length,
                itemVersion: (_) => 0,
                selectionDelegate: SelectionChildDelegate(
                  itemCount: sources.length,
                  idAt: (i) => i,
                  indexOfId: (id) =>
                      id is int && id >= 0 && id < sources.length ? id : null,
                  sourceAt: (i) => sources[i],
                ),
                itemBuilder: (_, i) {
                  builds.add(i);
                  return Text.fromSelectionSource(sources[i]);
                },
              ),
            ),
            size: size,
          );
          await t.mouse(_pointer(MouseEventKind.press, 0, 0));
          await t.mouse(_pointer(MouseEventKind.move, 6, 0));
          scroll.jumpToAnchor(const ListAnchor(1800, 0));
          await t.pump();
          await t.mouse(_pointer(MouseEventKind.move, 30, 0));
          await t.mouse(_pointer(MouseEventKind.release, 30, 0));
          final builtBeforeCopy = builds.length;
          expect(selection.snapshot()!.text, texts.take(1801).join('\n'));
          expect(selection.snapshot()!.phase, SelectionPhase.finalized);
          expect(builds.length, builtBeforeCopy);
          expect(builds, isNot(contains(1000)));
          expect(scroll.isEstimated, isTrue);
          await t.resize(
            size.width == 80 ? const Size(120, 40) : const Size(80, 24),
          );
          expect(selection.snapshot()!.text, texts.take(1801).join('\n'));
          await t.pumpWidget(Text('removed'));
          await t.pump(const Duration(seconds: 3));
        },
      );
    }
  });
}
