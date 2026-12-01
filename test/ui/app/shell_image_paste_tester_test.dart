import 'dart:async';

import 'package:chord/acp/connection.dart';
import 'package:chord/acp/process.dart' show MemoryAgentProcess;
import 'package:chord/cli.dart';
import 'package:chord/images.dart';
import 'package:chord/session/start_connection.dart';
import 'package:chord/shell.dart';
import 'package:chord/ui/app/state.dart';
import 'package:chord/ui/app/window.dart';
import 'package:chord/ui/app/window_fold.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import '../../session/recording_start_test.dart' show connected;
import 'editor_window_test.dart' show EditorTerminal, plainLaunch, settle;
import 'front_routing_test.dart' as routing;

const _pixel = (mediaType: 'image/png', data: 'cGl4', bytes: 3);
const _launch = Launch(
  name: 'memory',
  agent: null,
  agentCommand: 'memory',
  version: 'fixture',
  directory: '/fixture',
);

final class _FinishedShell extends ShellProcess {
  @override
  Future<ShellEnd> get ended => Future.value(const ShellEnd(code: 0));

  @override
  void stop() {}
}

/// Replies in memory; neither the agent nor the shell starts a process.
final class _Fixture {
  _Fixture() {
    process = MemoryAgentProcess(
      onSignal: (_) {
        process.exit();
        process.closeStdout();
        process.closeStderr();
      },
    );
    connection = StartConnection(
      command: 'memory',
      cwd: '/fixture',
      agent: 'memory',
      open:
          ({
            required command,
            env,
            required cwd,
            required onTraffic,
            required onPermission,
            relay,
            cancellationToken,
          }) => connectAgent(
            process,
            onTraffic: (event) {
              onTraffic(event);
              if (event case ChordTraffic(:final message)) {
                final id = message['id'];
                if (id == null) return;
                if (message['method'] == 'session/prompt') {
                  prompts.add(message);
                }
                process.send({
                  'jsonrpc': '2.0',
                  'id': id,
                  'result': switch (message['method']) {
                    'initialize' => {
                      'protocolVersion': 1,
                      'agentCapabilities': {
                        'promptCapabilities': {'image': true},
                      },
                    },
                    'session/prompt' => {'stopReason': 'end_turn'},
                    _ => {'sessionId': 'memory-session'},
                  },
                });
              }
            },
            onPermission: onPermission,
            relay: relay,
            cancellationToken: cancellationToken,
          ),
    )..start();
    addTearDown(() async {
      await connection.close();
      expect(process.exited, isTrue);
    });
  }

  late final MemoryAgentProcess process;
  late final StartConnection connection;
  final commands = <String>[];
  final prompts = <Map<String, Object?>>[];

  Future<void> mount(
    WidgetTester t,
    Size size, {
    ClipboardReader? clipboard,
    ImageFileReader? image,
  }) async {
    await connected(connection);
    await t.pumpWidget(
      TranscriptWindow(
        launch: _launch,
        connection: connection,
        readClipboard: clipboard ?? () async => ImageReadDone(_pixel),
        readImage: image ?? (_) async => _pixel,
        runShell: (command, _) {
          commands.add(command);
          return _FinishedShell();
        },
      ),
      size: size,
    );
  }
}

void main() {
  group('tester CHD-644: delayed image reads cannot rewrite shell text', () {
    for (final size in const [Size(120, 40), Size(80, 24)]) {
      for (final emptyPaste in [false, true]) {
        testWidgets(
          '${emptyPaste ? 'empty paste' : 'Ctrl+V'} finishing after shell entry keeps draft and command at $size',
          (t) async {
            final read = Completer<ImageRead>();
            addTearDown(() {
              if (!read.isCompleted) {
                read.complete(const ImageReadFailed('test finished'));
              }
            });
            var reads = 0;
            final fixture = _Fixture();
            await fixture.mount(
              t,
              size,
              clipboard: () {
                reads++;
                return read.future;
              },
            );
            if (emptyPaste) {
              await t.paste('');
            } else {
              await t.press('ctrl+v');
            }
            expect(reads, 1);
            await t.type('!ls');
            expect(fixture.connection.app.value.bash, isTrue);
            expect(fixture.connection.app.value.draft, 'ls');
            read.complete(ImageReadDone(_pixel));
            await t.pump();
            final shellDraft = fixture.connection.app.value.draft;
            await t.press('enter');
            expect(shellDraft, 'ls');
            expect(fixture.commands, ['ls']);
            expect(fixture.prompts, isEmpty);
            // Q450 decides whether the image remains held; do not pin it here.
          },
        );
      }

      testWidgets(
        'path read finishing into equal text in shell mode keeps draft and command at $size',
        (t) async {
          final read = Completer<ImageData?>();
          addTearDown(() {
            if (!read.isCompleted) read.complete(null);
          });
          var reads = 0;
          final fixture = _Fixture();
          await fixture.mount(
            t,
            size,
            image: (_) {
              reads++;
              return read.future;
            },
          );
          await t.paste('/tmp/shot.png');
          expect(reads, 1);
          await t.press('ctrl+c');
          await t.type('!');
          await t.paste('/tmp/shot.png');
          expect(fixture.connection.app.value.bash, isTrue);
          expect(fixture.connection.app.value.draft, '/tmp/shot.png');
          expect(reads, 1, reason: 'shell paste must not start another read');
          read.complete(_pixel);
          await t.pump();
          final shellDraft = fixture.connection.app.value.draft;
          await t.press('enter');
          expect(shellDraft, '/tmp/shot.png');
          expect(fixture.commands, ['/tmp/shot.png']);
          expect(fixture.prompts, isEmpty);
        },
      );

      testWidgets(
        'switched-away asking session rejects a late image after entering shell mode at $size',
        (t) async {
          final read = Completer<ImageRead>();
          addTearDown(() {
            if (!read.isCompleted) {
              read.complete(const ImageReadFailed('test finished'));
            }
          });
          final commands = <String>[];
          ShellProcess run(String command, ShellOptions _) {
            commands.add(command);
            return _FinishedShell();
          }

          final terminal = EditorTerminal();
          final w = await routing.window(t, size, terminal, runShell: run);
          w.session.images = true;
          var reads = 0;
          await t.pumpWidget(
            TranscriptWindow(
              launch: plainLaunch,
              connection: w.connection,
              terminal: terminal,
              runShell: run,
              readClipboard: () {
                reads++;
                return read.future;
              },
            ),
            size: size,
          );
          routing.show(w.connection, w.child);
          await t.pump();
          await t.press('ctrl+v');
          expect(reads, 1);
          routing.show(w.connection, mainKey);
          await t.pump();
          await t.type('front stays unchanged');
          final fold = w.connection.fold;
          // Only the asking session changes mode while it is hidden.
          fold
            ..dispatch(SessionActed(w.child, const BashModeAction(true)))
            ..dispatch(SessionActed(w.child, const DraftEditedAction('ls', 2)));
          expect(fold.stateOf(w.child)!.bash, isTrue);
          expect(fold.front, mainKey);
          read.complete(ImageReadDone(_pixel));
          await settle(t);
          final shellDraft = fold.stateOf(w.child)!.draft;
          expect(fold.stateOf(mainKey)!.draft, 'front stays unchanged');
          routing.show(w.connection, w.child);
          await t.pump();
          await t.press('enter');
          expect(shellDraft, 'ls');
          expect(commands, ['ls']);
          expect(fold.stateOf(mainKey)!.draft, 'front stays unchanged');
          expect(w.session.turns, isEmpty);
          // Q450 owns held-image policy; only draft/command isolation is pinned.
        },
      );

      for (final (form, text) in [
        ('plain', '/tmp/shot.png'),
        ('multiple', '/tmp/a.png /tmp/b.jpg'),
        ('single quoted', "'/tmp/my shot.png'"),
        ('double quoted', '"/tmp/my shot.png"'),
        ('escaped', r'/tmp/my\ shot.png'),
        ('file URI', 'file:///tmp/my%20shot.png'),
      ]) {
        testWidgets('shell paste preserves $form paths exactly at $size', (
          t,
        ) async {
          final fixture = _Fixture();
          var reads = 0;
          await fixture.mount(
            t,
            size,
            image: (_) async {
              reads++;
              return _pixel;
            },
          );
          await t.type('!open ');
          await t.paste(text);
          await t.pump();
          expect(fixture.connection.app.value.bash, isTrue);
          expect(fixture.connection.app.value.draft, 'open $text');
          expect(fixture.connection.app.value.images, isEmpty);
          expect(reads, 0);
          await t.press('enter');
          expect(fixture.commands, ['open $text']);
          expect(fixture.prompts, isEmpty);
        });
      }
    }
  });
}
