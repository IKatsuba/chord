import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/src/text/selection_layout.dart' show debugResetShapes;
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import 'selection_test.dart' show drag, pointer;

SelectionSource _reply(String text, {SelectionSource? previous}) =>
    SelectionSource.markdown(
      id: 'reply',
      revision: Object(),
      text: text,
      previous: previous,
      growing: true,
      copyCodeBlocks: true,
      runCodeBlockLanguages: const {'sh'},
    );

Widget _view(
  SelectionController selection,
  SelectionSource source,
  ThemeData theme,
  bool open,
  List<String> copied,
  List<String> ran,
) => Theme(
  data: theme,
  child: SelectionArea(
    controller: selection,
    selectionStyle: Style.inverse,
    child: Column(
      children: [
        Fold(
          title: 'reply',
          open: open,
          child: Markdown.fromSelectionSource(
            source,
            onCopyCodeBlock: (block) => copied.add(block.text),
            onRunCodeBlock: (block) => ran.add(block.text),
          ),
        ),
      ],
    ),
  ),
);

Offset _cell(WidgetTester t, String needle) {
  final y = t.screen.lines.indexWhere((line) => line.contains(needle));
  expect(y, greaterThanOrEqualTo(0), reason: t.screen.text);
  final x = cellWidth(t.screen.lines[y].split(needle).first);
  return Offset(x, y);
}

Future<void> _click(WidgetTester t, Offset at) async {
  await t.mouse(pointer(MouseEventKind.press, at.x, at.y));
  await t.mouse(pointer(MouseEventKind.release, at.x, at.y));
}

void main() {
  group('tester CHD-657: cached widget selection and code hit lifecycle', () {
    setUp(() {
      debugResetShapes(clock: () => 0);
      addTearDown(debugResetShapes);
    });
    for (final initial in [const Size(80, 24), const Size(120, 40)]) {
      testWidgets(
        'stream resize theme fold and middle edits match a fresh widget $initial',
        (t) async {
          final selection = SelectionController();
          final copied = <String>[], ran = <String>[];
          final dark = ThemeData.dark(), light = ThemeData.light();
          final changed = ValueNotifier(0);
          var theme = dark;
          var open = true;
          Offset? oldCopy;
          var source = _reply(
            'anchor 界🙂é\n\nmiddle\n\n```sh\necho first\n```',
          );
          await t.pumpWidget(
            ListenableBuilder(
              listenable: changed,
              builder: (_) =>
                  _view(selection, source, theme, open, copied, ran),
            ),
            size: initial,
          );
          for (var frame = 0; frame < 8; frame++) {
            final text =
                'anchor 界🙂é\n\n${frame < 4 ? 'middle' : 'edited **middle**\n\nextra paragraph'}'
                '\n\n```sh\necho first\n${List.filled(frame, 'echo 界🙂é').join('\n')}\n```';
            source = _reply(text, previous: source);
            final size = frame.isEven
                ? initial
                : (initial.width == 80
                      ? const Size(120, 40)
                      : const Size(80, 24));
            theme = frame % 3 == 0 ? light : dark;
            open = frame != 3;
            selection.clear();
            changed.value++;
            if (frame == 4) {
              await t.resize(Size.zero);
              await t.resize(const Size(1, 1));
            }
            await t.resize(size);
            final fresh = WidgetTester();
            final other = SelectionController();
            try {
              await fresh.pumpWidget(
                _view(other, _reply(text), theme, open, [], []),
                size: size,
              );
              expect(
                t.screen.lines,
                fresh.screen.lines,
                reason: 'frame $frame',
              );
              for (var y = 0; y < size.height; y++) {
                for (var x = 0; x < size.width; x++) {
                  expect(
                    t.screen.styleAt(x, y),
                    fresh.screen.styleAt(x, y),
                    reason: 'frame $frame at $x,$y',
                  );
                }
              }
              if (!open) {
                expect(selection.visibleCodeBlocks(), isEmpty);
                continue;
              }
              final start = _cell(t, 'anchor');
              await drag(t, start, Offset(start.x + 5, start.y));
              final freshStart = _cell(fresh, 'anchor');
              await drag(
                fresh,
                freshStart,
                Offset(freshStart.x + 5, freshStart.y),
              );
              expect(selection.snapshot()!.text, 'anchor');
              expect(selection.snapshot()!.text, other.snapshot()!.text);
              selection.clear();
              await t.pump();
              final copyAt = _cell(t, '[copy]');
              if (oldCopy != null && oldCopy != copyAt) {
                final before = copied.length;
                await _click(t, oldCopy);
                expect(
                  copied.length,
                  before,
                  reason: 'previous header cannot retain its hit target',
                );
              }
              await _click(t, copyAt);
              expect(copied.last, source.codeBlocks.single.text);
              await _click(t, _cell(t, '[run]'));
              expect(ran.last, source.codeBlocks.single.text);
              expect(copied.length, ran.length);
              oldCopy = copyAt;
            } finally {
              fresh.dispose();
              other.dispose();
            }
          }
          await t.pumpWidget(const SizedBox(), size: initial);
          expect(selection.snapshot(), isNull);
          expect(selection.visibleCodeBlocks(), isEmpty);
          selection.dispose();
          changed.dispose();
        },
      );

      testWidgets(
        'held Markdown selection keeps its text while history grows and scrolls $initial',
        (t) async {
          final selection = SelectionController();
          final scroll = ScrollController();
          final changed = ValueNotifier(0);
          final sources = [
            for (var i = 0; i < 8; i++)
              SelectionSource.markdown(id: i, revision: 0, text: 'row$i 界🙂é'),
          ];
          await t.pumpWidget(
            ListenableBuilder(
              listenable: changed,
              builder: (_) => SelectionArea(
                controller: selection,
                selectionStyle: Style.inverse,
                onSelectionChanged: (value) {
                  if (value.phase == SelectionPhase.changing) {
                    scroll.hold();
                  } else {
                    scroll.release();
                  }
                },
                child: Column(
                  children: [
                    SizedBox(
                      height: 3,
                      child: ListView.builder(
                        controller: scroll,
                        itemCount: sources.length,
                        itemVersion: (i) => sources[i].revision,
                        selectionDelegate: SelectionChildDelegate(
                          itemCount: sources.length,
                          idAt: (i) => sources[i].id,
                          indexOfId: (id) =>
                              id is int && id < sources.length ? id : null,
                          sourceAt: (i) => sources[i],
                        ),
                        itemBuilder: (_, i) =>
                            Markdown.fromSelectionSource(sources[i]),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            size: initial,
          );
          await t.mouse(pointer(MouseEventKind.press, 0, 0));
          await t.mouse(pointer(MouseEventKind.move, 3, 0));
          expect(selection.snapshot()!.text, 'row0');
          expect(scroll.state.held, isTrue);
          for (var i = 0; i < 12; i++) {
            final last = sources.last;
            sources[sources.length - 1] = SelectionSource.markdown(
              id: last.id,
              revision: i + 1,
              text: 'tail $i\n\nstreaming 界🙂é',
              previous: last,
            );
            sources.add(
              SelectionSource.markdown(
                id: sources.length,
                revision: 0,
                text: 'new $i',
              ),
            );
            changed.value++;
            await t.pump();
            expect(selection.snapshot()!.text, 'row0');
            expect(scroll.offset, 0);
            expect(scroll.state.held, isTrue);
          }
          scroll.lineDown();
          await t.pump();
          final heldText = selection.snapshot()!.text;
          expect(heldText, startsWith('row0'));
          expect(heldText, contains('row1'));
          expect(scroll.state.held, isTrue);
          // Finalized logical copy must survive scrolling the selected row out.
          await t.mouse(pointer(MouseEventKind.release, 3, 0));
          expect(scroll.state.held, isFalse);
          scroll.toBottom();
          await t.pump();
          expect(selection.snapshot()!.text, heldText);
          expect(t.screen.text, isNot(contains('row0')));
          scroll.toTop();
          await t.pump();
          expect(selection.snapshot()!.text, heldText);
          await t.pumpWidget(const SizedBox(), size: initial);
          expect(selection.snapshot(), isNull);
          scroll.dispose();
          selection.dispose();
          changed.dispose();
        },
      );
    }
  });
}
