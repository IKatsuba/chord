// A prompt sent from elsewhere through Claude's Remote Control (CHD-663)
// in chord's record: kept with its remote turn, replayed and resumed as it
// was drawn live, and handed to a `chord acp` client on a load.
import 'package:chord/acp/schema.dart' as acp;
import 'package:chord/session/conversation.dart';
import 'package:chord/session/record.dart';
import 'package:chord/session/replay.dart';
import 'package:chord/session/transcript/entries.dart' show replayTranscript;
import 'package:chord/session/transcript/types.dart';
import 'package:chord/session/upstream.dart';
import 'package:test/test.dart';

import 'recording_test.dart' show lines, opening, update;

Transcribed _heard(String text, {bool remote = true}) => Transcribed(
  UpdateAction(
    'c1',
    acp.SessionUpdate.fromJson({
      'sessionUpdate': 'user_message_chunk',
      'messageId': 'm1',
      'content': {'type': 'text', 'text': text},
    }),
    remote: remote,
  ),
);

/// The lines a remote turn writes: its prompt in two chunks, a reply.
Future<List<Map<String, Object?>>> _recorded({bool remote = true}) async {
  final writes = <String>[];
  final recording = FileRecording(
    'state',
    failed: fail,
    uuid: () => 'fixture',
    now: () => 1,
    append: (path, text) async => writes.add(text),
  );
  recording.opened(opening('id'));
  recording.heard(const Transcribed(CycleStartedAction('c1', 5)));
  recording.heard(_heard('Hello', remote: remote));
  recording.heard(_heard(' from the phone', remote: remote));
  recording.heard(update('Hello!', 'c1'));
  recording.heard(
    const Transcribed(ResultAction('c1', TurnAnswered(acp.StopReason.endTurn))),
  );
  await recording.flushed();
  return lines(writes.join());
}

List<(String, String)> _drawn(Iterable<TranscriptAction> actions) => [
  for (final entry in replayTranscript(actions).entries)
    switch (entry) {
      UserEntry(:final text) => ('user', text),
      AssistantEntry(:final text) => ('assistant', '$text'),
      _ => ('${entry.runtimeType}', ''),
    },
];

void main() {
  test('the record keeps a remote prompt marked, under its turn', () async {
    final written = await _recorded();
    final updates = [
      for (final line in written)
        if (line['type'] == 'update') line,
    ];
    expect(
      [for (final line in updates) (line['turnId'], line['remote'])],
      [('c1', true), ('c1', true), ('c1', null)],
    );
  });

  test('replayed, the remote prompt draws as it did live, before its '
      'reply', () async {
    final replayed = recordActions(await _recorded()).actions;
    expect(_drawn(replayed), [
      ('user', 'Hello from the phone'),
      ('assistant', 'Hello!'),
    ]);
    expect(
      replayed.whereType<UpdateAction>().where((action) => action.remote),
      hasLength(2),
    );
  });

  test('prepared for a resume across the isolate, it stays remote', () async {
    final prepared = PreparedHistory.fromJson(
      recordActions(await _recorded()).toJson(),
    );
    expect(_drawn(prepared.actions).first, ('user', 'Hello from the phone'));
  });

  test('a user chunk not marked remote still replays as nothing', () async {
    final replayed = recordActions(await _recorded(remote: false)).actions;
    expect(_drawn(replayed), [('assistant', 'Hello!')]);
  });

  test("a load through chord acp hands the remote prompt's chunks to the "
      'client as they came', () async {
    final past = recordActions(await _recorded(), past: true).past!;
    expect(
      [
        for (final event in past)
          if (event case PastUpdate(:final update)) update['sessionUpdate'],
      ],
      ['user_message_chunk', 'user_message_chunk', 'agent_message_chunk'],
    );
    final first = past.whereType<PastUpdate>().first.update;
    expect(first['messageId'], 'm1');
  });

  test("live, chord acp relays a remote prompt's chunk to its client whole, "
      'its messageId kept', () {
    final update = {
      'sessionUpdate': 'user_message_chunk',
      'messageId': 'm1',
      'content': {'type': 'text', 'text': 'Hello'},
    };
    expect(
      mapUpdate(const UpstreamSession.of('s1'), const {}, update).notification,
      {'sessionId': 's1', 'update': update},
    );
  });
}
