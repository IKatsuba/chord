import 'dart:async';

import 'package:chord_tui/chord_tui.dart';
import 'package:test/test.dart';

const _background = '\x1b]11;#ffffff\x07';
const _attributes = '\x1b[?62;4;22c';
const _keyboard = '\x1b[?0u';
const _push = '\x1b[>5u';

class _Terminal extends Terminal {
  final source = StreamController<String>.broadcast(sync: true);
  final ownership = StreamController<TerminalState>.broadcast(sync: true);
  final resize = StreamController<Size>.broadcast(sync: true);
  final writes = <String>[];
  final mounted = Completer<void>();
  var dimensions = const Size(80, 24);

  @override
  Size get size => dimensions;
  @override
  Stream<String> get input => source.stream;
  @override
  Stream<TerminalState> get states => ownership.stream;
  @override
  Stream<Size> get resizes => resize.stream;
  @override
  void enter() {}
  @override
  Future<void> leave() async {}
  @override
  void write(String bytes) {
    writes.add(bytes);
    if (bytes == '\x1b[c') {
      scheduleMicrotask(() => source.add(_background));
    }
  }

  Future<void> close() async {
    await source.close();
    await ownership.close();
    await resize.close();
  }
}

void main() {
  group('tester: DA1 startup ownership', () {
    test(
      'a delayed startup DA1 cannot end resumed keyboard negotiation',
      () async {
        final terminal = _Terminal();
        late BuildContext context;
        final keys = <String>[];
        final run = runApp(
          Builder(
            builder: (c) {
              context = c;
              if (!terminal.mounted.isCompleted) terminal.mounted.complete();
              return Focus(
                autofocus: true,
                onKey: (key) {
                  keys.add(key.key);
                  return true;
                },
                child: Text('ready'),
              );
            },
          ),
          terminal: terminal,
          exitProcess: false,
          handleSignals: false,
        );
        await terminal.mounted.future;
        terminal.ownership.add(TerminalState.suspended);
        terminal.ownership.add(TerminalState.active);
        terminal.source.add('$_attributes$_keyboard');
        expect(terminal.writes.where((s) => s == _push), hasLength(1));
        expect(terminal.writes.where((s) => s == '\x1b[c'), hasLength(1));
        expect(terminal.writes.where((s) => s == '\x1b[?u'), hasLength(2));
        terminal.source.add('x$_attributes');
        expect(keys, ['x']);
        exitApp(context);
        await run;
        expect(terminal.writes.where((s) => s == '\x1b[<u'), hasLength(1));
        await terminal.close();
      },
    );

    test(
      'keyboard timeout still expires after the background releases mount',
      () async {
        final terminal = _Terminal();
        late BuildContext context;
        final run = runApp(
          Builder(
            builder: (c) {
              context = c;
              terminal.mounted.complete();
              return Text('ready');
            },
          ),
          terminal: terminal,
          exitProcess: false,
          handleSignals: false,
        );
        await terminal.mounted.future;
        await Future<void>.delayed(const Duration(milliseconds: 130));
        terminal.source.add('$_keyboard$_attributes');
        expect(terminal.writes, isNot(contains(_push)));
        exitApp(context);
        await run;
        await terminal.close();
      },
    );

    for (final size in [
      Size.zero,
      const Size(1, 1),
      const Size(80, 24),
      const Size(120, 40),
    ]) {
      test('reply burst and resize survive immediate exit at $size', () async {
        final terminal = _Terminal()..dimensions = size;
        late BuildContext context;
        final run = runApp(
          Builder(
            builder: (c) {
              context = c;
              if (!terminal.mounted.isCompleted) terminal.mounted.complete();
              return Text('界👩‍💻e\u0301');
            },
          ),
          terminal: terminal,
          exitProcess: false,
          handleSignals: false,
        );
        await terminal.mounted.future;
        terminal.source.add(List.filled(1000, _attributes).join());
        terminal.dimensions = const Size(120, 40);
        terminal.resize.add(terminal.size);
        exitApp(context);
        await run;
        final writes = terminal.writes.length;
        terminal.source.add('$_keyboard$_attributes');
        await Future<void>.delayed(const Duration(milliseconds: 120));
        expect(terminal.writes, hasLength(writes));
        await terminal.close();
      });
    }
  });
}
