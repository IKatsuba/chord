import 'dart:convert';
import 'dart:io';

import 'package:chord/agents.dart';
import 'package:chord/cli.dart';
import 'package:chord/cost_counts.dart';
import 'package:chord/session/sessions.dart';
import 'package:path/path.dart' as p;
import 'package:test/test.dart';

import 'session/reopen_session_test.dart' as memory;

void main() {
  group('tester CHD-643: an override needs an explicit name', () {
    late Directory root;
    late String home, cwd;
    setUp(() async {
      root = await Directory.systemTemp.createTemp('chord-command-name-');
      home = p.join(root.path, 'home');
      cwd = p.join(root.path, 'work');
      await Directory(cwd).create();
      final settings = File(p.join(home, '.config', 'chord', 'settings.json'));
      await settings.parent.create(recursive: true);
      await settings.writeAsString(
        jsonEncode({
          'agent': 'claude',
          'agents': {
            'claude': {
              'model': 'claude-only-model',
              'effort': 'high',
              'permissionMode': 'plan',
              'mcpServers': false,
            },
          },
        }),
      );
      addTearDown(() => root.delete(recursive: true));
    });

    for (final (label, args) in [
      ('window', ['--agent-command', 'x --acp']),
      ('window equals form', ['--agent-command=x --acp']),
      ('headless', ['--agent-command', 'x --acp', '-p', 'hello']),
      ('ACP server', ['acp', '--agent-command', 'x --acp']),
    ]) {
      test('$label refuses even when settings select claude', () async {
        final out = StringBuffer(), err = StringBuffer();
        final transport = memory.Memory();
        final outcome = await runCli(
          args,
          stdout: out,
          stderr: err,
          cwd: cwd,
          home: home,
          environment: {'HOME': home},
          stdinTTY: true,
          stdoutTTY: true,
          readPiped: () async => '',
          lookup: (_) async => null,
          open: transport.open,
        );
        expect(outcome.code, 2);
        expect(outcome.launch, isNull);
        expect(outcome.acp, isNull);
        expect('$err', contains('--agent-command'));
        expect('$err', contains('chord <name> --agent-command "..."'));
        // ACP stdout is reserved for its protocol, even on usage errors.
        expect('$out', label == 'ACP server' ? isEmpty : '$chordHelp\n');
        expect(transport.requests, isEmpty);
      });
    }

    for (final suffix in [
      ['--continue'],
      ['--resume', 'real-claude'],
      ['--resume'],
    ]) {
      test(
        'refuses before reading or picking Claude history $suffix',
        () async {
          var reads = 0, picks = 0, lookups = 0;
          final err = StringBuffer();
          final outcome = await runCli(
            ['--agent-command', 'x', ...suffix],
            stdout: StringBuffer(),
            stderr: err,
            cwd: cwd,
            home: home,
            environment: {'HOME': home},
            stdinTTY: true,
            stdoutTTY: true,
            lookup: (_) async {
              lookups++;
              return null;
            },
            readSessionRecords: () async {
              reads++;
              return [
                SessionRecord(
                  path: 'real-claude.jsonl',
                  sessionId: 'real-claude',
                  agent: 'claude',
                  cwd: cwd,
                  lastUsedAt: 10,
                  prompt: 'a real Claude session',
                ),
              ];
            },
            pickResume:
                ({
                  required sessions,
                  required agent,
                  required version,
                  required directory,
                  required cwd,
                  required home,
                }) async {
                  picks++;
                  return null;
                },
          );
          expect(
            reads,
            0,
            reason: 'an unnamed command must not inspect history',
          );
          expect(picks, 0);
          expect(lookups, 0);
          expect(outcome.code, 2);
          expect(outcome.launch, isNull);
          expect('$err', contains('chord <name> --agent-command "..."'));
        },
      );
    }

    test('refusal exposes no child launcher for Claude', () async {
      final outcome = await runCli(
        ['--agent-command', 'x'],
        stdout: StringBuffer(),
        stderr: StringBuffer(),
        cwd: cwd,
        home: home,
        environment: {'HOME': home},
        lookup: (_) async => null,
      );
      expect(outcome.launch?.childStart, isNull);
      expect(outcome.launch, isNull);
      expect(outcome.acp, isNull);
    });

    test(
      'a named custom command has no Claude policy and leaves Claude reachable',
      () async {
        final err = StringBuffer();
        final outcome = await runCli(
          ['my-agent', '--agent-command', 'x'],
          stdout: StringBuffer(),
          stderr: err,
          cwd: cwd,
          home: home,
          environment: {'HOME': home},
          lookup: (_) async => null,
          fakeRuntimes: false,
        );
        expect(outcome.code, 0);
        expect('$err', isEmpty);
        final launch = outcome.launch!;
        expect(launch.name, 'my-agent');
        expect(launch.agent, isNull);
        expect(agentStart(launch).command, 'x');
        expect(launch.starting.model, isNull);
        expect(launch.starting.effort, isNull);
        expect(launch.starting.mode, isNull);
        expect(launch.noMcpServers, isFalse);
        expect(costCountOf(launch.name), isNull);
        expect(findAgent(launch.name)?.fastOption, isNull);
        expect(launch.childStart!('my-agent')!.command, 'x');
        expect(
          launch.childStart!('claude')!.command,
          findAgent('claude')!.start.command,
        );
      },
    );
  });
}
