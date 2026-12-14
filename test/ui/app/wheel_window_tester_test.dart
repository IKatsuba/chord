import 'dart:async';

import 'package:chord/session/start_connection.dart';
import 'package:chord/session/transcript/types.dart' as model;
import 'package:chord/ui/app/state.dart';
import 'package:chord/ui/app/window.dart';
import 'package:chord/ui/start_state.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import 'window_layout_test.dart' show launch;

class _Terminal extends Terminal {
  _Terminal(this.size);
  @override
  final Size size;
  final source = StreamController<String>(sync: true);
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
      scheduleMicrotask(() => source.add('\x1b]11;#000000\x07'));
    } else if (bytes == '\x1b[c') {
      scheduleMicrotask(() => source.add('\x1b[?1;2c'));
    }
  }
}

StartConnection _seed() =>
    StartConnection(command: 'unused', cwd: '.')
      ..app.value = AppState(
        start: const StartState(phase: StartPhase.connected),
        transcript: model.Transcript(
          entries: [
            for (var i = 0; i < 1000; i++)
              model.UserEntry('row$i', 'Named transcript row $i 界👩‍💻é'),
          ],
        ),
      );

void main() {
  group('tester: cross-read wheel in a long chord window', () {
    for (final size in [const Size(120, 40), const Size(80, 24)]) {
      test(
        'a thousand single-report reads reach their summed offset at $size',
        () async {
          final terminal = _Terminal(size);
          final connection = _seed();
          addTearDown(connection.close);
          addTearDown(terminal.source.close);
          final mounted = Completer<void>();
          late BuildContext context;
          final running = runApp(
            Builder(
              builder: (c) {
                context = c;
                if (!mounted.isCompleted) mounted.complete();
                return TranscriptWindow(launch: launch, connection: connection);
              },
            ),
            terminal: terminal,
            exitProcess: false,
            handleSignals: false,
            environment: const {},
          );
          await mounted.future.timeout(const Duration(seconds: 3));
          await Future<void>.delayed(const Duration(milliseconds: 60));
          final before = connection.app.value.scroll.offset;
          for (var i = 0; i < 1000; i++) {
            terminal.source.add('\x1b[<64;1;1M');
          }
          // A key forces the kept run to dispatch first, then edits the draft.
          terminal.source.add('draft');
          expect(connection.app.value.scroll.offset, before - 1000);
          expect(connection.app.value.draft, 'draft');
          for (var i = 0; i < 37; i++) {
            terminal.source.add('\x1b[<65;1;1M');
          }
          await Future<void>.delayed(const Duration(milliseconds: 60));
          expect(connection.app.value.scroll.offset, before - 963);
          expect(connection.app.value.draft, 'draft');
          exitApp(context);
          await running.timeout(const Duration(seconds: 3));
        },
      );

      testWidgets('scroll, resize and focus preserve editable draft at $size', (
        t,
      ) async {
        final connection = _seed();
        addTearDown(connection.close);
        await t.pumpWidget(
          TranscriptWindow(launch: launch, connection: connection),
          size: size,
        );
        await t.type('draft 界👩‍💻é');
        final focus = t.focusManager.primaryFocus;
        final before = connection.app.value.scroll.offset;
        for (var i = 0; i < 40; i++) {
          t.host.handleMouse(
            const MouseEvent(
              MouseEventKind.wheel,
              position: Offset.zero,
              scrollDelta: Offset(0, -1),
            ),
          );
        }
        await t.pump();
        expect(connection.app.value.scroll.offset, before - 40);
        await t.resize(
          size == const Size(80, 24) ? const Size(120, 40) : const Size(80, 24),
        );
        expect(t.focusManager.primaryFocus, same(focus));
        await t.type('!');
        expect(connection.app.value.draft, 'draft 界👩‍💻é!');
        expect(t.screen, shows('draft 界👩‍💻é!'));
        await t.press('ctrl+c');
        expect(connection.app.value.draft, isEmpty);
        await t.press('ctrl+d');
        expect(t.exitRequested, isTrue);
      });
    }
  });
}
