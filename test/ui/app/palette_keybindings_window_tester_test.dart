@Tags(['fake_agent'])
library;

import 'package:chord/ui/start.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import '../../fixtures/fake_harness.dart';
import 'keymap_window_test.dart' show launchWith;
import 'window_fake_test.dart' as fixture;

bool _paletteOpen(WidgetTester t) => t.screen.text.contains('Search commands');

void main() {
  group(
    'tester: explicit palette-key context transitions',
    skip: fakeAgentSkip,
    () {
      for (final size in const [Size(120, 40), Size(80, 24)]) {
        testWidgets(
          'leaving autocomplete restores the implicit palette key at $size',
          (t) async {
            final c = await fixture.connected(t, size);
            await t.pumpWidget(
              StartWindow(
                launch: launchWith([
                  {
                    'context': 'Autocomplete',
                    'bindings': {'ctrl+p': 'autocomplete:previous'},
                  },
                ]),
                connection: c,
              ),
              size: size,
            );
            await t.type('/');
            await t.press('ctrl+p');
            expect(_paletteOpen(t), isFalse);
            expect(t.screen.text, contains('› /'));
            await t.press('esc');
            expect(t.screen.lines.last, contains('ctrl+p for commands'));
            await t.press('ctrl+p');
            expect(_paletteOpen(t), isTrue);
            await t.type('cost');
            await t.press('ctrl+p');
            expect(_paletteOpen(t), isFalse);
            expect(c.app.value.draft, '/');
          },
        );

        testWidgets(
          'an explicit chord starting with ctrl+p keeps its whole sequence at $size',
          (t) async {
            final c = await fixture.connected(t, size);
            await t.pumpWidget(
              StartWindow(
                launch: launchWith([
                  {
                    'context': 'Chat',
                    'bindings': {'ctrl+p h': 'history:previous'},
                  },
                ]),
                connection: c,
              ),
              size: size,
            );
            await fixture.sent(t, c, 'saved history');
            expect(t.screen.lines.last, isNot(contains('for commands')));
            await t.press('ctrl+p');
            expect(_paletteOpen(t), isFalse);
            expect(c.app.value.draft, isEmpty);
            await t.press('h');
            expect(_paletteOpen(t), isFalse);
            expect(c.app.value.draft, 'saved history');
          },
        );
      }
    },
  );
}
