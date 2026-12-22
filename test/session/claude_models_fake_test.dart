// Opus 5.6 and Sonnet 5.6 as claude-agent-acp 0.119.1 lists them, played by
// the fake with `--claude-models`: the picker's rows, each model's six
// efforts, and /fast only on the default row, Opus 5.5 (CHD-670).
@Tags(['fake_agent'])
library;

import 'dart:async';
import 'dart:io';

import 'package:chord/session/agent_state.dart';
import 'package:chord/session/conversation.dart';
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

/// The notes `/fast` left since [from].
List<(String, bool)> _notes(List<ConversationEvent> events, int from) => [
  for (final event in events.skip(from))
    if (event is SettingNoted && event.command == 'fast')
      (event.text, event.failed),
];

void main() {
  final skip = fakeAgentSkip;

  test(
    'the picker lists Opus 5.6 and Sonnet 5.6 after the default row, Opus '
    '5.5; each offers six efforts, and only the default row offers /fast',
    () async {
      final (:conversation, :events) = await _up();
      final models = modelsFrom(
        _state(events).configOptions,
        _state(events).models,
      )!;
      expect(models.current, 'default');
      expect(
        [for (final model in models.available) (model.id, model.name)],
        [
          ('default', 'Default (recommended)'),
          ('opus', 'Opus 5.6'),
          ('sonnet', 'Sonnet 5.6'),
        ],
      );
      const sixEfforts = ['Default', 'Low', 'Medium', 'High', 'Xhigh', 'Max'];
      List<String> efforts() => [
        for (final e in effortsFrom(_state(events).configOptions)!.available)
          e.name,
      ];
      expect(efforts(), sixEfforts);

      var from = events.length;
      await conversation.toggleFast('claude', 'fast');
      expect(_notes(events, from), [
        ('Setting Fast mode to On…', false),
        ('Fast mode on for Default (recommended)', false),
      ]);

      for (final (id, name) in [
        ('opus', 'Opus 5.6'),
        ('sonnet', 'Sonnet 5.6'),
      ]) {
        await conversation.setModel(id);
        expect(
          modelsFrom(
            _state(events).configOptions,
            _state(events).models,
          )!.current,
          id,
        );
        expect(efforts(), sixEfforts, reason: name);
        from = events.length;
        await conversation.toggleFast('claude', 'fast');
        expect(_notes(events, from), [
          ('claude offers no fast mode for $name.', false),
        ]);
      }

      final effort = effortsFrom(_state(events).configOptions)!;
      await conversation.setOption(effort.option, 'max');
      expect(effortsFrom(_state(events).configOptions)!.current, 'max');
    },
    skip: skip,
  );
}
