@Tags(['fake_agent'])
library;

import 'dart:async';
import 'dart:io';

import 'package:chord/session/agent_state.dart';
import 'package:chord/session/config.dart';
import 'package:chord/session/conversation.dart';
import 'package:chord/session/efforts.dart';
import 'package:chord/session/session.dart';
import 'package:test/test.dart';

import 'session_fake.dart';

void main() {
  group('tester: Astra settings across sessions', () {
    test(
      'all effort values round-trip without changing another session',
      () async {
        final first = await _up();
        final second = await _up();
        await first.conversation.setModel('gpt-6.3-astra');
        await second.conversation.setModel('gpt-6.3-astra');
        final secondEffort = effortsFrom(second.state().configOptions)!;
        await second.conversation.setOption(secondEffort.option, 'low');

        final effort = effortsFrom(first.state().configOptions)!;
        expect(
          [for (final value in effort.available) value.id],
          ['low', 'medium', 'high', 'xhigh', 'max', 'ultra', 'persistent'],
        );
        for (final value in effort.available) {
          await first.conversation.setOption(effort.option, value.id);
          expect(effortsFrom(first.state().configOptions)!.current, value.id);
          expect(effortsFrom(second.state().configOptions)!.current, 'low');
        }

        await first.conversation.toggleFast('codex', 'fast-mode');
        String speed(AgentState state) => optionsFromConfigOptions(
          state.configOptions,
        ).firstWhere((option) => option.id == 'fast-mode').current;
        expect(speed(first.state()), 'fast');
        expect(speed(second.state()), 'off');
        expect(effortsFrom(first.state().configOptions)!.current, 'persistent');
      },
      skip: fakeAgentSkip,
    );
  });
}

Future<({Conversation conversation, AgentState Function() state})> _up() async {
  final dir = Directory.systemTemp.createTempSync('astra-tester-');
  final pids = <int>[];
  final connected = Completer<void>();
  late AgentState state;
  final conversation = Conversation(
    ({required onTraffic, required cancellationToken}) => openSession(
      agent: 'fake',
      command: fakeAgentCommand(null, ['--codex-speed']),
      cwd: dir.path,
      open: fakeSessionOpener(pids.add),
      onTraffic: onTraffic,
      cancellationToken: cancellationToken,
    ),
  );
  conversation.listen((event) {
    if (event is Connected) {
      state = event.state;
      if (!connected.isCompleted) connected.complete();
    } else if (event is AgentStateChanged) {
      state = event.state;
    }
  });
  addTearDown(() async {
    await conversation.close();
    expect(
      pids.where(
        (pid) => Process.runSync('kill', ['-0', '$pid']).exitCode == 0,
      ),
      isEmpty,
      reason: 'the fake agent must exit',
    );
    dir.deleteSync(recursive: true);
  });
  conversation.start();
  await connected.future.timeout(const Duration(seconds: 20));
  return (conversation: conversation, state: () => state);
}
