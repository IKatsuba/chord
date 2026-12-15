import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

void main() {
  group('tester CHD-665 B1a: measurement scope lifetime', () {
    for (final size in [
      const Size(0, 0),
      const Size(0, 1),
      const Size(1, 0),
      const Size(1, 1),
      const Size(80, 24),
      const Size(120, 40),
    ]) {
      testWidgets('resize and remount leave shown items unmarked at $size', (
        t,
      ) async {
        final scroll = ScrollController();
        final calls = <(int, bool, bool)>[];
        Widget view() => ListView.builder(
          controller: scroll,
          itemCount: 100,
          itemVersion: (i) => i,
          itemBuilder: (context, i) {
            final builder = ListView.isMeasuring(context);
            return Builder(
              builder: (context) {
                calls.add((i, builder, ListView.isMeasuring(context)));
                return Text.ansi('\x1b[31m界🙂é $i\x1b[0m');
              },
            );
          },
        );

        await t.pumpWidget(view(), size: size);
        expect(calls.every((c) => c.$2 == c.$3), isTrue);
        if (size.width == 0) expect(calls, isEmpty);
        await t.resize(const Size(80, 24));
        scroll.jumpTo(scroll.itemTop(60));
        await t.pump();
        expect(t.screen, shows('界🙂é 60'));
        await t.pumpWidget(Text('away'));
        calls.clear();
        await t.pumpWidget(view());
        expect(calls, isNotEmpty);
        expect(calls.every((c) => !c.$2 && !c.$3), isTrue);
        expect(t.screen, shows('界🙂é 60'));
        await t.pumpWidget(Text('done'));
        scroll.dispose();
      });
    }

    for (final size in [const Size(80, 24), const Size(120, 40)]) {
      testWidgets('exact-height builders only see drawing at $size', (t) async {
        final calls = <bool>[];
        final scroll = ScrollController();
        await t.pumpWidget(
          ListView.builder(
            controller: scroll,
            itemCount: 100,
            itemExtentBuilder: (i, width) => 1,
            itemExtentVersion: 0,
            itemBuilder: (context, i) {
              calls.add(ListView.isMeasuring(context));
              return Builder(
                builder: (context) {
                  calls.add(ListView.isMeasuring(context));
                  return Text('item $i', softWrap: false);
                },
              );
            },
          ),
          size: size,
        );
        scroll.jumpTo(60);
        await t.pump();
        await t.resize(const Size(1, 1));
        expect(calls, isNotEmpty);
        expect(calls, everyElement(isFalse));
        await t.pumpWidget(Text('done'));
        scroll.dispose();
      });

      testWidgets(
        'a thousand updates only measure the final version at $size',
        (t) async {
          final revision = ValueNotifier(0);
          final calls = <(int, int, bool)>[];
          await t.pumpWidget(
            ListenableBuilder(
              listenable: revision,
              builder: (context) => ListView.builder(
                itemCount: 100,
                itemVersion: (i) => (i, revision.value),
                itemBuilder: (context, i) {
                  calls.add((i, revision.value, ListView.isMeasuring(context)));
                  return Text('item $i revision ${revision.value}');
                },
              ),
            ),
            size: size,
          );
          calls.clear();
          for (var i = 1; i <= 1000; i++) {
            revision.value = i;
          }
          await t.pump();
          expect(calls.every((c) => c.$2 == 1000), isTrue);
          expect(calls.where((c) => c.$3).map((c) => c.$1).toSet(), {
            for (var i = size.height; i < 2 * size.height - 2; i++) i,
          });
          expect(
            calls.where((c) => c.$1 < size.height).every((c) => !c.$3),
            isTrue,
          );
          expect(t.screen, shows('item 0 revision 1000'));
          await t.pumpWidget(Text('done'));
          revision.dispose();
        },
      );
    }
  });
}
