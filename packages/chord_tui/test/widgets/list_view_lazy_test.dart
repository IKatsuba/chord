import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

const sizes = [Size(120, 40), Size(80, 24)];
const count = 5000;

/// Rows of item [i]: 1 to 5, mixed.
int rowsOf(int i) => 1 + (i * 7) % 5;

/// Item [i]'s text, [rowsOf] lines, each naming the item and the row.
String textOf(int i, [String tag = '']) =>
    [for (var r = 0; r < rowsOf(i); r++) '$tag$i.$r'].join('\n');

/// Counts what a list builds, and whether each build was only to measure.
class Counter {
  final builds = <int>[];
  final measuring = <int>[];

  int get total => builds.length;

  void clear() {
    builds.clear();
    measuring.clear();
  }

  Widget item(BuildContext context, int i, String text) {
    builds.add(i);
    if (ListView.isMeasuring(context)) measuring.add(i);
    return Text(text);
  }
}

/// A list over [texts], counted by [counter].
Widget lazyList(
  ValueNotifier<List<String>> texts,
  ScrollController controller,
  Counter counter, {
  bool measureAll = false,
}) => ListenableBuilder(
  listenable: texts,
  builder: (context) => ListView.builder(
    controller: controller,
    itemCount: texts.value.length,
    itemVersion: (i) => texts.value[i],
    measureAll: measureAll,
    itemBuilder: (context, i) => counter.item(context, i, texts.value[i]),
  ),
);

/// The lazy list on the left and a fully measured one on the right, at
/// the same width, so their screens can be compared row by row.
class Pair {
  Pair({Follow follow = Follow.bottom})
    : lazy = ScrollController(follow: follow),
      full = ScrollController(follow: follow);

  final texts = ValueNotifier([for (var i = 0; i < count; i++) textOf(i)]);
  final ScrollController lazy;
  final ScrollController full;
  final counter = Counter();
  final fullCounter = Counter();

  Widget get widget => Row(
    children: [
      Expanded(child: lazyList(texts, lazy, counter)),
      Expanded(child: lazyList(texts, full, fullCounter, measureAll: true)),
    ],
  );

  /// Applies [step] to both lists and pumps.
  Future<void> both(WidgetTester t, void Function(ScrollController) step) {
    step(lazy);
    step(full);
    return t.pump();
  }

  /// The left and right halves of every row.
  (List<String>, List<String>) halves(WidgetTester t) {
    final half = t.size.width ~/ 2;
    final left = [
      for (final l in t.screen.lines)
        l.padRight(half * 2).substring(0, half).trimRight(),
    ];
    final right = [
      for (final l in t.screen.lines)
        l.padRight(half * 2).substring(half).trimRight(),
    ];
    return (left, right);
  }
}

/// Rows a list of [view] rows measures at most: the view and a page on
/// each side, in items of at least one row.
int fillBound(int view) => view + 2 * (view - 2) + 2;

void main() {
  for (final size in sizes) {
    final view = size.height.toInt();
    final page = view - 2;
    group('at ${size.width}x${size.height}', () {
      testWidgets('the first frame measures only the fill and draws the tail', (
        t,
      ) async {
        final c = ScrollController(follow: Follow.bottom);
        final counter = Counter();
        final texts = ValueNotifier([
          for (var i = 0; i < count; i++) textOf(i),
        ]);
        await t.pumpWidget(lazyList(texts, c, counter), size: size);
        expect(counter.total, lessThanOrEqualTo(fillBound(view)));
        expect(t.screen.lines.last, '${count - 1}.${rowsOf(count - 1) - 1}');
        expect(c.isEstimated, isTrue);
        expect(c.rowsBelowEstimated, isFalse);
        // Further frames with no input measure nothing.
        counter.clear();
        for (var i = 0; i < 3; i++) {
          await t.pump();
        }
        expect(counter.builds, isEmpty);
      });

      testWidgets('page and line steps up from the tail land as a fully '
          'measured list does', (t) async {
        final p = Pair();
        await t.pumpWidget(p.widget, size: size);
        for (var step = 0; step < 12; step++) {
          await p.both(t, step.isEven ? (c) => c.pageUp() : (c) => c.lineUp());
          final (left, right) = p.halves(t);
          expect(left, right, reason: 'step $step');
          expect(p.lazy.rowsBelow, p.full.rowsBelow, reason: 'step $step');
          expect(p.lazy.rowsBelowEstimated, isFalse, reason: 'step $step');
        }
      });

      testWidgets('a jump of three pages measures what it passes; one of '
          'five does not', (t) async {
        final p = Pair();
        await t.pumpWidget(p.widget, size: size);
        await p.both(t, (c) => c.jumpTo(c.offset - 3 * page));
        expect(p.halves(t).$1, p.halves(t).$2);
        expect(p.lazy.rowsBelowEstimated, isFalse);
        expect(p.lazy.rowsBelow, p.full.rowsBelow);
        // From there, five pages up passes rows never measured.
        p.lazy.jumpTo(p.lazy.offset - 5 * page);
        await t.pump();
        expect(p.lazy.rowsBelowEstimated, isTrue);
      });

      testWidgets('Home draws item 0 on row 0 measuring its own page; End '
          'measures only the tail', (t) async {
        final p = Pair();
        await t.pumpWidget(p.widget, size: size);
        p.counter.clear();
        await p.both(t, (c) => c.toTop());
        expect(p.counter.total, lessThanOrEqualTo(fillBound(view)));
        expect(p.counter.builds.every((i) => i < view + page), isTrue);
        expect(p.halves(t).$1, p.halves(t).$2);
        expect(t.screen.lines.first, startsWith('0.0'));
        expect(p.lazy.rowsBelowEstimated, isTrue);
        p.counter.clear();
        await p.both(t, (c) => c.toBottom());
        expect(p.counter.total, lessThanOrEqualTo(fillBound(view)));
        expect(p.counter.builds.every((i) => i >= count - view - page), isTrue);
        expect(p.halves(t).$1, p.halves(t).$2);
        expect(p.lazy.rowsBelowEstimated, isFalse);
      });

      testWidgets("jumpToAnchor puts a row past the item's estimate on top", (
        t,
      ) async {
        final c = ScrollController(follow: Follow.bottom);
        final counter = Counter();
        // Item 2000 is 30 rows, far more than the estimate.
        final texts = ValueNotifier([
          for (var i = 0; i < count; i++)
            i == 2000
                ? [for (var r = 0; r < 30; r++) 'big.$r'].join('\n')
                : textOf(i),
        ]);
        await t.pumpWidget(lazyList(texts, c, counter), size: size);
        // ignore: invalid_use_of_internal_member
        expect(c.itemExtents.isKnown(2000), isFalse);
        expect(c.itemRows(2000), lessThan(20));
        c.jumpToAnchor(const ListAnchor(2000, 20));
        await t.pump();
        expect(t.screen.lines.first, 'big.20');
        expect(c.isFollowing, isFalse);
        expect(c.rowsBelowEstimated, isTrue);
      });

      testWidgets('jumpToAnchor near the end past the estimated end puts '
          'its row on top', (t) async {
        final c = ScrollController(follow: Follow.bottom);
        final counter = Counter();
        // One-row items, but item 4900 is 300 rows.
        final texts = ValueNotifier([
          for (var i = 0; i < count; i++)
            i == 4900
                ? [for (var r = 0; r < 300; r++) 'big.$r'].join('\n')
                : 'item $i',
        ]);
        await t.pumpWidget(lazyList(texts, c, counter), size: size);
        c.jumpToAnchor(const ListAnchor(4900, 200));
        await t.pump();
        expect(t.screen.lines.first, 'big.200');
        expect(c.isFollowing, isFalse);
      });

      testWidgets('Home after an anchor near the start draws item 0 on row 0', (
        t,
      ) async {
        final c = ScrollController(follow: Follow.bottom);
        final counter = Counter();
        // The tail sets an estimate of 1; items 0 to 99 are 10 rows.
        final texts = ValueNotifier([
          for (var i = 0; i < count; i++)
            i < 100
                ? [for (var r = 0; r < 10; r++) '$i.$r'].join('\n')
                : '$i.0',
        ]);
        await t.pumpWidget(lazyList(texts, c, counter), size: size);
        c.jumpToAnchor(const ListAnchor(50, 0));
        await t.pump();
        expect(t.screen.lines.first, '50.0');
        c.toTop();
        await t.pump();
        expect(t.screen.lines.first, '0.0');
        expect(c.offset, 0);
      });

      testWidgets('anchor and Home asked from a listener keep their rows', (
        t,
      ) async {
        final c = ScrollController(follow: Follow.bottom);
        final counter = Counter();
        final texts = ValueNotifier([
          for (var i = 0; i < count; i++)
            i == 4900
                ? [for (var r = 0; r < 300; r++) 'big.$r'].join('\n')
                : i < 100
                ? [for (var r = 0; r < 10; r++) '$i.$r'].join('\n')
                : 'item $i',
        ]);
        await t.pumpWidget(lazyList(texts, c, counter), size: size);
        // One-shot listeners, as an app that reacts to a scroll change.
        void once(void Function() command) {
          late void Function() listener;
          listener = () {
            c.removeListener(listener);
            command();
          };
          c.addListener(listener);
        }

        once(() => c.jumpToAnchor(const ListAnchor(4900, 200)));
        c.lineUp();
        await t.pump();
        expect(t.screen.lines.first, 'big.200');
        expect(c.isFollowing, isFalse);

        c.jumpToAnchor(const ListAnchor(50, 0));
        await t.pump();
        expect(t.screen.lines.first, '50.0');
        once(c.toTop);
        c.lineDown();
        await t.pump();
        expect(t.screen.lines.first, '0.0');
        expect(c.offset, 0);
      });

      testWidgets('jumpToAnchor to a known item across unmeasured rows lands '
          'on it', (t) async {
        final c = ScrollController(follow: Follow.bottom);
        final counter = Counter();
        final texts = ValueNotifier([
          for (var i = 0; i < count; i++)
            i < 100
                ? [for (var r = 0; r < 10; r++) '$i.$r'].join('\n')
                : '$i.0',
        ]);
        await t.pumpWidget(lazyList(texts, c, counter), size: size);
        c.toTop();
        await t.pump();
        c.jumpToAnchor(const ListAnchor(20, 0));
        await t.pump();
        expect(t.screen.lines.first, '20.0');
        // Items between the two pages are still estimates.
        // ignore: invalid_use_of_internal_member
        expect(c.itemExtents.isKnown(12), isFalse);
        c.jumpToAnchor(const ListAnchor(3, 2));
        await t.pump();
        expect(t.screen.lines.first, '3.2');
      });

      testWidgets('an item cut at the top keeps its row as the items above '
          'are measured', (t) async {
        final c = ScrollController(follow: Follow.bottom);
        final counter = Counter();
        final texts = ValueNotifier([
          for (var i = 0; i < count; i++) textOf(i),
        ]);
        await t.pumpWidget(lazyList(texts, c, counter), size: size);
        c.toTop();
        await t.pump();
        c.jumpToAnchor(const ListAnchor(2002, 2));
        await t.pump();
        expect(t.screen.lines.first, '2002.2');
        // Line steps up measure the items above, one at a time.
        for (var i = 0; i < 2 * view; i++) {
          final before = t.screen.lines.sublist(0, view - 1);
          c.lineUp();
          await t.pump();
          expect(t.screen.lines.sublist(1), before, reason: 'line $i');
        }
      });

      testWidgets('a version change above the view keeps the screen and '
          'measures nothing', (t) async {
        final p = Pair();
        await t.pumpWidget(p.widget, size: size);
        await p.both(t, (c) => c.pageUp());
        final before = p.halves(t).$1;
        p.counter.clear();
        p.texts.value = [...p.texts.value]..[10] = 'changed\n1\n2\n3\n4\n5';
        await t.pump();
        expect(p.halves(t).$1, before);
        expect(p.counter.builds.where((i) => i < count - view * 3), isEmpty);
      });

      testWidgets('a version change below the view is measured again, up to '
          'four pages', (t) async {
        final p = Pair();
        await t.pumpWidget(p.widget, size: size);
        for (var i = 0; i < 3; i++) {
          await p.both(t, (c) => c.pageUp());
        }
        expect(p.lazy.rowsBelowEstimated, isFalse);
        // A turn ends: every item below the view changes.
        final last = p.lazy.lastVisible;
        p.texts.value = [
          for (var i = 0; i < count; i++)
            i > last ? textOf(i, 'n') : p.texts.value[i],
        ];
        await t.pump();
        expect(p.lazy.rowsBelowEstimated, isFalse);
        expect(p.lazy.rowsBelow, p.full.rowsBelow);
        expect(p.halves(t).$1, p.halves(t).$2);

        // More than four pages below: the nearest four are measured.
        await p.both(t, (c) => c.toBottom());
        for (var i = 0; i < 6; i++) {
          await p.both(t, (c) => c.pageUp());
        }
        expect(p.lazy.rowsBelowEstimated, isFalse);
        final from = p.lazy.lastVisible;
        p.counter.clear();
        p.texts.value = [
          for (var i = 0; i < count; i++)
            i > from ? textOf(i, 'm') : p.texts.value[i],
        ];
        await t.pump();
        expect(p.lazy.rowsBelowEstimated, isTrue);
        final measured = p.counter.measuring.where((i) => i > from + view);
        expect(measured, isNotEmpty);
        var rows = 0;
        for (final i in measured) {
          rows += rowsOf(i);
        }
        expect(rows, lessThan(4 * page + 5));
        expect(p.halves(t).$1, p.halves(t).$2);
      });

      testWidgets('a width change measures only the fill', (t) async {
        final p = Pair();
        await t.pumpWidget(p.widget, size: size);
        p.counter.clear();
        await t.resize(Size(size.width - 10, size.height));
        expect(p.counter.total, lessThanOrEqualTo(fillBound(view)));
        expect(p.lazy.isFollowing, isTrue);
      });

      testWidgets('margin items are built only to be measured', (t) async {
        final c = ScrollController(follow: Follow.bottom);
        final counter = Counter();
        final texts = ValueNotifier([
          for (var i = 0; i < count; i++) textOf(i),
        ]);
        await t.pumpWidget(lazyList(texts, c, counter), size: size);
        final first = c.firstVisible;
        expect(counter.measuring, isNotEmpty);
        expect(counter.measuring.every((i) => i < first), isTrue);
        final shown = counter.builds.where((i) => i >= first).toSet();
        expect(shown.intersection(counter.measuring.toSet()), isEmpty);
      });

      testWidgets('measureAll measures every item in the first frame', (
        t,
      ) async {
        final c = ScrollController(follow: Follow.bottom);
        final counter = Counter();
        final texts = ValueNotifier([for (var i = 0; i < 300; i++) textOf(i)]);
        await t.pumpWidget(
          lazyList(texts, c, counter, measureAll: true),
          size: size,
        );
        expect(
          counter.measuring.toSet().length,
          greaterThanOrEqualTo(300 - view),
        );
        expect(c.isEstimated, isFalse);
        var rows = 0;
        for (var i = 0; i < 300; i++) {
          rows += rowsOf(i);
        }
        expect(c.contentRows, rows);
      });
    });
  }

  test('measureAll with itemExtentBuilder is refused', () {
    expect(
      () => ListView.builder(
        itemCount: 1,
        itemBuilder: (context, i) => Text('x'),
        itemExtentBuilder: (i, width) => 1,
        measureAll: true,
      ),
      throwsA(isA<AssertionError>()),
    );
  });
}
