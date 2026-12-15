import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/src/text/selection_layout.dart';
import 'package:test/test.dart';

const _text =
    '## 界🙂e\u0301\n\nleft **bold**\n\n'
    '> quoted \x1b[31mred\x1b[0m\n>\n> - nested\n\n'
    '```sh\nprintf "界🙂é"\n```\n\nlast paragraph';

SelectionSource _source(
  String text, {
  SelectionSource? previous,
  bool copy = true,
  bool run = true,
  bool bars = true,
  bool growing = false,
}) => SelectionSource.markdown(
  id: 'reply',
  revision: Object(),
  text: text,
  previous: previous,
  copyCodeBlocks: copy,
  runCodeBlockLanguages: run ? const {'sh'} : const {},
  quoteBars: bars,
  growing: growing,
);

// Normalize opaque fragment tokens while retaining every exposed geometry,
// style and copy boundary. A fresh source must give the same projection.
Object _projection(SelectionLayout layout) {
  final names = <Object, int>{};
  int? name(Object? id) =>
      id == null ? null : names.putIfAbsent(id, () => names.length);
  return [
    layout.width,
    for (final row in layout.rows)
      [
        name(row.sourceId),
        row.start,
        row.end,
        row.hardBreak,
        row.softBreak,
        row.background,
        row.blankLane,
        for (final g in row.glyphs)
          [
            g.x,
            g.glyph.text,
            g.glyph.width,
            g.glyph.style,
            name(g.sourceId),
            g.offset,
          ],
      ],
    for (final f in layout.fragments)
      [
        name(f.id),
        f.text,
        f.ranges,
        f.separatorBefore,
        f.lineage.map(name).toList(),
        f.extract(0, f.length),
      ],
    layout.hitRects,
    layout.codeBounds.values.toList(),
    layout.codeButtons.values.toList(),
    layout.codeRunButtons.values.toList(),
    layout.selectedText,
  ];
}

Object _geometry(SelectionLayout layout) => _projection(
  SelectionLayout(
    width: layout.width,
    rows: layout.rows,
    fragments: const [],
    hitRects: layout.hitRects,
    codeBounds: layout.codeBounds,
    codeButtons: layout.codeButtons,
    codeRunButtons: layout.codeRunButtons,
  ),
);

void main() {
  group('tester CHD-657: shape cache exactness and invalidation', () {
    setUp(() {
      debugResetShapes(clock: () => 0);
      addTearDown(debugResetShapes);
    });
    test(
      'cold and warm measurement preserves draw geometry without retaining variants',
      () {
        final source = _source(_text);
        final theme = ThemeData.dark();
        for (final width in [1, 17, 80, 120]) {
          debugResetShapes(clock: () => 0);
          final measured = measureWithoutKeeping(
            () => shapeSelectionSource(source, width: width, theme: theme),
          );
          expect(debugKeptShapes, 0);
          expect(debugShapeExpiryArmed, isFalse);
          final drawn = shapeSelectionSource(
            source,
            width: width,
            theme: theme,
          );
          expect(_geometry(measured), _geometry(drawn));
          expect(
            measured.fragments.where((f) => f.text.trim().isNotEmpty),
            isEmpty,
          );
          final kept = debugKeptShapes;
          final before = debugMarkdownBlockShapes;
          expect(
            measureWithoutKeeping(
              () => shapeSelectionSource(source, width: width, theme: theme),
            ),
            same(drawn),
          );
          expect(debugMarkdownBlockShapes, before);
          for (final otherWidth in [3, 5, 9, 23, 31, 47]) {
            measureWithoutKeeping(
              () => shapeSelectionSource(
                source,
                width: otherWidth,
                theme: theme,
                base: Style.bold,
              ),
            );
          }
          expect(debugKeptShapes, kept);
          expect(
            shapeSelectionSource(source, width: width, theme: theme),
            same(drawn),
          );
          expect(
            debugShapeExpiryArmed,
            isFalse,
            reason: 'pure measurement and shaping must not arm a host timer',
          );
        }
      },
    );

    test('measurement reads do not refresh idle retention', () {
      var now = 0;
      debugResetShapes(clock: () => now);
      final source = _source(_text);
      final drawn = shapeSelectionSource(source, width: 80);
      now = 1999;
      expect(
        measureWithoutKeeping(() => shapeSelectionSource(source, width: 80)),
        same(drawn),
      );
      now = 2000;
      shapeSelectionSource(_source('expiry trigger'), width: 80);
      final before = debugMarkdownBlockShapes;
      final rebuilt = shapeSelectionSource(source, width: 80);
      expect(rebuilt, isNot(same(drawn)));
      expect(debugMarkdownBlockShapes, greaterThan(before));
      expect(_projection(rebuilt), _projection(drawn));
    });

    test('nested failed measurement restores normal shape retention', () {
      expect(
        () => measureWithoutKeeping(
          () => measureWithoutKeeping(() {
            shapeSelectionSource(_source(_text), width: 80);
            throw StateError('failed measurement');
          }),
        ),
        throwsStateError,
      );
      expect(debugKeptShapes, 0);
      shapeSelectionSource(_source(_text), width: 80);
      expect(debugKeptShapes, greaterThan(0));
    });
    test('evicted widths and palettes still reproduce a fresh shape', () {
      final source = _source(_text);
      final themes = [ThemeData.dark(), ThemeData.light(), ThemeData.plain()];
      for (var pass = 0; pass < 2; pass++) {
        for (var i = 0; i < 9; i++) {
          final width = [1, 7, 17, 40, 80, 120, 30, 50, 60][i];
          final theme = themes[i % themes.length];
          final before = debugMarkdownBlockShapes;
          final shape = shapeSelectionSource(
            source,
            width: width,
            theme: theme,
          );
          expect(debugMarkdownBlockShapes, greaterThan(before));
          expect(
            _projection(shape),
            _projection(
              shapeSelectionSource(_source(_text), width: width, theme: theme),
            ),
          );
          final after = debugMarkdownBlockShapes;
          expect(
            shapeSelectionSource(source, width: width, theme: theme),
            same(shape),
          );
          expect(debugMarkdownBlockShapes, after);
        }
      }
    });

    test('geometry flags and base style cannot reuse a stale block', () {
      final theme = ThemeData.dark();
      SelectionSource? previous;
      for (final config in [
        (true, true, true, false),
        (false, true, true, false),
        (true, false, true, false),
        (true, true, false, false),
        (true, true, true, true),
        (true, true, true, false),
      ]) {
        // The last code block changes growing presentation without changing text.
        const text = '> quote\n\n```sh\nprintf "界"\n```';
        final source = _source(
          text,
          previous: previous,
          copy: config.$1,
          run: config.$2,
          bars: config.$3,
          growing: config.$4,
        );
        final before = debugMarkdownBlockShapes;
        final shape = shapeSelectionSource(source, width: 80, theme: theme);
        expect(debugMarkdownBlockShapes, greaterThan(before));
        expect(
          _projection(shape),
          _projection(
            shapeSelectionSource(
              _source(
                text,
                copy: config.$1,
                run: config.$2,
                bars: config.$3,
                growing: config.$4,
              ),
              width: 80,
              theme: theme,
            ),
          ),
        );
        expect(shape.codeButtons.isNotEmpty, config.$1);
        expect(shape.codeRunButtons.isNotEmpty, config.$2);
        for (final base in [
          Style.bold,
          Style.underline,
          const Style(inverse: true),
        ]) {
          final beforeBase = debugMarkdownBlockShapes;
          final styled = shapeSelectionSource(
            source,
            width: 80,
            theme: theme,
            base: base,
          );
          expect(debugMarkdownBlockShapes, greaterThan(beforeBase));
          expect(
            _projection(styled),
            _projection(
              shapeSelectionSource(
                _source(
                  text,
                  copy: config.$1,
                  run: config.$2,
                  bars: config.$3,
                  growing: config.$4,
                ),
                width: 80,
                theme: theme,
                base: base,
              ),
            ),
          );
        }
        previous = source;
      }
    });

    test(
      'stream, middle edit and group insets match fresh copy projections',
      () {
        final theme = ThemeData.dark();
        var source = _source(_text);
        for (final text in [
          '$_text\n\nnew',
          '$_text\n\nnew é🙂',
          _text.replaceFirst(
            'left **bold**',
            'middle replacement\n\nextra block',
          ),
          _text.replaceFirst('nested', 'changed nested 界'),
        ]) {
          source = _source(text, previous: source, growing: true);
          for (final width in [0, 1, 17, 80, 120]) {
            for (final inset in [0, 2, 5, 1, 0]) {
              SelectionSource group(SelectionSource child) =>
                  SelectionSource.group(
                    id: 'group',
                    revision: Object(),
                    children: [
                      SelectionSourceChild(
                        source: child,
                        insetLeft: inset,
                        insetRight: inset,
                        separatorBefore: '\n\n',
                      ),
                    ],
                  );
              final actual = shapeSelectionSource(
                group(source),
                width: width,
                theme: theme,
              );
              final expected = shapeSelectionSource(
                group(_source(text, growing: true)),
                width: width,
                theme: theme,
              );
              expect(
                _projection(actual),
                _projection(expected),
                reason: 'width $width, inset $inset',
              );
            }
          }
        }
      },
    );

    test('different group insets reshape the child at its effective width', () {
      final child = _source(_text);
      final theme = ThemeData.dark();
      for (final inset in [0, 2, 5, 9, 13, 17]) {
        SelectionSource group(SelectionSource source) => SelectionSource.group(
          id: 'group',
          revision: inset,
          children: [
            SelectionSourceChild(
              source: source,
              insetLeft: inset,
              insetRight: 1,
            ),
          ],
        );
        final before = debugMarkdownBlockShapes;
        final actual = shapeSelectionSource(
          group(child),
          width: 80,
          theme: theme,
        );
        expect(debugMarkdownBlockShapes, greaterThan(before));
        expect(
          _projection(actual),
          _projection(
            shapeSelectionSource(
              group(_source(_text)),
              width: 80,
              theme: theme,
            ),
          ),
        );
      }
    });

    test('a thousand unpainted revisions preserve the final copy and rows', () {
      var source = _source(_text);
      shapeSelectionSource(source, width: 80);
      for (var i = 0; i < 1000; i++) {
        source = _source(
          '$_text\n\nupdate $i 界🙂é',
          previous: source,
          growing: true,
        );
      }
      expect(
        _projection(shapeSelectionSource(source, width: 80)),
        _projection(
          shapeSelectionSource(
            _source('$_text\n\nupdate 999 界🙂é', growing: true),
            width: 80,
          ),
        ),
      );
    });

    for (final age in [1999, 2000, 2001]) {
      test(
        'idle shapes expire at the exact boundary $age without mutating copies',
        () {
          var now = 0;
          debugResetShapes(clock: () => now);
          final source = _source(_text);
          final theme = ThemeData.dark();
          final saved = shapeSelectionSource(source, width: 80, theme: theme);
          final savedProjection = _projection(saved);
          now = age;
          // Expiry is lazy: a different source triggers it before returning to
          // the idle source. The returned layout remains caller-owned and valid.
          shapeSelectionSource(_source('next source'), width: 80, theme: theme);
          final before = debugMarkdownBlockShapes;
          final returned = shapeSelectionSource(
            source,
            width: 80,
            theme: theme,
          );
          if (age < 2000) {
            expect(returned, same(saved));
            expect(debugMarkdownBlockShapes, before);
          } else {
            expect(returned, isNot(same(saved)));
            expect(debugMarkdownBlockShapes, greaterThan(before));
          }
          expect(_projection(saved), savedProjection);
          expect(_projection(returned), savedProjection);
        },
      );
    }

    test(
      'reset and backwards clocks release cached variants without changing held layouts',
      () {
        var now = 1000000;
        debugResetShapes(clock: () => now);
        final source = _source(_text);
        final held = shapeSelectionSource(source, width: 80);
        final projection = _projection(held);
        for (final width in [120, 40, 30, 20]) {
          shapeSelectionSource(source, width: width);
        }
        expect(debugKeptShapes, greaterThan(0));
        now = 0;
        debugResetShapes(clock: () => now, keep: true);
        shapeSelectionSource(_source('trigger'), width: 80);
        final before = debugMarkdownBlockShapes;
        final afterBackwards = shapeSelectionSource(source, width: 80);
        expect(debugMarkdownBlockShapes, greaterThan(before));
        expect(_projection(afterBackwards), projection);
        debugResetShapes();
        expect(debugKeptShapes, 0);
        expect(_projection(held), projection);
        final afterReset = shapeSelectionSource(source, width: 80);
        expect(afterReset, isNot(same(afterBackwards)));
        expect(_projection(afterReset), projection);
      },
    );
  });
}
