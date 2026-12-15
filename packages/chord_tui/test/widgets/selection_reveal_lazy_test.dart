import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

const count = 2000;
const target = 1000;

void main() {
  for (final size in [const Size(120, 40), const Size(80, 24)]) {
    testWidgets('a code block deep in an unmeasured item is revealed with its '
        'first row on top at ${size.width}x${size.height}', (t) async {
      final c = SelectionController();
      final scroll = ScrollController(follow: Follow.bottom);
      addTearDown(c.dispose);
      addTearDown(scroll.dispose);
      // Early items are three rows and the tail one, so the estimate the
      // tail gives is far from the rows above; the target's block starts
      // some eighty rows into it.
      final sources = [
        for (var i = 0; i < count; i++)
          SelectionSource.markdown(
            id: i,
            revision: 0,
            text: i == target
                ? '${[for (var k = 0; k < 40; k++) 'para $k'].join('\n\n')}'
                      '\n\n```\nneedle\n```'
                : i < count - 500
                ? 'item $i\n\nmore\n\nend'
                : 'item $i',
          ),
      ];
      final delegate = SelectionChildDelegate(
        itemCount: count,
        idAt: (i) => i,
        indexOfId: (id) => id is int && id >= 0 && id < count ? id : null,
        sourceAt: (i) => sources[i],
      );
      await t.pumpWidget(
        SelectionArea(
          controller: c,
          selectionStyle: const Style(inverse: true),
          child: ListView.builder(
            controller: scroll,
            itemCount: count,
            selectionDelegate: delegate,
            itemVersion: (i) => sources[i].revision,
            itemBuilder: (_, i) => Markdown.fromSelectionSource(sources[i]),
          ),
        ),
        size: size,
      );
      expect(scroll.isEstimated, isTrue);
      final id = sources[target].codeBlocks.single.id;
      expect(c.revealCodeBlock(id), isTrue);
      await t.pump();
      final geometry = c.codeBlockGeometry(id)!;
      expect(geometry.bounds.top, 0);
      expect(geometry.visibleRects, isNotEmpty);
      expect(t.screen.text, contains('needle'));
      expect(t.screen.text, isNot(contains('para 39')));
    });
  }
}
