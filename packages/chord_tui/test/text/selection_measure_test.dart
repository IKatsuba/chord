// A shape made while a list measures out of sight has the rows a full shape
// has, and no fragments: what selects and copies is not worked out (CHD-665).
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/src/text/selection_layout.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

const sizes = [Size(120, 40), Size(80, 24)];

const reply =
    '## Result\n\nSome words that run on long enough to wrap at a narrow '
    'width, with **bold** and `code`.\n\n- first item\n- second item that '
    'is long enough to wrap as well, past the edge\n\n> quoted line\n\n'
    '```dart\nfinal value = compute(\'a\', \'b\'); // a comment that is long\n'
    '```\n\n| a | b |\n|---|---|\n| one | two |\n';

List<SelectionSource> sources() => [
  SelectionSource.text(
    id: 'text',
    revision: 0,
    text: TextSpan(
      'plain text ' * 30,
      children: [TextSpan('界😀 é wide', style: Style.plain)],
    ),
  ),
  SelectionSource.markdown(id: 'md', revision: 0, text: reply),
  SelectionSource.code(
    id: 'code',
    revision: 0,
    text: 'one\n\ttwo three four five six seven eight nine ten ' * 4,
    lineNumbers: true,
  ),
  SelectionSource.diff(
    id: 'diff',
    revision: 0,
    view: diffTexts(
      'a\nb\nc\nkeep this line that is long enough to wrap somewhere\n',
      'a\nB\nc\nkeep this line that is long enough to wrap somewhere else\n',
    ).view(),
    title: 'lib/x.dart',
  ),
  SelectionSource.group(
    id: 'group',
    revision: 0,
    children: [
      SelectionSourceChild(
        source: SelectionSource.markdown(id: 'g.md', revision: 0, text: reply),
        insetLeft: 2,
      ),
      SelectionSourceChild(
        source: SelectionSource.text(
          id: 'g.text',
          revision: 0,
          text: TextSpan('tail ' * 40),
        ),
        insetLeft: 4,
        insetRight: 1,
      ),
    ],
  ),
];

void main() {
  for (final width in [120, 80, 30]) {
    test('measured shapes match full rows and keep no fragments at $width', () {
      // Separate but equal sources: a measure uses a full shape already
      // kept for its source, so each is shaped from its own.
      final twins = sources();
      for (final (i, source) in sources().indexed) {
        final twin = twins[i];
        final measured = measureWithoutKeeping(
          () => shapeSelectionSource(source, width: width),
        );
        final full = shapeSelectionSource(twin, width: width);
        expect(measured.width, full.width, reason: '${source.id}');
        expect(measured.height, full.height, reason: '${source.id}');
        expect(
          [for (final row in measured.rows) row.glyphs.length],
          [for (final row in full.rows) row.glyphs.length],
          reason: '${source.id}',
        );
        expect(full.fragments, isNotEmpty, reason: '${source.id}');
        // Only the blank rows between blocks stay: they cost nothing.
        expect(
          measured.fragments.where((f) => f.text.trim().isNotEmpty),
          isEmpty,
          reason: '${source.id}',
        );
      }
    });
  }

  for (final size in sizes) {
    testWidgets('a list measures the heights it draws at '
        '${size.width}x${size.height}', (t) async {
      final controller = ScrollController();
      addTearDown(controller.dispose);
      await t.pumpWidget(
        ListView.builder(
          controller: controller,
          itemCount: 60,
          itemVersion: (i) => i,
          // Measured out of sight first, to compare with the drawn heights.
          measureAll: true,
          itemBuilder: (context, i) => i.isEven
              ? Markdown('$i\n\n$reply')
              : Text('$i ${'words ' * (i * 3)}'),
        ),
        size: size,
      );
      // Every item measured out of sight; each drawn one records its full
      // height again, so a measured height that differed would move this.
      final extents = controller.itemExtents;
      List<int?> heights() => [
        for (var i = 0; i < extents.length; i++) extents.heightOf(i),
      ];
      final measured = controller.contentRows;
      final each = heights();
      for (var row = 0; row < measured; row += size.height ~/ 2) {
        controller.jumpTo(row);
        await t.pump();
      }
      // Item by item, so opposite differences cannot cancel out.
      expect(heights(), each);
      expect(controller.contentRows, measured);
    });
  }
}
