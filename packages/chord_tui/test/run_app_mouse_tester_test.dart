import 'dart:async';

import 'package:chord_tui/chord_tui.dart';
import 'package:test/test.dart';

class _Terminal extends Terminal {
  _Terminal(this.dimensions, {this.early = ''});

  Size dimensions;
  final String early;
  final source = StreamController<String>(sync: true);
  final ownership = StreamController<TerminalState>.broadcast(sync: true);
  final resized = StreamController<Size>.broadcast(sync: true);
  final ready = Completer<void>();

  @override
  Size get size => dimensions;
  @override
  Stream<String> get input => source.stream;
  @override
  Stream<Size> get resizes => resized.stream;
  @override
  Stream<TerminalState> get states => ownership.stream;
  @override
  void enter() => ownership.add(TerminalState.active);
  @override
  Future<void> leave() async {}
  @override
  void write(String bytes) {
    if (bytes == '\x1b]11;?\x07') {
      scheduleMicrotask(() => source.add('$early\x1b]11;#000000\x07'));
    } else if (bytes == '\x1b[c') {
      scheduleMicrotask(() => source.add('\x1b[?1;2c'));
    } else if (bytes.contains('ready') && !ready.isCompleted) {
      ready.complete();
    }
  }

  Future<void> close() async {
    await source.close();
    await ownership.close();
    await resized.close();
  }
}

Future<void> _frame() => Future<void>.delayed(const Duration(milliseconds: 60));

String _report(int code, {int x = 5, int y = 5}) => '\x1b[<$code;$x;${y}M';

void main() {
  group('tester: frame wheel dispatch contract', () {
    for (final size in [const Size(80, 24), const Size(120, 40)]) {
      test(
        'cross-read direction, cell and modifiers stay ordered at $size',
        () async {
          final terminal = _Terminal(size);
          addTearDown(terminal.close);
          final events = <MouseEvent>[];
          final running = runApp(
            Listener(
              behavior: HitTestBehavior.opaque,
              onPointerSignal: events.add,
              child: Text('ready 界 👩‍💻 é \x1b[31m'),
            ),
            terminal: terminal,
            exitProcess: false,
            handleSignals: false,
            environment: const {},
          );
          await terminal.ready.future.timeout(const Duration(seconds: 3));
          for (final code in [65, 65, 64, 64, 69, 69, 73, 81, 93]) {
            terminal.source.add(_report(code));
          }
          terminal.source.add(_report(93, x: size.width, y: size.height));
          expect(events, isEmpty);
          await _frame();
          expect(events.map((e) => e.scrollDelta.y), [2, -2, 2, 1, 1, 1, 1]);
          expect(events.map((e) => (e.shift, e.alt, e.ctrl)), [
            (false, false, false),
            (false, false, false),
            (true, false, false),
            (false, true, false),
            (false, false, true),
            (true, true, true),
            (true, true, true),
          ]);
          expect(events.last.position, Offset(size.width - 1, size.height - 1));
          await terminal.source.close();
          await running;
        },
      );

      test(
        'each differing run sees geometry changed by the prior run at $size',
        () async {
          final terminal = _Terminal(size);
          addTearDown(terminal.close);
          final width = ValueNotifier(10);
          addTearDown(width.dispose);
          final hits = <String>[];
          final running = runApp(
            ListenableBuilder(
              listenable: width,
              builder: (_) => Row(
                children: [
                  SizedBox(
                    width: width.value,
                    child: Listener(
                      behavior: HitTestBehavior.opaque,
                      onPointerSignal: (_) {
                        hits.add('left');
                        width.value = 2;
                      },
                      child: Text('ready'),
                    ),
                  ),
                  Expanded(
                    child: Listener(
                      behavior: HitTestBehavior.opaque,
                      onPointerSignal: (_) => hits.add('right'),
                      child: Text('right'),
                    ),
                  ),
                ],
              ),
            ),
            terminal: terminal,
            exitProcess: false,
            handleSignals: false,
            environment: const {},
          );
          await terminal.ready.future.timeout(const Duration(seconds: 3));
          terminal.source.add(_report(65, x: 5, y: 1));
          terminal.source.add(_report(65, x: 6, y: 1));
          await _frame();
          expect(hits, ['left', 'right']);
          // A resize and a rebuild before dispatch also change the hit target.
          width.value = 10;
          terminal.source.add(_report(65, x: 6, y: 1));
          width.value = 2;
          terminal.dimensions = size == const Size(80, 24)
              ? const Size(120, 40)
              : const Size(80, 24);
          terminal.resized.add(terminal.size);
          await _frame();
          expect(hits, ['left', 'right', 'right']);
          await terminal.source.close();
          await running;
        },
      );
    }

    for (final early in [false, true]) {
      test(
        'key, paste and button split runs during early=$early input',
        () async {
          final reads = [
            _report(65),
            'x',
            _report(64),
            '\x1b[200~界👩‍💻é\x1b[31m\x1b[201~',
            _report(65),
            _report(0),
            _report(64),
          ];
          final terminal = _Terminal(
            const Size(80, 24),
            early: early ? reads.join() : '',
          );
          addTearDown(terminal.close);
          final log = <String>[];
          final running = runApp(
            Listener(
              behavior: HitTestBehavior.opaque,
              onPointerSignal: (e) => log.add('wheel ${e.scrollDelta.y}'),
              onPointerDown: (_) => log.add('button'),
              child: Focus(
                autofocus: true,
                onKey: (e) {
                  log.add('key ${e.combo}');
                  return true;
                },
                onPaste: (text) {
                  log.add('paste $text');
                  return true;
                },
                child: Text('ready'),
              ),
            ),
            terminal: terminal,
            exitProcess: false,
            handleSignals: false,
            environment: const {},
          );
          await terminal.ready.future.timeout(const Duration(seconds: 3));
          if (!early) {
            for (final read in reads) {
              terminal.source.add(read);
            }
          }
          await _frame();
          expect(log, [
            'wheel 1',
            'key x',
            'wheel -1',
            'paste 界👩‍💻é\x1b[31m',
            'wheel 1',
            'button',
            'wheel -1',
          ]);
          await terminal.source.close();
          await running;
        },
      );
    }

    test('escape timeout delivers the queued wheel before escape', () async {
      final terminal = _Terminal(const Size(80, 24));
      addTearDown(terminal.close);
      final log = <String>[];
      final running = runApp(
        Listener(
          behavior: HitTestBehavior.opaque,
          onPointerSignal: (_) => log.add('wheel'),
          child: Focus(
            autofocus: true,
            onKey: (e) {
              log.add('${e.combo}');
              return true;
            },
            child: Text('ready'),
          ),
        ),
        terminal: terminal,
        exitProcess: false,
        handleSignals: false,
        environment: const {},
      );
      await terminal.ready.future.timeout(const Duration(seconds: 3));
      terminal.source.add('${_report(65)}\x1b');
      // No subsequent read resolves the escape: its timeout must deliver it.
      await _frame();
      expect(log, ['wheel', 'escape']);
      await terminal.source.close();
      await running;
    });

    for (final ending in [
      'quit',
      'input end',
      'inactive',
      'failure',
      'suspend',
    ]) {
      test(
        '$ending drops a thousand queued reads and resume starts fresh',
        () async {
          final terminal = _Terminal(const Size(80, 24));
          addTearDown(terminal.close);
          late BuildContext context;
          final deltas = <int>[];
          final running = runApp(
            Builder(
              builder: (c) {
                context = c;
                return Listener(
                  behavior: HitTestBehavior.opaque,
                  onPointerSignal: (e) => deltas.add(e.scrollDelta.y),
                  child: Text('ready'),
                );
              },
            ),
            terminal: terminal,
            exitProcess: false,
            handleSignals: false,
            environment: const {},
          );
          await terminal.ready.future.timeout(const Duration(seconds: 3));
          for (var i = 0; i < 1000; i++) {
            terminal.source.add(_report(65));
          }
          expect(deltas, isEmpty);
          switch (ending) {
            case 'quit':
              exitApp(context);
            case 'input end':
              await terminal.source.close();
            case 'inactive':
              terminal.ownership.add(TerminalState.inactive);
            case 'failure':
              terminal.ownership.addError(StateError('tester failure'));
            case 'suspend':
              terminal.ownership.add(TerminalState.suspended);
              terminal.source.add(_report(65));
              terminal.ownership.add(TerminalState.active);
          }
          await _frame();
          expect(deltas, isEmpty);
          if (ending == 'suspend') {
            terminal.source.add(_report(64));
            await _frame();
            expect(deltas, [-1]);
            exitApp(context);
          }
          await running.timeout(const Duration(seconds: 3));
        },
      );
    }

    test(
      'slow wheel is delivered before a full frame interval elapses',
      () async {
        final terminal = _Terminal(const Size(80, 24));
        addTearDown(terminal.close);
        final deltas = <int>[];
        final running = runApp(
          Listener(
            behavior: HitTestBehavior.opaque,
            onPointerSignal: (e) => deltas.add(e.scrollDelta.y),
            child: Text('ready'),
          ),
          terminal: terminal,
          exitProcess: false,
          handleSignals: false,
          environment: const {},
        );
        await terminal.ready.future.timeout(const Duration(seconds: 3));
        for (var i = 1; i <= 3; i++) {
          await _frame();
          final beforeDeadline = Completer<List<int>>();
          Timer(const Duration(milliseconds: 16), () {
            beforeDeadline.complete(List.of(deltas));
          });
          terminal.source.add(_report(65));
          expect(await beforeDeadline.future, List.filled(i, 1));
        }
        await terminal.source.close();
        await running;
      },
    );
  });
}
