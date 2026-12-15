import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/src/text/selection_layout.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

String _text(int i) =>
    '## Reply $i 界🙂é\n\n'
    '> Quote $i\n\n```sh\necho $i\n```';

Widget _markdown(SelectionSource source) =>
    Markdown.fromSelectionSource(source, onCopyCodeBlock: (_) {});

Future<void> _idleExpiry() async {
  final elapsed = Stopwatch()..start();
  // Deliberately do not pump: that would refresh the shapes being tested.
  while (debugKeptShapes != 0) {
    if (elapsed.elapsed > const Duration(seconds: 5)) {
      fail('Idle transcript shapes did not expire without another frame');
    }
    await Future<void>.delayed(const Duration(milliseconds: 10));
  }
  expect(debugShapeExpiryArmed, isFalse);
}

void main() {
  group('tester CHD-657: measurement and idle host cache lifetime', () {
    setUp(() {
      debugResetShapes(clock: () => 0);
      addTearDown(debugResetShapes);
    });
    for (final exact in [false, true]) {
      for (final size in [const Size(80, 24), const Size(120, 40)]) {
        testWidgets(
          '1000 off-screen turn-end revisions retain only visible shapes, exact=$exact $size',
          (t) async {
            final scroll = ScrollController();
            final selection = SelectionController();
            final changed = ValueNotifier(0);
            addTearDown(scroll.dispose);
            addTearDown(selection.dispose);
            addTearDown(changed.dispose);
            var sources = [
              for (var i = 0; i < 1000; i++)
                SelectionSource.markdown(
                  id: i,
                  revision: 0,
                  text: _text(i),
                  growing: true,
                  copyCodeBlocks: true,
                ),
            ];
            final visited = <int>{};
            final theme = ThemeData.dark();
            final probe = WidgetTester();
            try {
              await probe.pumpWidget(
                Theme(data: theme, child: _markdown(sources.first)),
                size: size,
              );
              expect(debugKeptShapes, greaterThan(0));
            } finally {
              probe.dispose();
            }
            final each = debugKeptShapes;
            debugResetShapes(clock: () => 0);
            await t.pumpWidget(
              ListenableBuilder(
                listenable: changed,
                builder: (_) => Theme(
                  data: theme,
                  child: SelectionArea(
                    controller: selection,
                    selectionStyle: Style.inverse,
                    child: ListView.builder(
                      controller: scroll,
                      itemCount: sources.length,
                      itemVersion: (i) => sources[i].revision,
                      itemExtentVersion: changed.value,
                      itemExtentBuilder: exact
                          ? (i, width) {
                              visited.add(i);
                              return Markdown.heightOf(sources[i], width);
                            }
                          : null,
                      selectionDelegate: SelectionChildDelegate(
                        itemCount: sources.length,
                        idAt: (i) => sources[i].id,
                        indexOfId: (id) =>
                            id is int && id >= 0 && id < sources.length
                            ? id
                            : null,
                        sourceAt: (i) => sources[i],
                      ),
                      itemBuilder: (_, i) {
                        if (!exact) visited.add(i);
                        return _markdown(sources[i]);
                      },
                    ),
                  ),
                ),
              ),
              size: size,
            );

            void check() {
              expect(
                visited.length,
                exact ? sources.length : inInclusiveRange(1, 2 * size.height),
                reason: exact
                    ? 'exact heights project all items'
                    : 'lazy heights measure only the view and its margin',
              );
              final before = debugKeptShapes;
              final total = measureWithoutKeeping(
                () => sources.fold<int>(
                  0,
                  (rows, source) =>
                      rows + Markdown.heightOf(source, size.width),
                ),
              );
              expect(scroll.contentRows, total);
              expect(
                debugKeptShapes,
                lessThanOrEqualTo(before),
                reason:
                    'measurement adds no retention; obsolete weak owners may be collected',
              );
              expect(
                debugKeptShapes,
                inInclusiveRange(1, each * (size.height + 3)),
                reason:
                    'retention must follow the viewport, not 1000 measured items',
              );
              expect(debugShapeExpiryArmed, isTrue);
            }

            check();
            final beforeText = t.screen.text;
            visited.clear();
            sources = [
              for (var i = 0; i < sources.length; i++)
                SelectionSource.markdown(
                  id: i,
                  revision: 1,
                  text: '${_text(i)}\n\nTurn ended $i',
                  previous: sources[i],
                  copyCodeBlocks: true,
                ),
            ];
            changed.value++;
            await t.pump();
            check();
            expect(t.screen.text, isNot(beforeText));
            final finalText = t.screen.text;
            await _idleExpiry();
            expect(t.screen.text, finalText);
            expect(
              sources.length,
              1000,
            ); // Keep the transcript alive past expiry.
            expect(sources.last.id, 999);
            expect(
              measureWithoutKeeping(
                () => Markdown.heightOf(sources.last, size.width),
              ),
              greaterThan(0),
            );
            expect(debugKeptShapes, 0);
            expect(debugShapeExpiryArmed, isFalse);
          },
        );
      }
    }

    testWidgets(
      'disposing two other hosts leaves idle expiry alive until the final host goes',
      (first) async {
        final second = WidgetTester(), third = WidgetTester();
        addTearDown(second.dispose);
        addTearDown(third.dispose);
        final source = SelectionSource.markdown(
          id: 'live',
          revision: 0,
          text: _text(1),
          copyCodeBlocks: true,
        );
        await first.pumpWidget(_markdown(source));
        await second.pumpWidget(
          _markdown(
            SelectionSource.markdown(
              id: 'other',
              revision: 0,
              text: _text(2),
              copyCodeBlocks: true,
            ),
          ),
        );
        await third.pumpWidget(const SizedBox());
        expect(debugShapeExpiryArmed, isTrue);
        second.dispose();
        second.dispose();
        third.dispose();
        expect(
          debugShapeExpiryArmed,
          isTrue,
          reason: 'the first idle host still owns expiry',
        );
        await _idleExpiry();
        expect(source.id, 'live');
        // A clean frame can reuse its render layout without shaping. Change
        // geometry to populate the cache and arm expiry again before disposal.
        await first.resize(const Size(79, 24));
        expect(debugKeptShapes, greaterThan(0));
        expect(debugShapeExpiryArmed, isTrue);
        first.dispose();
        expect(debugShapeExpiryArmed, isFalse);
      },
    );
  });
}
