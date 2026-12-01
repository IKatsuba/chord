import 'package:chord_tui/chord_tui.dart';
import 'package:highlighting/languages/all.dart' as grammars;
import 'package:test/test.dart';

String _text(List<TextSpan> lines) =>
    lines.map((line) => line.toPlainText()).join('\n');

Iterable<(String, Style)> _runs(List<TextSpan> lines) =>
    lines.expand((line) => line.flatten());

bool _colored(List<TextSpan> lines) =>
    _runs(lines).any((run) => run.$2 != Style.plain);

Tones _tones(int color) => Tones(
  keyword: Style(fg: IndexedColor(color)),
  string: Style(fg: IndexedColor(color + 1)),
  number: Style(fg: IndexedColor(color + 2)),
  name: Style(fg: IndexedColor(color + 3)),
);

void main() {
  group('tester CHD-641: EOF handling preserves healthy colors', () {
    for (final language in [
      'javascript',
      'typescript',
      'js',
      'jsx',
      'mjs',
      'cjs',
      'ts',
      'tsx',
      'mts',
      'cts',
    ]) {
      test('$language retains tokens before an incomplete JSX tag', () {
        const source = 'const before = 7;\n(<Tag';
        for (final tones in [
          ThemeData.dark().code!.terminal,
          ThemeData.light().code!.terminal,
        ]) {
          final lines = highlightLines(source, language, tones);
          expect(_text(lines), source);
          expect(
            _runs(lines).where((run) => run.$1 == 'const').single.$2,
            tones.keyword,
          );
          expect(
            _runs(lines).where((run) => run.$1 == '7').single.$2,
            tones.number,
          );
        }
      });
    }

    for (final language in ['html', 'xml', 'svg', 'erb', 'hbs', 'handlebars']) {
      test('$language retains colored JavaScript around the EOF tag', () {
        const source = '<script>const before = 7;\n(<Tag</script>';
        final tones = ThemeData.dark().code!.terminal;
        final lines = highlightLines(source, language, tones);
        expect(_text(lines), source);
        expect(
          _runs(lines).where((run) => run.$1 == 'const').single.$2,
          tones.keyword,
        );
        expect(
          _runs(lines).where((run) => run.$1 == '7').single.$2,
          tones.number,
        );
      });
    }
  });

  group('tester CHD-641: failure memory and recovery', () {
    test(
      'a continuation-only throw is not retried on a thousand unchanged frames',
      () {
        final mode = grammars.builtinLanguages['json']!.contains!.first;
        final original = mode.onBegin;
        addTearDown(() => mode.onBegin = original);
        var failures = 0;
        mode.onBegin = (match, response) {
          if (!match.input.startsWith('{')) {
            failures++;
            throw StateError('tester continuation failure');
          }
          original?.call(match, response);
        };
        const source = '{\n"continuation641": 1';
        final tones = _tones(151);
        final first = highlightLines(source, 'json', tones, growing: true);
        expect(_text(first), source);
        expect(_colored(first), isTrue);
        expect(failures, 1);
        for (var frame = 0; frame < 1000; frame++) {
          expect(
            highlightLines(source, 'json', tones, growing: true),
            same(first),
          );
        }
        expect(failures, 1);
      },
    );

    test('growth and different tones recover from a cached plain fallback', () {
      final mode = grammars.builtinLanguages['json']!.contains!.first;
      final original = mode.onBegin;
      addTearDown(() => mode.onBegin = original);
      var broken = true;
      var failures = 0;
      mode.onBegin = (match, response) {
        if (broken && match.input.contains('recovery641')) {
          failures++;
          throw StateError('tester package failure');
        }
        original?.call(match, response);
      };
      const source = '{\n"recovery641": 1';
      final tones = _tones(161);
      final first = highlightLines(source, 'json', tones, growing: true);
      expect(_text(first), source);
      expect(_colored(first), isFalse);
      final attempts = failures;
      expect(attempts, greaterThan(0));
      broken = false;
      expect(highlightLines(source, 'json', tones, growing: true), same(first));
      expect(failures, attempts);
      final otherTones = _tones(171);
      final recolored = highlightLines(
        source,
        'json',
        otherTones,
        growing: true,
      );
      expect(_text(recolored), source);
      expect(_colored(recolored), isTrue);
      const grown = '$source,\n"next": 2}';
      final next = highlightLines(grown, 'json', tones, growing: true);
      expect(_text(next), grown);
      expect(_colored(next), isTrue);
      expect(_colored(highlightLines(grown, 'json', tones)), isTrue);
    });

    test(
      'bounded failed-text memory eventually permits an evicted text to recover',
      () {
        final mode = grammars.builtinLanguages['json']!.contains!.first;
        final original = mode.onBegin;
        addTearDown(() => mode.onBegin = original);
        var broken = true;
        mode.onBegin = (match, response) {
          if (broken) throw StateError('tester eviction failure');
          original?.call(match, response);
        };
        final tones = _tones(181);
        const firstSource = '{\n"bounded641-0": 1';
        final first = highlightLines(firstSource, 'json', tones, growing: true);
        expect(_colored(first), isFalse);
        for (var index = 1; index <= 64; index++) {
          highlightLines(
            '{\n"bounded641-$index": 1',
            'json',
            tones,
            growing: true,
          );
        }
        broken = false;
        final recovered = highlightLines(
          firstSource,
          'json',
          tones,
          growing: true,
        );
        expect(_text(recovered), firstSource);
        expect(_colored(recovered), isTrue);
      },
    );
  });
}
