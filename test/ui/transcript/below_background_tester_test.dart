import 'package:chord/ui/transcript/transcript.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

void main() {
  group('tester CHD-666: rule coverage and empty transparency', () {
    for (final size in [const Size(80, 24), const Size(120, 40)]) {
      for (final light in [false, true]) {
        testWidgets('a rule clears only its row and disappears without a cover '
            '$size light=$light', (t) async {
          Widget view(ScrollState state) => Theme(
            data: light ? ThemeData.light() : ThemeData.dark(),
            child: Stack(
              children: [
                const Positioned(
                  left: 0,
                  right: 0,
                  top: 0,
                  bottom: 0,
                  child: DecoratedBox(background: Style(bg: Colors.blue)),
                ),
                Positioned(
                  left: 0,
                  right: 0,
                  bottom: 0,
                  child: Below(state, estimated: true),
                ),
              ],
            ),
          );
          final row = size.height - 1;
          await t.pumpWidget(
            view(
              const ScrollState(content: 100, view: 20, top: 10, news: true),
            ),
            size: size,
          );
          expect(t.screen.lines.last, contains('new output · ~71 lines below'));
          for (var x = 0; x < size.width; x++) {
            expect(t.screen.styleAt(x, row).bg, isNull);
            expect(t.screen.styleAt(x, row - 1).bg, Colors.blue);
          }
          for (final empty in [
            const ScrollState(content: 100, view: 20, following: true),
            const ScrollState(content: 100, view: 20, top: 80, held: true),
          ]) {
            await t.pumpWidget(view(empty), size: size);
            expect(t.screen.text, isEmpty);
            for (var x = 0; x < size.width; x++) {
              expect(t.screen.styleAt(x, row).bg, Colors.blue);
            }
          }
        });
      }
    }
  });
}
