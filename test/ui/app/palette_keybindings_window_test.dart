// The palette's default ctrl+p gives way to a key the keybindings file
// binds in a context on screen; app:commandPalette rebound still opens it.
@Tags(['fake_agent'])
library;

import 'dart:convert';

import 'package:chord/session/start_connection.dart';
import 'package:chord/ui/shortcuts/bindings.dart';
import 'package:chord/ui/start.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import '../../fixtures/fake_harness.dart';
import 'keymap_window_test.dart' show launchWith;
import 'window_fake_test.dart' as fixture;

bool open(WidgetTester t) => t.screen.lines.any((l) => l.contains(' esc │'));

String statusLine(WidgetTester t) => t.screen.lines.last;

Future<StartConnection> withFile(
  WidgetTester t,
  Size size,
  List<Object?> blocks,
) async {
  final c = await fixture.connected(t, size);
  await t.pumpWidget(
    StartWindow(launch: launchWith(blocks), connection: c),
    size: size,
  );
  return c;
}

void main() {
  test('the file binds ctrl+p elsewhere with no problem', () {
    for (final context in ['Chat', 'Scroll', 'Autocomplete']) {
      final read = readKeybindings(
        jsonEncode({
          'bindings': [
            {
              'context': context,
              'bindings': {
                'ctrl+p': switch (context) {
                  'Chat' => 'history:previous',
                  'Scroll' => 'scroll:pageUp',
                  _ => 'autocomplete:previous',
                },
              },
            },
          ],
        }),
      );
      expect(read.problems, isEmpty, reason: context);
      expect(
        paletteKeys(read.keymap, {
          KeyContext.global,
          KeyContext.scroll,
          KeyContext.chat,
        }),
        context == 'Autocomplete' ? hasLength(1) : isEmpty,
        reason: context,
      );
    }
    // A key the palette's own, from the file, still holds.
    final held = readKeybindings(
      jsonEncode({
        'bindings': [
          {
            'context': 'Global',
            'bindings': {'ctrl+k': 'app:commandPalette'},
          },
          {
            'context': 'Chat',
            'bindings': {'ctrl+k': 'history:previous'},
          },
        ],
      }),
    );
    expect(held.problems, [
      'ctrl+k already bound to app:commandPalette, not to history:previous',
    ]);
  });

  // The palette's default the file states is the file's own: of it and a
  // ctrl+p the file binds in Chat, the first holds, as for any key.
  const restate = {
    'context': 'Global',
    'bindings': {'ctrl+p': 'app:commandPalette'},
  };
  const chat = {
    'context': 'Chat',
    'bindings': {'ctrl+p': 'history:previous'},
  };
  const all = {KeyContext.global, KeyContext.scroll, KeyContext.chat};

  test('the default stated first holds ctrl+p against a later Chat one', () {
    final read = readKeybindings(
      jsonEncode({
        'bindings': [restate, chat],
      }),
    );
    expect(read.problems, [
      'ctrl+p already bound to app:commandPalette, not to history:previous',
    ]);
    expect(keysOf(read.keymap, 'history:previous'), hasLength(1));
    expect(paletteKeys(read.keymap, all), hasLength(1));
  });

  test('a Chat ctrl+p first holds against the default stated after', () {
    final read = readKeybindings(
      jsonEncode({
        'bindings': [chat, restate],
      }),
    );
    expect(read.problems, [
      'ctrl+p already bound to history:previous, not to app:commandPalette',
    ]);
    expect(keysOf(read.keymap, 'history:previous'), hasLength(2));
    expect(paletteKeys(read.keymap, all), isEmpty);
  });

  group('palette and the keybindings file', skip: fakeAgentSkip, () {
    for (final size in const [Size(120, 40), Size(80, 24)]) {
      testWidgets("the file's ctrl+p walks history; the palette names no "
          'key and does not open, at $size', (t) async {
        final c = await withFile(t, size, [
          {
            'context': 'Chat',
            'bindings': {'ctrl+p': 'history:previous'},
          },
        ]);
        expect(statusLine(t), contains('? for shortcuts'));
        expect(statusLine(t), isNot(contains('ctrl+p')));
        expect(statusLine(t), isNot(contains('for commands')));
        await fixture.sent(t, c, 'zqxprompt');
        await t.press('ctrl+p');
        expect(open(t), isFalse);
        expect(t.screen.text, contains('› zqxprompt'));
        // The ? panel, whole at 120 columns, names no key for the palette.
        if (size.width == 120) {
          await t.press('ctrl+u');
          await t.press('?');
          expect(t.screen.text, contains('? for shortcuts'));
          expect(t.screen.text, isNot(contains('p for commands')));
        }
      });

      testWidgets('the default stated first keeps ctrl+p over a later Chat '
          'one: it opens the palette and the hint names it, at $size', (
        t,
      ) async {
        await withFile(t, size, [restate, chat]);
        expect(statusLine(t), contains('ctrl+p for commands'));
        await t.press('ctrl+p');
        expect(open(t), isTrue);
      });

      testWidgets('a Scroll ctrl+p pages; the palette yields, at $size', (
        t,
      ) async {
        await withFile(t, size, [
          {
            'context': 'Scroll',
            'bindings': {'ctrl+p': 'scroll:pageUp'},
          },
        ]);
        expect(statusLine(t), isNot(contains('for commands')));
        await t.press('ctrl+p');
        expect(open(t), isFalse);
      });

      testWidgets('app:commandPalette rebound opens and closes on its key, '
          'named in the hint and the ? panel, at $size', (t) async {
        await withFile(t, size, [
          {
            'context': 'Global',
            'bindings': {'alt+p': 'app:commandPalette', 'ctrl+p': null},
          },
        ]);
        expect(statusLine(t), contains('alt+p for commands'));
        await t.press('ctrl+p');
        expect(open(t), isFalse);
        await t.press('alt+p');
        expect(open(t), isTrue);
        await t.press('alt+p');
        expect(open(t), isFalse);
        // The ? panel shows its row whole at 120 columns.
        if (size.width == 120) {
          await t.press('?');
          expect(t.screen.text, contains('alt + p for commands'));
        }
      });

      testWidgets('the file takes ctrl+p only where it binds it: the palette '
          'opens from the plain prompt, not over the list, at $size', (
        t,
      ) async {
        await withFile(t, size, [
          {
            'context': 'Autocomplete',
            'bindings': {'ctrl+p': 'autocomplete:previous'},
          },
        ]);
        expect(statusLine(t), contains('ctrl+p for commands'));
        await t.press('ctrl+p');
        expect(open(t), isTrue);
        await t.press('esc');
        await t.type('/');
        expect(t.screen.text, contains('/clear'));
        await t.press('ctrl+p');
        expect(open(t), isFalse);
        // The list is still there, its highlight moved up.
        expect(t.screen.text, contains('› /'));
        expect(t.screen.lines.where((l) => l.startsWith('  /')), isNotEmpty);
      });
    }
  });
}
