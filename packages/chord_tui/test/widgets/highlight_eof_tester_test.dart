import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

const _jsxAtEnd = '(<a';

void main() {
  group('tester CHD-641: incomplete JSX never replaces the drawing', () {
    for (final size in const [Size(120, 40), Size(80, 24)]) {
      for (final language in ['javascript', 'typescript']) {
        for (final diff in [false, true]) {
          testWidgets(
            '${diff ? 'Diff' : 'Code'} in $language renders EOF input at $size',
            (t) async {
              final failures = <String>[];
              await t.pumpWidget(
                Theme(
                  data: ThemeData.dark(),
                  child: ErrorBoundary(
                    onError: (error, stack) => failures.add(
                      '$error\n${stack.toString().split('\n').take(6).join('\n')}',
                    ),
                    errorBuilder: (_, _, _) => Text('Drawing failed'),
                    child: Column(
                      children: [
                        if (diff)
                          Diff(
                            '',
                            _jsxAtEnd,
                            title: language == 'javascript'
                                ? 'example.js'
                                : 'example.ts',
                          )
                        else
                          Code(_jsxAtEnd, language: language),
                        Text('after the block'),
                      ],
                    ),
                  ),
                ),
                size: size,
              );
              expect(
                t.screen,
                isNot(shows('Drawing failed')),
                reason: failures.join('\n'),
              );
              expect(failures, isEmpty);
              expect(t.screen, shows(_jsxAtEnd));
              expect(t.screen, shows('after the block'));
            },
          );
        }
      }
    }
  });
}
