import 'package:chord/acp/schema.dart' as acp;
import 'package:chord/session/transcript/types.dart' as model;
import 'package:chord/ui/transcript/transcript.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

void main() {
  for (final size in [const Size(120, 40), const Size(80, 24)]) {
    testWidgets('the lines-below rule paints its own background over a '
        'removed diff row at $size', (t) async {
      final scroll = ScrollController(follow: Follow.bottom);
      addTearDown(scroll.dispose);
      final old = [for (var i = 0; i < 200; i++) 'old line $i'].join('\n');
      final transcript = model.Transcript(
        entries: [
          model.ToolEntry(
            't',
            model.ToolCall(
              'a',
              title: 'Edit',
              status: 'completed',
              content: [
                acp.ToolCallContent.fromJson({
                  'type': 'diff',
                  'path': '/fixture/a.ts',
                  'oldText': old,
                  'newText': 'new',
                }),
              ],
            ),
          ),
        ],
      );
      await t.pumpWidget(
        Transcript(transcript: transcript, controller: scroll),
        size: size,
      );
      scroll.pageUp();
      await t.pump();
      final lines = t.screen.lines;
      final row = lines.indexWhere((l) => l.trimLeft().startsWith('── ↓'));
      expect(row, greaterThan(0), reason: t.screen.text);
      // The rule covers a removed row: its background is drawn under the
      // rows around it, never under the rule.
      expect(t.screen.styleAt(10, row - 1).bg, isNotNull);
      for (var x = 0; x < size.width; x++) {
        expect(t.screen.styleAt(x, row).bg, isNull, reason: 'column $x');
      }
    });
  }
}
