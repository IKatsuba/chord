// CHD-641 (Q447): the JSX tag check patched to read the end of a text as
// no next character, and plain lines for any other throw from the package.
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/src/text/highlight.dart' show highlightWhole;
import 'package:highlighting/languages/all.dart' as hl;
import 'package:test/test.dart';

final _tones = ThemeData.dark().code!.terminal;

/// Each line's runs as (text, style), joined runs of one style.
List<List<(String, Style?)>> _runs(List<TextSpan> lines) => [
  for (final line in lines)
    [
      if (line.text.isNotEmpty) (line.text, line.style),
      for (final child in line.children) (child.text, child.style),
    ],
];

String _text(List<TextSpan> lines) =>
    lines.map((line) => line.toPlainText()).join('\n');

void main() {
  group('a JSX tag name at the end keeps the colours around it', () {
    // highlight.js 11.8.0 gives `(<a` no colour of its own, so the colours
    // that must survive are the line before it.
    const source = 'const n = 1\n(<a';
    final expected = [
      [('const', _tones.keyword), (' n = ', null), ('1', _tones.number)],
      [('(<a', null)],
    ];

    for (final language in ['javascript', 'typescript']) {
      test('whole, as $language', () {
        expect(_runs(highlightWhole(source, language, _tones)), expected);
      });
    }

    for (final language in ['jsx', 'tsx']) {
      test('growing, as $language', () {
        expect(
          _runs(highlightLines(source, language, _tones, growing: true)),
          expected,
        );
      });
    }

    test('with a closing tag later, the tag is coloured as before', () {
      final lines = highlightLines('(<a>x</a>)', 'jsx', _tones);
      expect(
        _runs(lines).single.where((run) => run.$1 == 'a').map((r) => r.$2),
        everyElement(isNotNull),
      );
    });
  });

  group('a package throw the patch does not cover', () {
    // JSON's key mode: no real grammar but the patched one is known to
    // throw, so a key's callback is made to, through the package's own
    // public field, and put back after.
    late int calls;
    // Which texts the callback throws on: every one unless a test says.
    late bool Function(String input) throwsOn;
    setUp(() {
      calls = 0;
      throwsOn = (_) => true;
      final key = hl.builtinLanguages['json']!.contains!.first;
      final before = key.onBegin;
      key.onBegin = (match, _) {
        if (!throwsOn(match.input)) return;
        calls++;
        throw StateError('a grammar callback failed');
      };
      addTearDown(() => key.onBegin = before);
    });

    test('gives plain lines, tried once however often drawn', () {
      const source = '{\n  "zqx": 1\n}';
      final lines = highlightLines(source, 'json', _tones);
      expect(_text(lines), source);
      expect(
        _runs(lines).expand((l) => l).map((r) => r.$2),
        everyElement(isNull),
      );
      expect(calls, 1);
      expect(highlightLines(source, 'json', _tones), same(lines));
      expect(calls, 1);
    });

    test('gives plain lines while growing, tried once per text', () {
      const source = '{\n  "qzx": 1';
      final lines = highlightLines(source, 'json', _tones, growing: true);
      expect(_text(lines), source);
      expect(
        _runs(lines).expand((l) => l).map((r) => r.$2),
        everyElement(isNull),
      );
      final tried = calls;
      expect(tried, greaterThan(0));
      expect(
        _text(highlightLines(source, 'json', _tones, growing: true)),
        source,
      );
      expect(calls, tried);
    });

    test('resuming that throws on a text the whole takes gives the whole, '
        'tried once per text', () {
      // The growing text's last line, resumed alone, throws; the whole
      // text, from its opening brace, does not.
      throwsOn = (input) => !input.startsWith('{');
      const source = '{\n  "kqz": 1';
      final lines = highlightLines(source, 'json', _tones, growing: true);
      expect(calls, 1);
      expect(_runs(lines), _runs(highlightWhole(source, 'json', _tones)));
      expect(
        _runs(lines)[1].where((run) => run.$1.contains('kqz')).single.$2,
        isNotNull,
      );
      expect(highlightLines(source, 'json', _tones, growing: true), lines);
      expect(calls, 1);
    });
  });
}
