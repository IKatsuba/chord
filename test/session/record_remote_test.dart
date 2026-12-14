// A prompt sent from elsewhere through Claude's Remote Control (CHD-663)
// in chord's record: kept with its remote turn, replayed and resumed as it
// was drawn live, and handed to a `chord acp` client on a load.
import 'dart:convert';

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

  group('CHD-663 tester: remote prompt persistence', () {
    test('only boolean true admits an older user chunk as remote', () async {
      for (final mark in [null, false, 'true', 1, true]) {
        final raw = await _recorded();
        for (final line in raw) {
          if (line['type'] == 'update' && line['remote'] == true) {
            line['remote'] = mark;
          }
        }
        final actions = recordActions(raw).actions;
        expect(
          replayTranscript(actions).entries.whereType<UserEntry>(),
          hasLength(mark == true ? 1 : 0),
          reason: 'marker $mark',
        );
      }
    });

    test(
      'a remote marker cannot promote subagent chunks to user prompts',
      () async {
        final raw = await _recorded();
        for (final line in raw) {
          if (line['remote'] == true) line['subagentId'] = 'child';
        }
        final actions = recordActions(raw).actions;
        expect(
          actions.whereType<UpdateAction>().where((a) => a.remote),
          isEmpty,
        );
        expect(
          replayTranscript(actions).entries.whereType<UserEntry>(),
          isEmpty,
        );
      },
    );

    test(
      'history and isolate JSON retain flags, message ids and mixed content',
      () {
        final actions = <TranscriptAction>[
          const CycleStartedAction('c1', 5),
          for (final content in [
            {'type': 'image', 'data': '', 'mimeType': 'image/png'},
            {'type': 'text', 'text': '界👩‍💻e\u0301\u001b[31m\n'},
            {'type': 'audio', 'data': '', 'mimeType': 'audio/wav'},
          ])
            UpdateAction(
              'c1',
              acp.SessionUpdate.fromJson({
                'sessionUpdate': 'user_message_chunk',
                'messageId': 'mixed',
                'content': content,
              }),
              remote: true,
              at: 6,
            ),
          update('answer', 'c1').action,
          const ResultAction('c1', TurnAnswered(acp.StopReason.endTurn)),
        ];
        final expected = _drawn(actions);
        final raw = historyEntries(actions);
        final projected = recordActions(raw).actions;
        final prepared = PreparedHistory.fromJson(
          jsonDecode(
                jsonEncode(
                  PreparedHistory(
                    rawHasPast: true,
                    omitted: false,
                    actions: projected,
                  ).toJson(),
                ),
              )
              as Map<String, Object?>,
        );
        expect(_drawn(projected), expected);
        expect(_drawn(prepared.actions), expected);
        final remote = prepared.actions.whereType<UpdateAction>().where(
          (a) => a.remote,
        );
        expect(remote, hasLength(3));
        for (final action in remote) {
          expect(action.turnId, 'history-c1');
          expect(action.at, 6);
          expect((action.update as acp.ContentChunk).messageId, 'mixed');
          expect(action.subagentId, isNull);
        }
        expect(historyEntries(prepared.actions), historyEntries(projected));
      },
    );

    test(
      'a resumed recording retains remote chunks without a second prompt',
      () async {
        final history = historyEntries(
          recordActions(await _recorded()).actions,
        );
        final writes = <String>[];
        final recording = FileRecording(
          'state',
          failed: fail,
          uuid: () => 'tester-resume',
          now: () => 10,
          append: (_, text) async => writes.add(text),
        );
        recording.opened(opening('resumed', history: history));
        recording.sent('next', 'next prompt', 0, [], 11);
        await recording.flushed();
        final raw = lines(writes.join());
        final entries = _drawn(recordActions(raw).actions);
        expect(entries.where((e) => e.$1 == 'user'), [
          ('user', 'Hello from the phone'),
          ('user', 'next prompt'),
        ]);
        final past = recordActions(raw, past: true).past!;
        final chunks = past.whereType<PastUpdate>().where(
          (e) => e.update['sessionUpdate'] == 'user_message_chunk',
        );
        expect(chunks, hasLength(2));
        expect(chunks.map((e) => (e.update['content'] as Map)['text']), [
          'Hello',
          ' from the phone',
        ]);
      },
    );
  });
}
