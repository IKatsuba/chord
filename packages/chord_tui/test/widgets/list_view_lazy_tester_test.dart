import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

const _sizes = [Size(80, 24), Size(120, 40)];

class _List {
  _List({this.eager = false})
    : scroll = ScrollController(follow: Follow.bottom);

  final bool eager;
  final ScrollController scroll;
  final changed = ValueNotifier(0);
  final texts = [
    for (var i = 0; i < 2000; i++)
      i % 19 == 0 ? '' : '\x1b[31m$i 界🙂é${'x' * (i % 7 * 23)}界👩‍💻é\x1b[0m',
  ];
  final built = <int>[];

  Widget get widget => ListenableBuilder(
    listenable: changed,
    builder: (_) => Actions(
      bindings: [
        Binding('up', 'Line up', scroll.lineUp),
        Binding('down', 'Line down', scroll.lineDown),
        Binding('pageup', 'Page up', scroll.pageUp),
        Binding('pagedown', 'Page down', scroll.pageDown),
        Binding('home', 'First row', scroll.toTop),
        Binding('end', 'Last row', scroll.toBottom),
      ],
      child: ListView.builder(
        controller: scroll,
        itemCount: texts.length,
        itemVersion: (i) => texts[i],
        measureAll: eager,
        scrollsOnWheel: true,
        itemBuilder: (_, i) {
          built.add(i);
          return texts[i].isEmpty
              ? const SizedBox(height: 0)
              : Text.ansi(texts[i]);
        },
      ),
    ),
  );

  void dispose() {
    scroll.dispose();
    changed.dispose();
  }
}

void main() {
  group('tester CHD-666: lazy navigation and lifetime', () {
    for (final size in _sizes) {
      testWidgets(
        'keys and merged wheel steps match exact Unicode rows $size',
        (t) async {
          final lazy = _List(), full = _List(eager: true);
          final oracle = WidgetTester();
          addTearDown(lazy.dispose);
          addTearDown(full.dispose);
          addTearDown(oracle.dispose);
          await t.pumpWidget(lazy.widget, size: size);
          await oracle.pumpWidget(full.widget, size: size);
          expect(lazy.scroll.isEstimated, isTrue);
          expect(t.screen.text, oracle.screen.text);
          for (final key in [
            'up',
            'pageup',
            'up',
            'pagedown',
            'down',
            'pageup',
            'home',
            'down',
            'pagedown',
            'pageup',
            'end',
            'pageup',
          ]) {
            await t.press(key);
            await oracle.press(key);
            expect(t.screen.text, oracle.screen.text, reason: key);
            expect(lazy.scroll.isFollowing, full.scroll.isFollowing);
          }
          for (final rows in [-1, -3, -2 * (size.height - 2), 1, 7]) {
            final event = MouseEvent(
              MouseEventKind.wheel,
              position: const Offset(0, 0),
              scrollDelta: Offset(0, rows),
            );
            await t.mouse(event);
            await oracle.mouse(event);
            expect(t.screen.text, oracle.screen.text, reason: 'wheel $rows');
            expect(lazy.scroll.rowsBelow, full.scroll.rowsBelow);
            expect(lazy.scroll.rowsBelowEstimated, isFalse);
          }
        },
      );

      testWidgets(
        'resume, resize and 1000 streaming updates hold the row $size',
        (t) async {
          final lazy = _List(), full = _List(eager: true);
          final oracle = WidgetTester();
          addTearDown(lazy.dispose);
          addTearDown(full.dispose);
          addTearDown(oracle.dispose);
          await t.pumpWidget(lazy.widget, size: size);
          await oracle.pumpWidget(full.widget, size: size);
          for (final c in [lazy.scroll, full.scroll]) {
            c.jumpToAnchor(const ListAnchor(1001, 1));
          }
          await t.pump();
          await oracle.pump();
          final held = t.screen.text;
          expect(held, oracle.screen.text);
          await t.pumpWidget(Text('other session'));
          await oracle.pumpWidget(Text('other session'));
          for (var i = 0; i < 1000; i++) {
            for (final list in [lazy, full]) {
              list.texts[5] = 'above $i\n${'x' * i}';
              list.texts[list.texts.length - 1] = 'stream $i 界🙂é';
              list.changed.value++;
            }
          }
          lazy.built.clear();
          await t.pumpWidget(lazy.widget, size: size);
          await oracle.pumpWidget(full.widget, size: size);
          expect(t.screen.text, held);
          expect(t.screen.text, oracle.screen.text);
          expect(lazy.built, isNot(contains(5)));
          expect(lazy.built.length, lessThan(6 * size.height));
          for (final next in [const Size(1, 1), const Size(120, 40), size]) {
            lazy.built.clear();
            await t.resize(next);
            await oracle.resize(next);
            expect(t.screen.text, oracle.screen.text, reason: '$next');
            expect(lazy.scroll.isFollowing, isFalse);
            expect(lazy.built.length, lessThan(6 * next.height + 10));
          }
          lazy.scroll.toBottom();
          full.scroll.toBottom();
          await t.pump();
          await oracle.pump();
          expect(t.screen.text, oracle.screen.text);
          expect(t.screen.text, contains('stream 999'));
          expect(lazy.scroll.isFollowing, isTrue);
          lazy.built.clear();
          await t.pump(const Duration(seconds: 10));
          expect(lazy.built, isEmpty);
        },
      );
    }

    for (final tiny in [
      const Size(0, 0),
      const Size(0, 1),
      const Size(1, 0),
      const Size(1, 1),
    ]) {
      testWidgets('empty room recovers to exact Home and End from $tiny', (
        t,
      ) async {
        final list = _List();
        addTearDown(list.dispose);
        await t.pumpWidget(list.widget, size: tiny);
        await t.resize(const Size(80, 24));
        await t.press('home');
        expect(list.scroll.offset, 0);
        expect(t.screen.text, contains('1 界🙂é'));
        await t.press('end');
        expect(list.scroll.rowsBelow, 0);
        expect(list.scroll.isFollowing, isTrue);
        expect(list.scroll.lastVisible, 1999);
      });
    }

    for (final vertical in [true, false]) {
      testWidgets(
        'unbounded ${vertical ? 'height' : 'width'} rejects the list',
        (t) async {
          final list = _List();
          addTearDown(list.dispose);
          await expectLater(
            t.pumpWidget(
              vertical
                  ? Column(children: [list.widget])
                  : Row(children: [list.widget]),
            ),
            throwsA(isA<StateError>()),
          );
        },
      );
    }
  });
}
