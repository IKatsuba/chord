import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/src/text/highlight.dart' show highlightWhole;
import 'package:test/test.dart';

const _jsxAtEnd = '(<a';
final _tones = ThemeData.dark().code!.terminal;

String _text(List<TextSpan> lines) =>
    lines.map((line) => line.toPlainText()).join('\n');

void main() {
  group('tester CHD-641: a JSX tag name ending at EOF', () {
    for (final language in ['javascript', 'typescript']) {
      test('whole $language highlighting retains the incomplete source', () {
        expect(_text(highlightWhole(_jsxAtEnd, language, _tones)), _jsxAtEnd);
      });
    }

    for (final language in ['jsx', 'tsx']) {
      test('$language alias retains the incomplete source', () {
        expect(_text(highlightLines(_jsxAtEnd, language, _tones)), _jsxAtEnd);
      });
    }

    for (final language in ['js', 'ts']) {
      test('a growing $language chunk retains its incomplete final line', () {
        const source = 'x\n(<a';
        expect(
          _text(highlightLines(source, language, _tones, growing: true)),
          source,
        );
      });
    }

    for (final language in ['html', 'erb', 'handlebars']) {
      test(
        '$language retains an incomplete embedded JavaScript expression',
        () {
          const source = '<script>(<a</script>';
          expect(_text(highlightLines(source, language, _tones)), source);
        },
      );
    }
  });
}
