@Tags(['fake_agent'])
library;

import 'dart:async';
import 'dart:io';

import 'package:chord/session/agent_state.dart';
import 'package:chord/session/conversation.dart';
import 'package:chord/session/config.dart';
import 'package:chord/session/efforts.dart';
import 'package:chord/session/models.dart';
import 'package:chord/session/session.dart';
import 'package:test/test.dart';

import 'session_fake.dart';

bool _alive(int pid) => Process.runSync('kill', ['-0', '$pid']).exitCode == 0;

/// A conversation on the fake offering claude-agent-acp 0.119.1's models, up.
Future<({Conversation conversation, List<ConversationEvent> events})>
_up() async {
  final dir = Directory.systemTemp.createTempSync('chord-claude-models-');
  final pids = <int>[];
  final events = <ConversationEvent>[];
  final connected = Completer<void>();
  final conversation = Conversation(
    ({required onTraffic, required cancellationToken}) => openSession(
      agent: 'fake',
      command: fakeAgentCommand(null, ['--claude-models']),
      cwd: dir.path,
      open: fakeSessionOpener(pids.add),
      onTraffic: onTraffic,
      cancellationToken: cancellationToken,
    ),
  );
  conversation.listen((event) {
    events.add(event);
    if (event is Connected && !connected.isCompleted) connected.complete();
  });
  addTearDown(() async {
    await conversation.close();
    expect(pids.where(_alive), isEmpty, reason: 'the agent is running');
    dir.deleteSync(recursive: true);
  });
  conversation.start();
  await connected.future.timeout(const Duration(seconds: 20));
  return (conversation: conversation, events: events);
}

AgentState _state(List<ConversationEvent> events) => [
  for (final event in events)
    if (event is Connected)
      event.state
    else if (event is AgentStateChanged)
      event.state,
].last;

void main() {
  group('tester: Claude model settings isolation', () {
    test('every effort round-trips without changing another session', () async {
      final first = await _up();
      final second = await _up();
      AgentState firstState() => _state(first.events);
      AgentState secondState() => _state(second.events);
      String? model(AgentState state) =>
          modelsFrom(state.configOptions, state.models)!.current;
      String fast(AgentState state) => optionsFromConfigOptions(
        state.configOptions,
      ).firstWhere((option) => option.id == 'fast').current;

      expect(effortsFrom(firstState().configOptions)!.current, 'medium');
      await second.conversation.setModel('sonnet');
      final secondEffort = effortsFrom(secondState().configOptions)!;
      await second.conversation.setOption(secondEffort.option, 'low');

      await first.conversation.toggleFast('claude', 'fast');
      expect(fast(firstState()), 'on');
      for (final id in ['opus', 'sonnet']) {
        await first.conversation.setModel(id);
        final effort = effortsFrom(firstState().configOptions)!;
        expect(
          [for (final value in effort.available) value.id],
          ['default', 'low', 'medium', 'high', 'xhigh', 'max'],
        );
        expect(
          optionsFromConfigOptions(
            firstState().configOptions,
          ).where((option) => option.id == 'fast'),
          isEmpty,
        );
        for (final value in effort.available) {
          await first.conversation.setOption(effort.option, value.id);
          expect(effortsFrom(firstState().configOptions)!.current, value.id);
          expect(model(firstState()), id);
          expect(model(secondState()), 'sonnet');
          expect(effortsFrom(secondState().configOptions)!.current, 'low');
        }
      }

      await first.conversation.setModel('default');
      final restored = fast(firstState());
      expect(restored, isIn(['on', 'off']));
      await first.conversation.toggleFast('claude', 'fast');
      expect(fast(firstState()), restored == 'on' ? 'off' : 'on');
      expect(model(secondState()), 'sonnet');
      expect(effortsFrom(secondState().configOptions)!.current, 'low');
    }, skip: fakeAgentSkip);
  });
}
