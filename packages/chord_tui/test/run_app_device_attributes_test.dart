import 'dart:async';

import 'package:chord_tui/chord_tui.dart';
import 'package:test/test.dart';

const _askBackground = '\x1b]11;?\x07';
const _askKeyboard = '\x1b[?u';
const _askAttributes = '\x1b[c';
const _push = '\x1b[>5u';
const _light = '\x1b]11;rgb:ffff/ffff/ffff\x07';
const _keyboard = '\x1b[?0u';
const _attributes = '\x1b[?1;2c';

/// A terminal that answers runApp's questions as told, each reply in the
/// order asked, and records when the first frame is drawn.
class _Terminal extends Terminal {
  _Terminal({
    this.background = false,
    this.keyboard = false,
    this.attributes = false,
  });

  final bool background;
  final bool keyboard;
  final bool attributes;
  final source = StreamController<String>.broadcast(sync: true);
  final writes = <String>[];
  final clock = Stopwatch();
  final frame = Completer<Duration>();

  @override
  Size get size => const Size(20, 4);
  @override
  Stream<String> get input => source.stream;
  @override
  Stream<Size> get resizes => const Stream.empty();
  @override
  void enter() => clock.start();
  @override
  Future<void> leave() async {}

  @override
  void write(String bytes) {
    writes.add(bytes);
    final reply = switch (bytes) {
      _askBackground => background ? _light : null,
      _askKeyboard => keyboard ? _keyboard : null,
      _askAttributes => attributes ? _attributes : null,
      _ => null,
    };
    if (reply != null) {
      scheduleMicrotask(() => source.add(reply));
    } else if (bytes.contains('ready') && !frame.isCompleted) {
      frame.complete(clock.elapsed);
    }
  }
}

class _App {
  final keys = <String>[];
  TerminalBackground? background;
  late BuildContext context;
  Widget get widget => Builder(
    builder: (c) {
      context = c;
      background = Theme.backgroundOf(c);
      return Focus(
        autofocus: true,
        onKey: (event) {
          keys.add('${event.combo}');
          return true;
        },
        child: Text('ready'),
      );
    },
  );
}

Future<void> _until(bool Function() predicate) async {
  final end = DateTime.now().add(const Duration(seconds: 3));
  while (!predicate()) {
    if (DateTime.now().isAfter(end)) throw StateError('did not settle');
    await Future<void>.delayed(const Duration(milliseconds: 5));
  }
}

Future<void> _wait(int milliseconds) =>
    Future<void>.delayed(Duration(milliseconds: milliseconds));

void main() {
  test(
    'startup asks the background, the keyboard, then DA1, in order',
    () async {
      final terminal = _Terminal(background: true, attributes: true);
      final app = _App();
      final run = runApp(app.widget, terminal: terminal, exitProcess: false);
      await terminal.frame.future;
      final asked = terminal.writes.indexOf(_askBackground);
      expect(terminal.writes.sublist(asked, asked + 3), [
        _askBackground,
        _askKeyboard,
        _askAttributes,
      ]);
      exitApp(app.context);
      await run;
    },
  );

  for (final attributes in [true, false]) {
    for (final (background, keyboard) in [
      (true, true),
      (true, false),
      (false, true),
      (false, false),
    ]) {
      test(
        'background $background, keyboard $keyboard, DA1 $attributes',
        () async {
          final terminal = _Terminal(
            background: background,
            keyboard: keyboard,
            attributes: attributes,
          );
          final app = _App();
          final run = runApp(
            app.widget,
            terminal: terminal,
            exitProcess: false,
            environment: const {'COLORFGBG': '0;15'},
          );
          final firstFrame = await terminal.frame.future;
          // Only a background with neither answer nor DA1 waits it out.
          if (background || attributes) {
            expect(firstFrame, lessThan(const Duration(milliseconds: 60)));
          } else {
            expect(
              firstFrame,
              greaterThanOrEqualTo(const Duration(milliseconds: 95)),
            );
          }
          expect(
            app.background,
            background
                ? const TerminalBackground(
                    Brightness.light,
                    BrightnessSource.terminal,
                  )
                : const TerminalBackground(
                    Brightness.light,
                    BrightnessSource.colorFgBg,
                  ),
          );
          await _wait(120);
          expect(
            terminal.writes.where((s) => s == _push),
            hasLength(keyboard ? 1 : 0),
          );
          expect(app.keys, isEmpty);
          exitApp(app.context);
          await run;
        },
      );
    }
  }

  test('the first frame does not wait for a keyboard answer', () async {
    final terminal = _Terminal(background: true);
    final app = _App();
    final run = runApp(app.widget, terminal: terminal, exitProcess: false);
    final firstFrame = await terminal.frame.future;
    expect(firstFrame, lessThan(const Duration(milliseconds: 60)));
    expect(terminal.writes, isNot(contains(_push)));
    exitApp(app.context);
    await run;
  });

  test('a keyboard answer after the first frame still pushes', () async {
    final terminal = _Terminal(background: true);
    final app = _App();
    final run = runApp(app.widget, terminal: terminal, exitProcess: false);
    await terminal.frame.future;
    await _wait(30);
    terminal.source.add('$_keyboard${'x'}');
    expect(terminal.writes.where((s) => s == _push), hasLength(1));
    expect(app.keys, ['x']);
    exitApp(app.context);
    await run;
  });

  test(
    'DA1 before the background falls back and drops the late answer',
    () async {
      final terminal = _Terminal();
      final app = _App();
      final run = runApp(
        app.widget,
        terminal: terminal,
        exitProcess: false,
        environment: const {},
      );
      await _until(() => terminal.writes.contains(_askAttributes));
      terminal.source.add('$_attributes$_light${'y'}');
      final firstFrame = await terminal.frame.future;
      expect(firstFrame, lessThan(const Duration(milliseconds: 60)));
      expect(
        app.background,
        const TerminalBackground(Brightness.dark, BrightnessSource.fallback),
      );
      expect(app.keys, ['y']);
      exitApp(app.context);
      await run;
    },
  );

  test('DA1 ends the keyboard wait: a later answer never pushes', () async {
    final terminal = _Terminal(background: true, attributes: true);
    final app = _App();
    final run = runApp(app.widget, terminal: terminal, exitProcess: false);
    await terminal.frame.future;
    terminal.source.add('$_keyboard${'z'}');
    expect(terminal.writes, isNot(contains(_push)));
    expect(app.keys, ['z']);
    exitApp(app.context);
    await run;
  });

  test('a DA1 reply is never a key, asked for or not', () async {
    final terminal = _Terminal(background: true, attributes: true);
    final app = _App();
    final run = runApp(app.widget, terminal: terminal, exitProcess: false);
    await terminal.frame.future;
    terminal.source.add('a$_attributes${'b'}\x1b[?62;4;22cc');
    expect(app.keys, ['a', 'b', 'c']);
    exitApp(app.context);
    await run;
  });
}
