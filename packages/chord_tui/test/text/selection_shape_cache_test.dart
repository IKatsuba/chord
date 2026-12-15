// A streamed Markdown source re-shapes only the blocks that changed, and a
// shape asked again for one source is the one already made; each shape is
// what a fresh source of the same text gives (CHD-657).
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/src/text/selection_layout.dart';
import 'package:test/test.dart';

String _reply(int blocks) {
  final out = StringBuffer();
  for (var n = 0; n < blocks; n++) {
    out.write(switch (n % 4) {
      0 => '## Part $n\n\n',
      1 =>
        'Paragraph $n reads `src/parse.dart` and says **why** the quote '
            'at the end of a line is dropped, long enough to wrap twice.\n\n',
      2 => '- item $n one\n- item $n two\n\n',
      _ => '```dart\nfinal token$n = scanner.next();\n```\n\n',
    });
  }
  return out.toString();
}

/// Everything a shape draws and selects, with opaque ids named by their
/// order of appearance, so a fresh source's shape compares equal.
String _dump(SelectionLayout layout) {
  final names = Map<Object, int>.identity();
  String name(Object? id) =>
      id == null ? '-' : '${names.putIfAbsent(id, () => names.length)}';
  final out = StringBuffer('width ${layout.width}\n');
  for (final row in layout.rows) {
    out.write(
      'row ${name(row.sourceId)} ${row.start}-${row.end} '
      '${row.hardBreak} ${row.softBreak} ${row.background} ${row.blankLane}:',
    );
    for (final g in row.glyphs) {
      out.write(
        ' ${g.x}|${g.glyph.text}|${g.glyph.style}|${name(g.sourceId)}|'
        '${g.offset}',
      );
    }
    out.writeln();
  }
  for (final f in layout.fragments) {
    out.writeln(
      'fragment ${name(f.id)} ${f.text} ${f.ranges} '
      '${f.separatorBefore.codeUnits} ${f.lineage.map(name).toList()}',
    );
  }
  out
    ..writeln('hits ${layout.hitRects}')
    ..writeln('code ${layout.codeBounds.values.toList()}')
    ..writeln('copy ${layout.codeButtons.values.toList()}')
    ..writeln('run ${layout.codeRunButtons.values.toList()}')
    ..writeln('text ${layout.selectedText}');
  return out.toString();
}

/// [_dump] without what selects and copies, which a measured shape leaves
/// out.
String _geometry(SelectionLayout layout) => _dump(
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

SelectionSource _fresh(String text, {bool growing = true}) =>
    SelectionSource.markdown(
      id: 'reply',
      revision: 0,
      text: text,
      growing: growing,
      copyCodeBlocks: true,
      runCodeBlockLanguages: const {'dart'},
    );

void main() {
  test('a streamed reply re-shapes only its changed blocks, as a fresh '
      'source shapes them', () {
    final theme = ThemeData.plain();
    final whole = _reply(40);
    var source = _fresh(whole.substring(0, whole.length ~/ 2));
    shapeSelectionSource(source, width: 60, theme: theme);
    for (var end = whole.length ~/ 2; end < whole.length; end += 23) {
      source = SelectionSource.markdown(
        id: 'reply',
        revision: end,
        text: whole.substring(0, end),
        growing: true,
        copyCodeBlocks: true,
        runCodeBlockLanguages: const {'dart'},
        previous: source,
      );
      final before = debugMarkdownBlockShapes;
      final shape = shapeSelectionSource(source, width: 60, theme: theme);
      // The growing block with the blocks nested in it, the one it just
      // closed and a new one it began; never the 40 blocks of the reply.
      expect(debugMarkdownBlockShapes - before, lessThanOrEqualTo(6));
      expect(
        _dump(shape),
        _dump(
          shapeSelectionSource(
            _fresh(whole.substring(0, end)),
            width: 60,
            theme: theme,
          ),
        ),
        reason: 'at $end',
      );
    }
  });

  test('a shape asked again for one source is the one made', () {
    final source = _fresh(_reply(12));
    final theme = ThemeData.plain();
    var before = debugMarkdownBlockShapes;
    final first = shapeSelectionSource(source, width: 50, theme: theme);
    final all = debugMarkdownBlockShapes - before;
    before = debugMarkdownBlockShapes;
    expect(shapeSelectionSource(source, width: 50, theme: theme), same(first));
    // The unthemed shape the selection document asks for is kept too.
    final plain = shapeSelectionSource(source, width: 50);
    expect(shapeSelectionSource(source, width: 50), same(plain));
    expect(debugMarkdownBlockShapes - before, all);
  });

  test('a new width, theme or selected code block re-shapes every block', () {
    final source = _fresh(_reply(12), growing: false);
    final theme = ThemeData.plain();
    var before = debugMarkdownBlockShapes;
    shapeSelectionSource(source, width: 50, theme: theme);
    final all = debugMarkdownBlockShapes - before;
    before = debugMarkdownBlockShapes;
    final narrow = shapeSelectionSource(source, width: 30, theme: theme);
    expect(debugMarkdownBlockShapes - before, all);
    expect(
      _dump(narrow),
      _dump(
        shapeSelectionSource(
          _fresh(_reply(12), growing: false),
          width: 30,
          theme: theme,
        ),
      ),
    );
    before = debugMarkdownBlockShapes;
    final light = ThemeData.plain(brightness: Brightness.light);
    shapeSelectionSource(source, width: 50, theme: light);
    expect(debugMarkdownBlockShapes - before, all);
    before = debugMarkdownBlockShapes;
    final picked = source.codeBlocks.first.id;
    final selected = shapeSelectionSource(
      source,
      width: 50,
      theme: theme,
      selectedCodeBlock: picked,
    );
    expect(debugMarkdownBlockShapes - before, all);
    expect(
      _dump(selected),
      isNot(_dump(shapeSelectionSource(source, width: 50, theme: theme))),
    );
  });

  test('shapes no one asked for within two seconds are dropped', () {
    addTearDown(debugResetShapes);
    var now = 1000000;
    debugResetShapes(clock: () => now);
    final theme = ThemeData.plain();
    final old = _fresh(_reply(12), growing: false);
    var before = debugMarkdownBlockShapes;
    shapeSelectionSource(old, width: 50, theme: theme);
    final all = debugMarkdownBlockShapes - before;
    now += 1999;
    shapeSelectionSource(_fresh(_reply(1)), width: 50, theme: theme);
    before = debugMarkdownBlockShapes;
    shapeSelectionSource(old, width: 50, theme: theme);
    expect(debugMarkdownBlockShapes - before, 0, reason: 'still kept');
    // Shapes for many sources over time: only the recent ones stay, so
    // memory follows what is drawn, not how much was ever shaped.
    for (var i = 0; i < 50; i++) {
      now += 500;
      shapeSelectionSource(
        _fresh(_reply(12), growing: false),
        width: 50,
        theme: theme,
      );
    }
    expect(debugKeptShapes, lessThanOrEqualTo(4 * (all + 1)));
    before = debugMarkdownBlockShapes;
    shapeSelectionSource(old, width: 50, theme: theme);
    expect(debugMarkdownBlockShapes - before, all, reason: 'dropped');
  });

  test('shapes kept under a clock that later moves back still expire', () {
    addTearDown(debugResetShapes);
    var now = 1000000;
    debugResetShapes(clock: () => now);
    final theme = ThemeData.plain();
    final ahead = _fresh(_reply(12), growing: false);
    var before = debugMarkdownBlockShapes;
    shapeSelectionSource(ahead, width: 50, theme: theme);
    final all = debugMarkdownBlockShapes - before;
    // A clock near zero, as the real one is after a test's fake one, with
    // the shapes kept under the fake one left in place.
    now = 0;
    debugResetShapes(clock: () => now, keep: true);
    final behind = _fresh(_reply(12), growing: false);
    shapeSelectionSource(behind, width: 50, theme: theme);
    expect(debugKeptShapes, lessThanOrEqualTo(all + 1), reason: 'only behind');
    now = 1999;
    before = debugMarkdownBlockShapes;
    shapeSelectionSource(behind, width: 50, theme: theme);
    expect(debugMarkdownBlockShapes - before, 0, reason: 'behind is kept');
    now = 4000;
    shapeSelectionSource(_fresh(_reply(1)), width: 50, theme: theme);
    before = debugMarkdownBlockShapes;
    shapeSelectionSource(behind, width: 50, theme: theme);
    expect(debugMarkdownBlockShapes - before, all, reason: 'behind expired');
  });

  test('shapes made to measure are not kept, and have the rows drawn', () {
    addTearDown(debugResetShapes);
    debugResetShapes();
    final theme = ThemeData.plain();
    final source = _fresh(_reply(12), growing: false);
    final measured = measureWithoutKeeping(
      () => shapeSelectionSource(source, width: 50, theme: theme),
    );
    expect(debugKeptShapes, 0);
    final drawn = shapeSelectionSource(source, width: 50, theme: theme);
    expect(debugKeptShapes, greaterThan(0));
    // The same rows, without the fragments only selection reads (CHD-665).
    expect(_geometry(measured), _geometry(drawn));
    expect(measured.fragments.where((f) => f.text.trim().isNotEmpty), isEmpty);
    // What is kept is still used while measuring.
    final before = debugMarkdownBlockShapes;
    expect(
      measureWithoutKeeping(
        () => shapeSelectionSource(source, width: 50, theme: theme),
      ),
      same(drawn),
    );
    expect(debugMarkdownBlockShapes - before, 0);
  });

  test('a long transcript measured once keeps what it draws, and nothing '
      'once it idles past expiry', () async {
    addTearDown(debugResetShapes);
    debugResetShapes();
    // 240 replies of three rows each; 24 rows show at most nine of them.
    final replies = [
      for (var i = 0; i < 240; i++)
        SelectionSource.markdown(
          id: i,
          revision: 0,
          text: '## Reply $i\n\nParagraph $i of the transcript.',
        ),
    ];
    final one = AppHost(Markdown.fromSelectionSource(replies.first));
    addTearDown(one.dispose);
    one.drawFrame(const Size(80, 24));
    final each = debugKeptShapes;
    expect(each, greaterThan(0));
    one.dispose();
    debugResetShapes();
    // No item heights are given, so the list measures every reply out of
    // sight in its first frame, as chord's transcript does when a turn
    // ends; the shapes it keeps are those of the replies it draws.
    final host = AppHost(
      ListView.builder(
        itemCount: replies.length,
        itemBuilder: (context, i) => Markdown.fromSelectionSource(replies[i]),
      ),
    );
    addTearDown(host.dispose);
    final screen = host.drawFrame(const Size(80, 24));
    expect(screen.lines.first, contains('Reply 0'));
    expect(debugKeptShapes, inInclusiveRange(1, 10 * each));
    // Idle: nothing is drawn or shaped again, and what is kept goes.
    await Future<void>.delayed(const Duration(milliseconds: 2100));
    expect(debugKeptShapes, 0);
  });

  test('one host disposed leaves the shapes of another idle host to '
      'expire, and the last disposal leaves no timer', () async {
    addTearDown(debugResetShapes);
    debugResetShapes();
    final idle = AppHost(
      Markdown.fromSelectionSource(
        SelectionSource.markdown(id: 'idle', revision: 0, text: _reply(4)),
      ),
    );
    addTearDown(idle.dispose);
    final other = AppHost(const SizedBox());
    addTearDown(other.dispose);
    idle.drawFrame(const Size(80, 24));
    other.drawFrame(const Size(80, 24));
    expect(debugKeptShapes, greaterThan(0));
    other.dispose();
    expect(debugShapeExpiryArmed, isTrue);
    await Future<void>.delayed(const Duration(milliseconds: 2100));
    expect(debugKeptShapes, 0);
    // Drawn again at a new width, then the last host goes: nothing is
    // left armed.
    idle.drawFrame(const Size(60, 24));
    expect(debugShapeExpiryArmed, isTrue);
    idle.dispose();
    expect(debugShapeExpiryArmed, isFalse);
  });

  test('a host that fails to mount or is disposed twice does not disarm '
      'the timer another live host needs', () {
    addTearDown(debugResetShapes);
    debugResetShapes();
    final live = AppHost(
      Markdown.fromSelectionSource(
        SelectionSource.markdown(id: 'live', revision: 0, text: _reply(4)),
      ),
    );
    addTearDown(live.dispose);
    live.drawFrame(const Size(80, 24));
    expect(debugShapeExpiryArmed, isTrue);
    expect(() => AppHost(const _Throws()), throwsStateError);
    expect(debugShapeExpiryArmed, isTrue);
    final twice = AppHost(const SizedBox());
    addTearDown(twice.dispose);
    twice
      ..dispose()
      ..dispose();
    expect(debugShapeExpiryArmed, isTrue);
    live.dispose();
    expect(debugShapeExpiryArmed, isFalse);
  });

  test('a reset drops every kept shape', () {
    addTearDown(debugResetShapes);
    final source = _fresh(_reply(4), growing: false);
    shapeSelectionSource(source, width: 50);
    expect(debugKeptShapes, greaterThan(0));
    debugResetShapes();
    expect(debugKeptShapes, 0);
    final before = debugMarkdownBlockShapes;
    shapeSelectionSource(source, width: 50);
    expect(debugMarkdownBlockShapes - before, greaterThan(0));
  });
}

/// A widget with no element, so an app host made of it fails to mount.
class _Throws extends StatelessWidget {
  const _Throws();
  @override
  StatelessElement createElement() => throw StateError('no element');
  @override
  Widget build(BuildContext context) => const SizedBox();
}
