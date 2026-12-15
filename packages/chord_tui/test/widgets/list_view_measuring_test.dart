import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

const sizes = [Size(120, 40), Size(80, 24)];
const count = 100;

/// Each item's builds, as (measuring in the builder, measuring inside it).
typedef Builds = Map<int, List<(bool, bool)>>;

Widget list(Builds builds, {ScrollController? controller}) => ListView.builder(
  controller: controller,
  itemCount: count,
  itemVersion: (i) => i,
  // Every item measured, as CHD-665 checked it; margin items of a lazy
  // list are checked in list_view_lazy_test.dart.
  measureAll: true,
  itemBuilder: (context, i) {
    final asked = ListView.isMeasuring(context);
    return Builder(
      builder: (inner) {
        (builds[i] ??= []).add((asked, ListView.isMeasuring(inner)));
        return Text('item $i');
      },
    );
  },
);

void main() {
  for (final size in sizes) {
    group('at ${size.width}x${size.height}', () {
      testWidgets('an item built only to be measured says so, in and under '
          'its builder', (t) async {
        final builds = <int, List<(bool, bool)>>{};
        await t.pumpWidget(list(builds), size: size);
        expect(builds.length, count);
        for (var i = 0; i < count; i++) {
          // Each item is measured once, in its builder and inside it.
          expect(builds[i]!.first, (true, true), reason: 'item $i');
        }
        // The items in sight, the same indices measured and released just
        // before, are built afresh and are not measuring.
        for (var i = 0; i < size.height; i++) {
          expect(builds[i]!.skip(1), [(false, false)], reason: 'item $i');
        }
        expect(builds[size.height.toInt()]!.length, 1);
        expect(t.screen.lines.first, 'item 0');
      });

      testWidgets('an item scrolled into sight later is not measuring', (
        t,
      ) async {
        final builds = <int, List<(bool, bool)>>{};
        final controller = ScrollController();
        await t.pumpWidget(list(builds, controller: controller), size: size);
        builds.clear();
        controller.jumpTo(60);
        await t.pump();
        expect(builds, isNotEmpty);
        for (final calls in builds.values) {
          expect(calls, everyElement((false, false)));
        }
        expect(t.screen.lines.first, 'item 60');
      });

      testWidgets('a list inside a measured item is measuring too', (t) async {
        // Inner builds, by outer item, as its item builder's answer.
        final inner = <int, List<bool>>{};
        await t.pumpWidget(
          ListView.builder(
            itemCount: count,
            itemVersion: (i) => i,
            measureAll: true,
            itemBuilder: (context, i) => SizedBox(
              height: 2,
              child: ListView.builder(
                itemCount: 3,
                measureAll: true,
                itemBuilder: (context, j) {
                  (inner[i] ??= []).add(ListView.isMeasuring(context));
                  return Text('$i.$j');
                },
              ),
            ),
          ),
          size: size,
        );
        final shown = size.height ~/ 2;
        // Out of sight, the inner list's own flag is unset, but it sits in
        // a measured item.
        for (var i = shown; i < count; i++) {
          expect(inner[i], everyElement(isTrue), reason: 'item $i');
        }
        // In sight, the outer item is drawn: only the inner list's own
        // measuring of its unseen third row says so.
        for (var i = 0; i < shown; i++) {
          expect(inner[i]!.where((m) => !m), isNotEmpty, reason: 'item $i');
          expect(inner[i]!.last, isFalse, reason: 'item $i');
        }
        expect(t.screen.lines.take(2), ['0.0', '0.1']);
      });

      testWidgets('outside a list nothing is measuring', (t) async {
        bool? asked;
        await t.pumpWidget(
          Builder(
            builder: (context) {
              asked = ListView.isMeasuring(context);
              return Text('alone');
            },
          ),
          size: size,
        );
        expect(asked, isFalse);
      });
    });
  }
}
