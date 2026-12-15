import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

const count = 3000;
const target = 1500;

/// Items whose code sits in a nested leaf, as an app's grouped items hold
/// it, so a block's source id is never its item's id.
final sources = [
  for (var i = 0; i < count; i++)
    SelectionSource.group(
      id: i,
      revision: 0,
      children: [
        SelectionSourceChild(
          source: SelectionSource.markdown(
            id: (i, 'body'),
            revision: 0,
            text: i == target
                ? 'item $i\n\n```\nneedle\n```'
                : 'item $i\n\n```\ncode $i\n```',
          ),
        ),
      ],
    ),
];

/// Mounts the list at the bottom and reveals the target's block, counting
/// the sources the reveal resolves.
Future<int> reveal(
  WidgetTester t,
  Size size, {
  int? Function(CodeBlockId)? indexOfCodeBlock,
}) async {
  final c = SelectionController();
  final scroll = ScrollController(follow: Follow.bottom);
  addTearDown(c.dispose);
  addTearDown(scroll.dispose);
  var resolved = 0;
  final delegate = SelectionChildDelegate(
    itemCount: count,
    idAt: (i) => i,
    indexOfId: (id) => id is int && id >= 0 && id < count ? id : null,
    sourceAt: (i) {
      resolved++;
      return sources[i];
    },
    indexOfCodeBlock: indexOfCodeBlock,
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
        itemBuilder: (_, i) =>
            Markdown.fromSelectionSource(sources[i].children.single),
      ),
    ),
    size: size,
  );
  final id = sources[target].codeBlocks.single.id;
  expect(t.screen.text, isNot(contains('needle')));
  resolved = 0;
  expect(c.revealCodeBlock(id), isTrue);
  final during = resolved;
  await t.pump();
  final geometry = c.codeBlockGeometry(id)!;
  expect(geometry.visibleRects, isNotEmpty);
  expect(t.screen.text, contains('needle'));
  return during;
}

int? exact(CodeBlockId block) => switch (block.sourceId) {
  (final int i, 'body') => i,
  _ => null,
};

void main() {
  for (final size in [const Size(120, 40), const Size(80, 24)]) {
    final at = '${size.width}x${size.height}';

    testWidgets('a code block found by index resolves only the items '
        'near the view at $at', (t) async {
      final resolved = await reveal(t, size, indexOfCodeBlock: exact);
      expect(resolved, lessThanOrEqualTo(size.height * 2));
    });

    testWidgets('without the index the reveal still finds the block by '
        'walking every item before it at $at', (t) async {
      final resolved = await reveal(t, size);
      expect(resolved, greaterThan(target));
    });

    testWidgets('a stale index that names another item falls back to the '
        'walk at $at', (t) async {
      final resolved = await reveal(
        t,
        size,
        indexOfCodeBlock: (block) => exact(block)! + 7,
      );
      expect(resolved, greaterThan(target));
    });

    testWidgets('an index out of range is no answer at $at', (t) async {
      final resolved = await reveal(t, size, indexOfCodeBlock: (_) => count);
      expect(resolved, greaterThan(target));
    });
  }

  test('indexOfCodeBlock answers only in range, and null without a lookup', () {
    SelectionChildDelegate make(int? Function(CodeBlockId)? lookup) =>
        SelectionChildDelegate(
          itemCount: 3,
          idAt: (i) => i,
          indexOfId: (id) => id is int && id >= 0 && id < 3 ? id : null,
          sourceAt: (i) => sources[i],
          indexOfCodeBlock: lookup,
        );
    final id = sources[0].codeBlocks.single.id;
    expect(make(null).indexOfCodeBlock(id), isNull);
    expect(make((_) => 2).indexOfCodeBlock(id), 2);
    expect(make((_) => 3).indexOfCodeBlock(id), isNull);
    expect(make((_) => -1).indexOfCodeBlock(id), isNull);
    expect(make((_) => null).indexOfCodeBlock(id), isNull);
  });
}
