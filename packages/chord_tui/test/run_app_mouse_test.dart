import 'dart:async';

import 'package:chord_tui/chord_tui.dart';
import 'package:test/test.dart';

class _MouseTerminal extends Terminal {
  final source = StreamController<String>();
  final frame = Completer<void>();
  @override
  Size get size => const Size(80, 24);
  @override
  Stream<String> get input => source.stream;
  @override
  Stream<Size> get resizes => const Stream.empty();
  @override
  void enter() {}
  @override
  Future<void> leave() async {}
  @override
  void write(String bytes) {
    if (bytes == '\x1b]11;?\x07') {
      source.add('\x1b[<64;3;4M\x1b]11;#000000\x07');
    } else if (bytes == '\x1b[?u') {
      source.add('\x1b[?0u');
    } else if (bytes == '\x1b[c') {
      source.add('\x1b[?1;2c');
    } else if (!frame.isCompleted && bytes != '\x1b[>5u') {
      frame.complete();
    }
  }
}

void main() {
  _kept();

  test(
    'runApp delivers early and live mouse once without key or paste leakage',
    () async {
      final terminal = _MouseTerminal();
      final mouse = <MouseEvent>[];
      final keys = <String>[];
      final pastes = <String>[];
      final delivered = Completer<void>();
      final running = runApp(
        Listener(
          behavior: HitTestBehavior.opaque,
          onPointerSignal: (event) {
            mouse.add(event);
            if (mouse.length == 2) delivered.complete();
          },
          child: Focus(
            autofocus: true,
            onKey: (event) {
              keys.add(event.combo.toString());
              return true;
            },
            onPaste: (text) {
              pastes.add(text);
              return true;
            },
            child: Text('ready'),
          ),
        ),
        terminal: terminal,
        exitProcess: false,
        environment: const {},
      );
      await terminal.frame.future.timeout(const Duration(seconds: 3));
      terminal.source.add('a\x1b[<65;80;24M\x1b[<32;1;1M\x1b[<99;1;1M');
      terminal.source.add('\x1b[200~\x1b[<64;2;2M\x1b[201~');
      await delivered.future.timeout(const Duration(seconds: 3));
      await terminal.source.close();
      await running;
      expect(mouse.map((e) => e.position), [
        const Offset(2, 3),
        const Offset(79, 23),
      ]);
      expect(mouse.map((e) => e.scrollDelta), [
        const Offset(0, -1),
        const Offset(0, 1),
      ]);
      expect(keys, ['a']);
      expect(pastes, ['\x1b[<64;2;2M']);
    },
  );

  test(
    'runApp merges a wheel run from one read into one report and layout',
    () async {
      final terminal = _MouseTerminal();
      final mouse = <MouseEvent>[];
      final rows = ValueNotifier(0);
      var builds = 0;
      final delivered = Completer<void>();
      final running = runApp(
        Listener(
          behavior: HitTestBehavior.opaque,
          onPointerSignal: (event) {
            mouse.add(event);
            // As a scrolling view does: each step dirties the tree.
            rows.value += event.scrollDelta.y;
            if (mouse.length == 5) delivered.complete();
          },
          child: ListenableBuilder(
            listenable: rows,
            builder: (_) {
              builds++;
              return Text('rows ${rows.value}');
            },
          ),
        ),
        terminal: terminal,
        exitProcess: false,
        environment: const {},
      );
      await terminal.frame.future.timeout(const Duration(seconds: 3));
      final before = builds;
      terminal.source.add(
        '${'\x1b[<65;5;5M' * 5}\x1b[<64;5;5Mx\x1b[<65;5;5M\x1b[<65;6;5M',
      );
      await delivered.future.timeout(const Duration(seconds: 3));
      await terminal.source.close();
      await running;
      // The first is the terminal's early report, held until mounted.
      expect(mouse.map((e) => (e.position, e.scrollDelta)), [
        (const Offset(2, 3), const Offset(0, -1)),
        (const Offset(4, 4), const Offset(0, 5)),
        (const Offset(4, 4), const Offset(0, -1)),
        (const Offset(4, 4), const Offset(0, 1)),
        (const Offset(5, 4), const Offset(0, 1)),
      ]);
      // At most one rebuild before each report after the first and the key,
      // none per merged step. The early report is kept for the frame, and
      // the read can arrive before that frame, so the key may dispatch it.
      expect(builds - before, lessThanOrEqualTo(5));
    },
  );
}

/// A terminal whose reads and suspends the test feeds synchronously, so
/// what one test step adds arrives within one frame interval.
class _WheelTerminal extends Terminal {
  final source = StreamController<String>(sync: true);
  final ownership = StreamController<TerminalState>.broadcast(sync: true);
  var frames = 0;
  final firstFrame = Completer<void>();
  @override
  Size get size => const Size(80, 24);
  @override
  Stream<String> get input => source.stream;
  @override
  Stream<Size> get resizes => const Stream.empty();
  @override
  Stream<TerminalState> get states => ownership.stream;
  @override
  void enter() => ownership.add(TerminalState.active);
  @override
  Future<void> leave() async => ownership.add(TerminalState.inactive);
  @override
  void write(String bytes) {
    if (bytes == '\x1b]11;?\x07') {
      scheduleMicrotask(() => source.add('\x1b]11;#000000\x07'));
    } else if (bytes == '\x1b[c') {
      scheduleMicrotask(() => source.add('\x1b[?1;2c'));
    } else if (!bytes.startsWith('\x1b[?u') &&
        !bytes.startsWith('\x1b[>') &&
        !bytes.startsWith('\x1b[<u')) {
      frames++;
      if (!firstFrame.isCompleted) firstFrame.complete();
    }
  }
}

/// An app whose wheel steps dirty the tree, as a scrolling view's do, and
/// that logs every input it gets in order.
({Widget app, List<String> log, int Function() builds}) _wheelApp() {
  final log = <String>[];
  final rows = ValueNotifier(0);
  var builds = 0;
  final app = Listener(
    behavior: HitTestBehavior.opaque,
    onPointerDown: (event) => log.add('down ${event.position.x}'),
    onPointerSignal: (event) {
      log.add('wheel ${event.position.x} ${event.scrollDelta.y}');
      rows.value += event.scrollDelta.y;
    },
    child: Focus(
      autofocus: true,
      onKey: (event) {
        log.add('key ${event.combo}');
        return true;
      },
      onPaste: (text) {
        log.add('paste $text');
        return true;
      },
      child: ListenableBuilder(
        listenable: rows,
        builder: (_) {
          builds++;
          return Text('rows ${rows.value}');
        },
      ),
    ),
  );
  return (app: app, log: log, builds: () => builds);
}

Future<void> _idle() => Future<void>.delayed(const Duration(milliseconds: 60));

void _kept() {
  group('runApp keeps wheel reports for the frame', () {
    test('reports from separate reads in one interval merge into one '
        'dispatch and one build', () async {
      final terminal = _WheelTerminal();
      final app = _wheelApp();
      final running = runApp(
        app.app,
        terminal: terminal,
        exitProcess: false,
        environment: const {},
      );
      await terminal.firstFrame.future.timeout(const Duration(seconds: 3));
      await _idle();
      final builds = app.builds();
      final frames = terminal.frames;
      // A frame is due once the first read keeps its report: the rest come
      // before it fires, each in its own read.
      for (var i = 0; i < 5; i++) {
        terminal.source.add('\x1b[<65;5;5M');
      }
      await _idle();
      expect(app.log, ['wheel 4 5']);
      expect(app.builds() - builds, 1);
      expect(terminal.frames - frames, 1);
      await terminal.source.close();
      await running;
    });

    test(
      'a key, paste or click between wheel reports keeps input order',
      () async {
        final terminal = _WheelTerminal();
        final app = _wheelApp();
        final running = runApp(
          app.app,
          terminal: terminal,
          exitProcess: false,
          environment: const {},
        );
        await terminal.firstFrame.future.timeout(const Duration(seconds: 3));
        await _idle();
        for (final read in [
          '\x1b[<65;5;5M',
          '\x1b[<65;5;5M',
          'x',
          '\x1b[<65;5;5M',
          '\x1b[200~p\x1b[201~',
          '\x1b[<65;5;5M',
          '\x1b[<0;3;5M',
          '\x1b[<65;5;5M',
        ]) {
          terminal.source.add(read);
        }
        await _idle();
        expect(app.log, [
          'wheel 4 2',
          'key x',
          'wheel 4 1',
          'paste p',
          'wheel 4 1',
          'down 2',
          'wheel 4 1',
        ]);
        await terminal.source.close();
        await running;
      },
    );

    test('suspend drops kept reports', () async {
      final terminal = _WheelTerminal();
      final app = _wheelApp();
      final running = runApp(
        app.app,
        terminal: terminal,
        exitProcess: false,
        environment: const {},
      );
      await terminal.firstFrame.future.timeout(const Duration(seconds: 3));
      await _idle();
      terminal.source.add('\x1b[<65;5;5M');
      terminal.ownership.add(TerminalState.suspended);
      terminal.ownership.add(TerminalState.active);
      await _idle();
      expect(app.log, isEmpty);
      // A report after resuming is dispatched as usual.
      terminal.source.add('\x1b[<64;5;5M');
      await _idle();
      expect(app.log, ['wheel 4 -1']);
      await terminal.source.close();
      await running;
    });

    test('a lone report with no frame due is dispatched at once', () async {
      final terminal = _WheelTerminal();
      final app = _wheelApp();
      final running = runApp(
        app.app,
        terminal: terminal,
        exitProcess: false,
        environment: const {},
      );
      await terminal.firstFrame.future.timeout(const Duration(seconds: 3));
      await _idle();
      // Timers fire by deadline: a report waiting for a full frame interval
      // would not have been dispatched when this one fires.
      List<String>? atInterval;
      Timer(
        const Duration(milliseconds: 16),
        () => atInterval = List.of(app.log),
      );
      terminal.source.add('\x1b[<65;5;5M');
      await _idle();
      expect(atInterval, ['wheel 4 1']);
      await terminal.source.close();
      await running;
    });
  });
}
