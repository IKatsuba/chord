import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

void main() {
  group('tester CHD-641: rendering recovers across source updates', () {
    testWidgets('healthy Markdown stays colored and isolated at 80x24', (
      t,
    ) async {
      await t.pumpWidget(
        Markdown('# Healthy\n\n```js\nconst before = 7;\n```\n\nStill here.'),
        size: const Size(80, 24),
      );
      expect(t.screen, shows('Healthy'));
      expect(t.screen, shows('const before = 7;'));
      expect(t.screen, shows('Still here.'));
      final y = t.screen.lines.indexWhere(
        (line) => line.contains('const before'),
      );
      final x = t.screen.lines[y].indexOf('const');
      expect(
        t.screen.styleAt(x, y).fg,
        ThemeData.dark().code!.terminal.keyword.fg,
      );
    });

    for (final language in ['javascript', 'typescript']) {
      testWidgets(
        'growing $language code closes its JSX tag and retains the next frame',
        (t) async {
          final source = ValueNotifier('const before = 7;\n(<Tag');
          addTearDown(source.dispose);
          final errors = <Object>[];
          await t.pumpWidget(
            ErrorBoundary(
              onError: (error, _) => errors.add(error),
              errorBuilder: (_, _, _) => Text('Drawing failed'),
              child: ListenableBuilder(
                listenable: source,
                builder: (_) => Column(
                  children: [
                    Code(source.value, language: language, growing: true),
                    Text('following content'),
                  ],
                ),
              ),
            ),
            size: const Size(80, 24),
          );
          expect(errors, isEmpty);
          expect(t.screen, shows('(<Tag'));
          source.value += '>child</Tag>);\nconst after = 8;';
          await t.pump();
          await t.resize(const Size(120, 40));
          expect(errors, isEmpty);
          expect(t.screen, shows('const after = 8;'));
          expect(t.screen, shows('following content'));
          expect(t.screen, isNot(shows('Drawing failed')));
        },
      );
    }
  });
}
