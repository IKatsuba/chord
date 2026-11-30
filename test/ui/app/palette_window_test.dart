// The command palette on ctrl+p in the window, through the fake agent:
// opening from the prompt, the status line's hint, what each kind of row
// runs, and the keys it leaves alone while something else has them.
@Tags(['fake_agent'])
library;

import 'package:chord/ui/app/state.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import '../../fixtures/fake_harness.dart';
import 'window_fake_test.dart' as fixture;

/// Whether the palette's box is on screen.
bool open(WidgetTester t) => t.screen.lines.any((l) => l.contains(' esc │'));

String statusLine(WidgetTester t) => t.screen.lines.last;

void main() {
  group('command palette window', skip: fakeAgentSkip, () {
    for (final size in const [Size(120, 40), Size(80, 24)]) {
      testWidgets('ctrl+p opens it over the window; esc gives the prompt its '
          'keys back, at $size', (t) async {
        await fixture.connected(t, size);
        expect(
          statusLine(t),
          contains(
            size.width == 80
                ? 'ctrl+p for commands   '
                : 'ctrl+p for commands · ? for shortcuts',
          ),
        );
        await t.press('ctrl+p');
        expect(open(t), isTrue);
        final lines = t.screen.lines;
        final top = size.height * 12 ~/ 100;
        expect(lines[top], contains('╭'));
        expect(t.screen.text, contains('▌ Switch model'));
        if (size.width == 120) {
          expect(t.screen.text, contains("fake's commands"));
        }
        expect(t.screen.text, contains('Answer what waits on you'));
        // The line stands as it was while the palette is open.
        expect(
          statusLine(t),
          contains(
            size.width == 80
                ? 'ctrl+p for commands   '
                : 'ctrl+p for commands · ? for shortcuts',
          ),
        );
        await t.press('esc');
        expect(open(t), isFalse);
        await t.type('hi');
        expect(t.screen.text, contains('› hi'));
        expect(statusLine(t), contains('ctrl+p for commands'));
        expect(statusLine(t), isNot(contains('for shortcuts')));
      });
    }

    testWidgets('a draft stays; a command runs as sent; words wait for an '
        'empty prompt', (t) async {
      await fixture.connected(t, const Size(120, 40));
      await t.type('fix the parser');
      await t.press('ctrl+p');
      expect(
        t.screen.text,
        matches(RegExp(r'New agent +needs an empty prompt')),
      );
      await t.type('rename');
      await t.press('enter');
      // Disabled: nothing ran, the palette is still open.
      expect(open(t), isTrue);
      await t.press('ctrl+u');
      await t.type('switch model');
      await t.press('enter');
      expect(open(t), isFalse);
      expect(t.screen.text, contains("Switch fake's model"));
      await t.press('esc');
      expect(t.screen.text, contains('› fix the parser'));
    });

    for (final size in const [Size(120, 40), Size(80, 24)]) {
      testWidgets('nothing behind the box shows through it, at $size', (
        t,
      ) async {
        final connection = await fixture.connected(t, size);
        await fixture.sent(t, connection, 'zqxprompt');
        expect(t.screen.text, contains('/help'));
        expect(t.screen.text, contains('zqxprompt'));
        await t.press('ctrl+p');
        final lines = t.screen.lines;
        final top = lines.indexWhere((l) => l.contains('╭'));
        final bottom = lines.indexWhere((l) => l.contains('╰'));
        final left = lines[top].indexOf('╭');
        final right = lines[top].indexOf('╮');
        final inside = [
          for (var y = top; y <= bottom; y++)
            lines[y].substring(left, right + 1),
        ].join('\n');
        // The header's hint and the transcript's reply are under the box.
        expect(inside, isNot(contains('/help')));
        expect(inside, isNot(contains('Hello')));
        expect(inside, isNot(contains('zqx')));
      });
    }

    testWidgets('ctrl+c closes it as Esc does, the draft and focus back; '
        'ctrl+d is the history search\'s', (t) async {
      final connection = await fixture.connected(t, const Size(80, 24));
      var exits = 0;
      t.host.owner.onExit = () => exits++;
      await t.type('keep me');
      await t.press('ctrl+p');
      await t.type('co');
      await t.press('ctrl+c');
      expect(open(t), isFalse);
      expect(connection.app.value.quitArmed, isFalse);
      expect(t.screen.text, contains('› keep me'));
      await t.type('!');
      expect(t.screen.text, contains('› keep me!'));
      // With a draft, ctrl+d does nothing: no quit, the field unedited.
      await t.press('ctrl+p');
      await t.type('co');
      await t.press('left');
      await t.press('ctrl+d');
      expect(open(t), isTrue);
      expect(t.screen.text, contains('› co'));
      expect(exits, 0);
      await t.press('esc');
      // On an empty draft it quits.
      await t.press('ctrl+u');
      expect(connection.app.value.draft, isEmpty);
      await t.press('ctrl+p');
      await t.press('ctrl+d');
      await fixture.until(() => exits == 1 || connection.app.value.closing);
    });

    testWidgets('a paste goes into its field, in vim normal mode too, and '
        'never the draft', (t) async {
      final connection = await fixture.connected(t, const Size(80, 24));
      await t.type('/vim');
      await t.press('enter');
      expect(connection.app.value.vim, isNotNull);
      await t.type('keep');
      await t.press('esc');
      expect(connection.app.value.vim!.mode, VimMode.normal);
      await t.press('ctrl+p');
      await t.paste('mod');
      expect(t.screen.text, contains('› mod'));
      // An empty paste, a terminal's image paste, is no prompt image.
      await t.paste('');
      expect(open(t), isTrue);
      await t.press('esc');
      expect(connection.app.value.draft, 'keep');
      expect(connection.app.value.images, isEmpty);
    });

    testWidgets('a command that takes words goes into an empty prompt', (
      t,
    ) async {
      await fixture.connected(t, const Size(80, 24));
      await t.press('ctrl+p');
      await t.type('rename');
      await t.press('enter');
      expect(open(t), isFalse);
      expect(t.screen.text, contains('› /rename'));
    });

    testWidgets('a key row does what its key does; ctrl+p again closes', (
      t,
    ) async {
      final connection = await fixture.connected(t, const Size(120, 40));
      await t.press('ctrl+p');
      await t.press('ctrl+p');
      expect(open(t), isFalse);
      await t.press('ctrl+p');
      await t.type('shortcuts');
      await t.press('enter');
      expect(open(t), isFalse);
      expect(connection.app.value.shortcuts.help, isTrue);
      expect(t.screen.text, contains('ctrl + p for commands'));
      // From the ? panel ctrl+p closes it and opens the palette.
      await t.press('ctrl+p');
      expect(open(t), isTrue);
      expect(connection.app.value.shortcuts.help, isFalse);
    });

    testWidgets('nothing, and no hint, while a picker or a permission has '
        'the keys', (t) async {
      final connection = await fixture.connected(t, const Size(120, 40));
      await t.type('/model');
      await t.press('enter');
      expect(t.screen.text, contains("Switch fake's model"));
      expect(statusLine(t), isNot(contains('ctrl+p')));
      await t.press('ctrl+p');
      expect(open(t), isFalse);
      await t.press('esc');
      await t.type('permission');
      await t.press('enter');
      await fixture.until(() => requestHasKeys(connection.app.value));
      await t.pump();
      expect(statusLine(t), isNot(contains('ctrl+p')));
      await t.press('ctrl+p');
      expect(open(t), isFalse);
    });
  });
}
