import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

const sizes = [Size(120, 40), Size(80, 24)];
const count = 5000;

/// Rows of item [i]: blocks of twelve-row items every 500, mixed 1 to 5
/// elsewhere, so an estimate taken anywhere is wrong somewhere else.
int rowsOf(int i) => i % 500 < 20 ? 12 : 1 + (i * 7) % 5;

String textOf(int i) =>
    [for (var r = 0; r < rowsOf(i); r++) '$i.$r'].join('\n');

/// A lazy list on the left and a fully measured twin on the right.
class Twin {
  Twin(this.follow)
    : lazy = ScrollController(follow: follow),
      full = ScrollController(follow: follow);

  final Follow follow;
  final ScrollController lazy;
  final ScrollController full;
  final texts = [for (var i = 0; i < count; i++) textOf(i)];

  Widget get widget => Row(
    children: [
      Expanded(child: list(lazy, false)),
      Expanded(child: list(full, true)),
    ],
  );

  Widget list(ScrollController c, bool measureAll) => ListView.builder(
    controller: c,
    itemCount: count,
    itemVersion: (i) => texts[i],
    measureAll: measureAll,
    itemBuilder: (context, i) => Text(texts[i]),
  );

  Future<void> both(WidgetTester t, void Function(ScrollController) f) {
    f(lazy);
    f(full);
    return t.pump();
  }

  (List<String>, List<String>) halves(WidgetTester t) {
    final half = t.size.width ~/ 2;
    String cut(String l, int from, int to) =>
        l.padRight(half * 2).substring(from, to).trimRight();
    return (
      [for (final l in t.screen.lines) cut(l, 0, half)],
      [for (final l in t.screen.lines) cut(l, half, half * 2)],
    );
  }
}

/// Calls [command] from [c]'s next notification, as an app's listener
/// would, and moves the view a row so that one comes.
void fromListener(ScrollController c, void Function() command) {
  late void Function() listener;
  listener = () {
    c.removeListener(listener);
    command();
  };
  c.addListener(listener);
  c.offset > 0 ? c.lineUp() : c.lineDown();
}

// ignore: invalid_use_of_internal_member
ItemExtents extentsOf(ScrollController c) => c.itemExtents;

void main() {
  const targets = {
    'near the start': ListAnchor(5, 7),
    'in the middle': ListAnchor(2507, 9),
    'near the tail': ListAnchor(4985, 1),
  };
  for (final size in sizes) {
    final at = '${size.width}x${size.height}';
    for (final MapEntry(key: where, value: target) in targets.entries) {
      for (final known in [true, false]) {
        for (final gap in ['far', 'short', 'none']) {
          for (final queued in [false, true]) {
            final name =
                'jumpToAnchor ${known ? 'known' : 'unknown'} $where, '
                '${switch (gap) {
                  'far' => 'far across unmeasured rows',
                  'short' => 'a few pages across unmeasured rows',
                  _ => 'measured between',
                }}, '
                '${queued ? 'from a listener' : 'direct'} at $at';
            testWidgets(name, (t) async {
              final w = Twin(Follow.bottom);
              await t.pumpWidget(w.widget, size: size);
              if (known) {
                await w.both(t, (c) => c.jumpToAnchor(target));
              }
              // Where the view starts: far from the target, with unmeasured
              // items between; a few pages from it with a gap of unmeasured
              // items between; or a few items below it, all measured.
              final near = target.index < count - 20
                  ? target.index + 6
                  : target.index - 25;
              if (gap == 'far') {
                await w.both(
                  t,
                  (c) => target.index > count ~/ 2 ? c.toTop() : c.toBottom(),
                );
              } else if (gap == 'short') {
                await w.both(t, (c) => c.jumpToAnchor(ListAnchor(near, 0)));
              } else if (target.index < count - 20) {
                await w.both(
                  t,
                  (c) => c.jumpToAnchor(ListAnchor(target.index + 3, 0)),
                );
              } else {
                await w.both(t, (c) => c.toBottom());
              }
              final lazy = extentsOf(w.lazy);
              final (from, to) = near > target.index
                  ? (target.index, near)
                  : (near, target.index);
              if (gap == 'short') {
                for (var i = from + 1; i < to; i++) {
                  lazy.drop(i);
                }
              }
              if (!known) lazy.drop(target.index);
              expect(lazy.isKnown(target.index), known);
              if (gap == 'short') {
                expect([
                  for (var i = from + 1; i < to; i++) lazy.isKnown(i),
                ], contains(false));
              }
              if (gap == 'far') {
                final lo = target.index < count ~/ 2 ? target.index : 1000;
                final hi = target.index < count ~/ 2 ? 4000 : target.index;
                expect([
                  for (var i = lo + 1; i < hi; i++) lazy.isKnown(i),
                ], contains(false));
              }
              await w.both(
                t,
                (c) => queued
                    ? fromListener(c, () => c.jumpToAnchor(target))
                    : c.jumpToAnchor(target),
              );
              final (left, right) = w.halves(t);
              expect(left, right);
              expect(w.lazy.isFollowing, w.full.isFollowing);
              if (where != 'near the tail') {
                expect(left.first, '${target.index}.${target.rowsInto}');
                expect(w.lazy.isFollowing, isFalse);
              }
            });
          }
        }
      }
    }

    for (final queued in [false, true]) {
      final how = queued ? 'from a listener' : 'direct';
      for (final follow in Follow.values) {
        testWidgets('Home across unmeasured rows, $follow, $how, at $at', (
          t,
        ) async {
          final w = Twin(follow);
          await t.pumpWidget(w.widget, size: size);
          await w.both(t, (c) => c.jumpToAnchor(const ListAnchor(2030, 0)));
          await w.both(t, (c) => queued ? fromListener(c, c.toTop) : c.toTop());
          final (left, right) = w.halves(t);
          expect(left, right);
          expect(left.first, '0.0');
          expect(w.lazy.offset, 0);
        });
      }

      for (final follow in Follow.values) {
        testWidgets('End across unmeasured rows, $follow, $how, at $at', (
          t,
        ) async {
          final w = Twin(follow);
          await t.pumpWidget(w.widget, size: size);
          await w.both(t, (c) => c.jumpToAnchor(const ListAnchor(1000, 0)));
          await w.both(
            t,
            (c) => queued ? fromListener(c, c.toBottom) : c.toBottom(),
          );
          final (left, right) = w.halves(t);
          expect(left, right);
          expect(left.last, '${count - 1}.${rowsOf(count - 1) - 1}');
          expect(w.lazy.isFollowing, follow == Follow.bottom);
          expect(w.lazy.rowsBelow, 0);
        });
      }
    }

    testWidgets('a jump to the last row stays on it, not following, as '
        'items arrive, at $at', (t) async {
      final w = Twin(Follow.bottom);
      await t.pumpWidget(w.widget, size: size);
      await w.both(t, (c) => c.toTop());
      final last = ListAnchor(count - 1, rowsOf(count - 1) - 1);
      await w.both(t, (c) => c.jumpToAnchor(last));
      expect(w.lazy.isFollowing, isFalse);
      expect(w.lazy.rowsBelow, 0);
      final (left, right) = w.halves(t);
      expect(left, right);
      expect(left.last, '${last.index}.${last.rowsInto}');
      // From the tail, too: following stops and the view holds.
      await w.both(t, (c) => c.toBottom());
      expect(w.lazy.isFollowing, isTrue);
      await w.both(t, (c) => c.jumpToAnchor(const ListAnchor(4990, 0)));
      expect(w.lazy.isFollowing, isFalse);
      final held = w.halves(t).$1;
      await w.both(t, (c) => c.markNews());
      expect(w.halves(t).$1, held);
      expect(w.lazy.hasNews, isTrue);
    });
  }
}
