import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

int _height(int value, int width) =>
    value % 7 == 0 ? 0 : 1 + (value % 13) + (width < 100 ? value % 3 : 0);

Widget _list(
  ScrollController scroll,
  List<int> items,
  Object? version,
  void Function() measured,
) => ListView.builder(
  controller: scroll,
  itemCount: items.length,
  itemExtentVersion: version,
  itemExtentBuilder: (i, width) {
    measured();
    return _height(items[i], width);
  },
  itemBuilder: (_, i) => LayoutBuilder(
    builder: (_, constraints) => Column(
      children: [
        for (var row = 0; row < _height(items[i], constraints.maxWidth); row++)
          Text('${items[i]}:$row'),
      ],
    ),
  ),
);

void main() {
  group('tester CHD-657: append geometry follows fresh measurement', () {
    for (final count in [0, 1, 16383]) {
      for (final size in [const Size(80, 24), const Size(120, 40)]) {
        testWidgets('append shrink reorder and revise from $count at $size', (
          t,
        ) async {
          final scroll = ScrollController(follow: Follow.bottom);
          final changed = ValueNotifier(0);
          var items = List.generate(count, (i) => i);
          Object? version = 0;
          var measured = 0;
          await t.pumpWidget(
            ListenableBuilder(
              listenable: changed,
              builder: (_) => _list(scroll, items, version, () => measured++),
            ),
            size: size,
          );

          Future<void> check() async {
            final fresh = WidgetTester();
            final other = ScrollController(follow: Follow.bottom);
            try {
              await fresh.pumpWidget(
                _list(other, items, version, () {}),
                size: size,
              );
              expect(t.screen.text, fresh.screen.text);
              expect(scroll.contentRows, other.contentRows);
              var top = 0;
              for (var i = 0; i < items.length; i++) {
                final height = _height(items[i], size.width);
                expect(scroll.itemRows(i), height, reason: 'item $i');
                expect(scroll.itemTop(i), top);
                top += height;
              }
              expect(scroll.contentRows, top);
            } finally {
              fresh.dispose();
              other.dispose();
            }
          }

          for (final step in [
            'zeros',
            'grow',
            'shrink',
            'reorder',
            'revise',
            'null',
            'empty',
            'regrow',
          ]) {
            final oldCount = items.length;
            switch (step) {
              case 'zeros':
                items = [...items, 7, 14, 21];
              case 'grow':
                items = [...items, 1, 28, 2, 3];
              case 'shrink':
                items = items.take(items.length ~/ 2).toList();
              case 'reorder':
                items = items.reversed.toList();
                version = step;
              case 'revise':
                items = [for (final value in items) value + 1];
                version = step;
              case 'null':
                version = null;
              case 'empty':
                items = [];
              case 'regrow':
                items = [0, 7, 2, 4, 14, 5];
            }
            measured = 0;
            changed.value++;
            await t.pump();
            if (step == 'zeros' || step == 'grow') {
              expect(measured, items.length - oldCount);
            } else {
              expect(measured, items.length, reason: step);
            }
            await check();
          }
          t.dispose();
          scroll.dispose();
          changed.dispose();
        });
      }
    }
  });
}
