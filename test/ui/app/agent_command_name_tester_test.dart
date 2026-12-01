import 'dart:convert';
import 'dart:io';

import 'package:chord/cli.dart';
import 'package:chord/session/launch_connection.dart';
import 'package:chord/session/record.dart';
import 'package:chord/session/sessions.dart';
import 'package:chord/ui/start.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import '../../session/recording_start_test.dart' show connected, idle;
import '../../session/reopen_session_test.dart' as memory;

void main() {
  group('tester CHD-643: command identity reaches records and the window', () {
    late Directory root;
    setUp(() async {
      root = await Directory.systemTemp.createTemp('chord-command-window-');
      addTearDown(() => root.delete(recursive: true));
    });

    Future<CliOutcome> invoke({bool named = false}) => runCli(
      [if (named) 'my-agent', '--agent-command', 'x'],
      stdout: StringBuffer(),
      stderr: StringBuffer(),
      cwd: root.path,
      home: null,
      environment: const {},
      lookup: (_) async => null,
      stateDirectory: () => root.path,
    );

    test('an unnamed invocation cannot write a Claude record', () async {
      final outcome = await invoke();
      final launch = outcome.launch;
      if (launch != null) {
        final transport = memory.Memory();
        final connection = startLaunchConnection(
          launch,
          cwd: root.path,
          open: transport.open,
          stateDirectory: () => root.path,
        );
        addTearDown(connection.close);
        await connected(connection);
        connection.conversation.send('identity probe');
        await idle(connection);
        await connection.close();
      }
      final directory = Directory(recordsDir(root.path));
      final records = await directory.exists()
          ? await readRecords(root.path)
          : <SessionRecord>[];
      expect(
        records.map((record) => record.agent),
        isEmpty,
        reason: 'a refused invocation must never create a session record',
      );
      expect(outcome.code, 2);
    });

    test('a named command records and resumes only its own identity', () async {
      final outcome = await invoke(named: true);
      expect(outcome.code, 0);
      final transport = memory.Memory();
      final connection = startLaunchConnection(
        outcome.launch!,
        cwd: root.path,
        open: transport.open,
        stateDirectory: () => root.path,
      );
      addTearDown(connection.close);
      await connected(connection);
      connection.conversation.send('custom history');
      await idle(connection);
      final path = (connection.recording as FileRecording).path!;
      await connection.close();
      final header = jsonDecode((await File(path).readAsLines()).first) as Map;
      expect(header['agent'], 'my-agent');
      final records = await readRecords(root.path);
      final withClaude = [
        ...records,
        SessionRecord(
          path: 'real-claude.jsonl',
          sessionId: 'claude-id',
          agent: 'claude',
          cwd: root.path,
          lastUsedAt: 999999999999999,
          prompt: 'newer Claude history',
        ),
      ];
      final own = latestSession(withClaude, agent: 'my-agent', cwd: root.path);
      expect(own.sessionId, connection.conversation.resumable!.sessionId);
      expect(
        earlierSessions(
          withClaude,
          agent: 'my-agent',
        ).map((row) => row.resume.sessionId),
        [own.sessionId],
      );
      expect(
        () => sessionById(
          withClaude,
          'claude-id',
          agent: 'my-agent',
          cwd: root.path,
        ),
        throwsA(isA<ResumeError>()),
      );
    });

    for (final size in [const Size(120, 40), const Size(80, 24)]) {
      testWidgets(
        'an unnamed invocation cannot open a Claude window at $size',
        (t) async {
          final outcome = await invoke();
          var opened = false;
          if (outcome.launch case final launch?) {
            final connection = startLaunchConnection(
              launch,
              cwd: root.path,
              open: memory.Memory().open,
              stateDirectory: () => root.path,
            );
            addTearDown(connection.close);
            await connected(connection);
            await t.pumpWidget(
              StartWindow(launch: launch, connection: connection),
              size: size,
            );
            opened = true;
            printOnFailure(t.screen.lines.join('\n'));
          }
          expect(
            opened,
            isFalse,
            reason: 'usage refusal must precede mounting the window',
          );
          expect(outcome.code, 2);
        },
      );

      testWidgets('a named command draws its own fake-backed window at $size', (
        t,
      ) async {
        final outcome = await invoke(named: true);
        expect(outcome.code, 0);
        final connection = startLaunchConnection(
          outcome.launch!,
          cwd: root.path,
          open: memory.Memory().open,
          stateDirectory: () => root.path,
        );
        addTearDown(connection.close);
        await connected(connection);
        await t.pumpWidget(
          StartWindow(launch: outcome.launch!, connection: connection),
          size: size,
        );
        expect(t.screen, shows('my-agent'));
        expect(t.screen, isNot(shows('claude')));
        expect(t.screen, isNot(shows('Drawing failed')));
      });
    }
  });
}
