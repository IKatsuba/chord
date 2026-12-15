import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/src/rendering/selection_content.dart';
import 'package:chord_tui/src/text/selection_layout.dart';
import 'package:test/test.dart';

Object _rows(SelectionLayout layout) => [
  layout.width,
  for (final row in layout.rows)
    [
      row.start,
      row.end,
      row.hardBreak,
      row.softBreak,
      row.background,
      for (final glyph in row.glyphs)
        [glyph.x, glyph.glyph.text, glyph.glyph.width, glyph.glyph.style],
    ],
  layout.hitRects,
  layout.codeBounds,
  layout.codeButtons,
  layout.codeRunButtons,
];

void main() {
  group('tester CHD-665 B1b: the same render object measures then draws', () {
    setUp(() {
      debugResetShapes();
      addTearDown(debugResetShapes);
    });
    for (final width in [0, 1, 2, 7, 80, 120, unbounded]) {
      test('paragraph restores fragments after measuring at width $width', () {
        final box = RenderParagraph(
          parseAnsi('\x1b[31m界👩‍💻é\x1b[0m\n${'x' * 81}界🙂é'),
        );
        final constraints = BoxConstraints(maxWidth: width);
        measureWithoutKeeping(() => box.layout(constraints));
        final measured = box.selectionLayout;
        expect(measured.fragments, isEmpty);
        box.layout(constraints);
        final drawn = box.selectionLayout;
        expect(drawn.fragments, isNotEmpty);
        expect(_rows(drawn), _rows(measured));
        expect(drawn.fragments.map((f) => f.text).join(), contains('界👩‍💻é'));
        expect(drawn, isNot(same(measured)));
        measureWithoutKeeping(() => box.layout(constraints));
        expect(box.selectionLayout, same(drawn));
      });

      for (final kind in ['markdown', 'code', 'diff']) {
        test('$kind restores fragments after measuring at width $width', () {
          final source = switch (kind) {
            'markdown' => SelectionSource.markdown(
              id: Object(),
              revision: 0,
              text: '界👩‍💻é\n\n```sh\necho 界🙂é\n```',
              copyCodeBlocks: true,
              runCodeBlockLanguages: const {'sh'},
            ),
            'code' => SelectionSource.code(
              id: Object(),
              revision: 0,
              text: 'echo 界👩‍💻é',
              lineNumbers: true,
            ),
            _ => SelectionSource.diff(
              id: Object(),
              revision: 0,
              view: diffTexts('old 界🙂é\n', 'new 界👩‍💻é\n').view(),
              title: 'sample.dart',
            ),
          };
          final box = RenderSelectionContent(
            source: source,
            theme: ThemeData.dark(),
            base: Style.plain,
          );
          final constraints = BoxConstraints(maxWidth: width);
          measureWithoutKeeping(() => box.layout(constraints));
          final measured = box.projection;
          expect(
            measured.fragments.where((f) => f.text.trim().isNotEmpty),
            isEmpty,
          );
          box.layout(constraints);
          final drawn = box.projection;
          expect(drawn.fragments, isNotEmpty);
          expect(_rows(drawn), _rows(measured));
          expect(drawn, isNot(same(measured)));
          measureWithoutKeeping(() => box.layout(constraints));
          expect(box.projection, same(drawn));
        });
      }
    }
  });
}
