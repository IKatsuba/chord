// /fast against codex-acp 2.16.0's Speed select, played by the fake with
// `--codex-speed`: Standard and Fast toggle, Ultrafast goes back to Standard,
// and a model whose Speed lists no Fast has no fast mode (CHD-669).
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

bool _alive(int pid) => Process.runSync('kill', ['-0', '$pid']).exitCode == 0;

/// A conversation on the fake offering codex's Speed select, up.
Future<({Conversation conversation, List<ConversationEvent> events})>
_up() async {
  final dir = Directory.systemTemp.createTempSync('chord-speed-');
  final pids = <int>[];
  final events = <ConversationEvent>[];
  final connected = Completer<void>();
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

/// The Speed the agent last reported, null when it offers none.
String? _speed(List<ConversationEvent> events) {
  final state = [
    for (final event in events)
      if (event is Connected)
        event.state
      else if (event is AgentStateChanged)
        event.state,
  ].last;
  for (final option in optionsFromConfigOptions(state.configOptions)) {
    if (option.id == 'fast-mode') return option.current;
  }
  return null;
}

/// The notes `/fast` left since [from].
List<(String, bool)> _notes(List<ConversationEvent> events, int from) => [
  for (final event in events.skip(from))
    if (event is SettingNoted && event.command == 'fast')
      (event.text, event.failed),
];

void main() {
  final skip = fakeAgentSkip;

  test(
    '/fast moves Standard to Fast and back, Ultrafast to Standard',
    () async {
      final (:conversation, :events) = await _up();
      expect(_speed(events), 'off');

      var from = events.length;
      await conversation.toggleFast('codex', 'fast-mode');
      expect(_speed(events), 'fast');
      expect(_notes(events, from), [
        ('Setting Speed to Fast…', false),
        ('Fast mode on for Fake Large with a 1M context window', false),
      ]);

      from = events.length;
      await conversation.toggleFast('codex', 'fast-mode');
      expect(_speed(events), 'off');
      expect(_notes(events, from), [
        ('Setting Speed to Standard…', false),
        ('Fast mode off for Fake Large with a 1M context window', false),
      ]);

      // Ultrafast is set only through the options picker, which sets the
      // value it lists.
      await conversation.setOption('fast-mode', 'ultrafast');
      expect(_speed(events), 'ultrafast');
      from = events.length;
      await conversation.toggleFast('codex', 'fast-mode');
      expect(_speed(events), 'off');
      expect(_notes(events, from), [
        ('Setting Speed to Standard…', false),
        ('Fast mode off for Fake Large with a 1M context window', false),
      ]);
    },
    skip: skip,
  );

  test('a model whose Speed lists no Fast has no fast mode; one with only '
      'Standard and Fast toggles', () async {
    final (:conversation, :events) = await _up();

    await conversation.setModel('fake-standard');
    var from = events.length;
    await conversation.toggleFast('codex', 'fast-mode');
    expect(_speed(events), 'off');
    expect(_notes(events, from), [
      ('codex offers no fast mode for Fake Standard.', false),
    ]);

    await conversation.setModel('fake-small');
    from = events.length;
    await conversation.toggleFast('codex', 'fast-mode');
    expect(_speed(events), 'fast');
    expect(_notes(events, from), [
      ('Setting Speed to Fast…', false),
      ('Fast mode on for Fake Small', false),
    ]);
  }, skip: skip);

  test(
    "GPT-6.3 Astra, as codex-acp 2.16.1 offers it: /fast toggles "
    'Standard and Fast, and its efforts reach persistent (CHD-670)',
    () async {
      final (:conversation, :events) = await _up();
      AgentState state() => [
        for (final event in events)
          if (event is Connected)
            event.state
          else if (event is AgentStateChanged)
            event.state,
      ].last;

      await conversation.setModel('gpt-6.3-astra');
      final speed = optionsFromConfigOptions(
        state().configOptions,
      ).firstWhere((option) => option.id == 'fast-mode');
      expect([for (final v in speed.values) v.value], ['off', 'fast']);

      var from = events.length;
      await conversation.toggleFast('codex', 'fast-mode');
      expect(_speed(events), 'fast');
      expect(_notes(events, from), [
        ('Setting Speed to Fast…', false),
        ('Fast mode on for 6.3 Astra', false),
      ]);
      from = events.length;
      await conversation.toggleFast('codex', 'fast-mode');
      expect(_speed(events), 'off');
      expect(_notes(events, from), [
        ('Setting Speed to Standard…', false),
        ('Fast mode off for 6.3 Astra', false),
      ]);

      final efforts = effortsFrom(state().configOptions)!;
      expect(
        [for (final e in efforts.available) e.name],
        ['Low', 'Medium', 'High', 'Xhigh', 'Max', 'Ultra', 'Persistent'],
      );
      await conversation.setOption(efforts.option, 'persistent');
      expect(effortsFrom(state().configOptions)!.current, 'persistent');
    },
    skip: skip,
  );
}
