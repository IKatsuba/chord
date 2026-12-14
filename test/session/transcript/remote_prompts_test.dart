// Prompts the person sent from elsewhere through Claude's Remote Control
// (CHD-663): drawn as typed prompts, in order with the replies.
import 'package:chord/acp/schema.dart' as acp;
import 'package:chord/session/transcript/types.dart';
import 'package:test/test.dart';

import 'fold.dart';

/// A `user_message_chunk` of [text], reported as a remote prompt unless
/// [remote] is false.
UpdateAction _heard(
  String turnId,
  String text, {
  String? messageId,
  bool remote = true,
  String? subagentId,
}) => UpdateAction(
  turnId,
  acp.SessionUpdate.fromJson({
    'sessionUpdate': 'user_message_chunk',
    'content': {'type': 'text', 'text': text},
    'messageId': ?messageId,
  }),
  remote: remote,
  subagentId: subagentId,
);

List<Object?> _entries(List<TranscriptAction> actions) =>
    described(fold(actions))['entries']! as List<Object?>;

void main() {
  test('a remote prompt is a prompt entry, its chunks joined', () {
    final state = fold([
      const CycleStartedAction('c1', 100),
      _heard('c1', 'Hello', messageId: 'm1'),
      _heard('c1', ' from the phone', messageId: 'm1'),
      say('c1', 'Hello!'),
      say('c1', ' I am here.'),
    ]);
    expect(described(state)['entries'], [
      {'turnId': 'c1', 'kind': 'user', 'text': 'Hello from the phone'},
      {'turnId': 'c1', 'kind': 'assistant', 'text': 'Hello! I am here.'},
    ]);
    final prompt = state.entries.first as UserEntry;
    // Drawn as a typed prompt is: from nobody.
    expect(prompt.from, isNull);
    expect(prompt.messageId, 'm1');
  });

  test('prompts of different messages are separate entries', () {
    expect(
      _entries([
        _heard('c1', 'One', messageId: 'm1'),
        _heard('c1', 'Two', messageId: 'm2'),
      ]),
      [
        {'turnId': 'c1', 'kind': 'user', 'text': 'One'},
        {'turnId': 'c1', 'kind': 'user', 'text': 'Two'},
      ],
    );
  });

  test('chunks with no messageId are never joined', () {
    expect(_entries([_heard('c1', 'One'), _heard('c1', 'Two')]), hasLength(2));
  });

  test('a reply between chunks of one message starts a new prompt', () {
    expect(
      _entries([
        _heard('c1', 'One', messageId: 'm1'),
        say('c1', 'Reply'),
        _heard('c1', 'More', messageId: 'm1'),
      ]),
      [
        {'turnId': 'c1', 'kind': 'user', 'text': 'One'},
        {'turnId': 'c1', 'kind': 'assistant', 'text': 'Reply'},
        {'turnId': 'c1', 'kind': 'user', 'text': 'More'},
      ],
    );
  });

  test('a remote prompt during chord\'s own turn lands in order under it', () {
    final actions = [
      const PromptAction('t1', 'Fix it', 100),
      say('t1', 'Working on your prompt.'),
      _heard('t1', 'Also check the tests', messageId: 'm1'),
      say('t1', ' Checked the tests too.'),
    ];
    expect(_entries(actions), [
      {'turnId': 't1', 'kind': 'user', 'text': 'Fix it'},
      {'turnId': 't1', 'kind': 'assistant', 'text': 'Working on your prompt.'},
      {'turnId': 't1', 'kind': 'user', 'text': 'Also check the tests'},
      {'turnId': 't1', 'kind': 'assistant', 'text': ' Checked the tests too.'},
    ]);
    // The prompt draws; the turn running stays chord's.
    expect(describedTurn(fold(actions).turn), {
      'status': 'working',
      'turnId': 't1',
      'since': 100,
    });
  });

  test('a user chunk not reported as remote draws nothing', () {
    final before = fold([const PromptAction('t1', 'Hi', 100)]);
    final after = fold([_heard('t1', 'Hi', remote: false)], before);
    expect(identical(before, after), isTrue);
  });

  test('a subagent\'s user chunk stays its own work, never a prompt', () {
    final entries = _entries([
      const PromptAction('t1', 'Hi', 100),
      _heard('t1', 'child prompt', messageId: 'm1', subagentId: 'a'),
    ]);
    expect(
      entries.where((entry) => (entry! as Map)['kind'] == 'user'),
      hasLength(1),
    );
  });

  UpdateAction block(Map<String, Object?> content, [String? id]) =>
      UpdateAction(
        'c1',
        acp.SessionUpdate.fromJson({
          'sessionUpdate': 'user_message_chunk',
          'content': content,
          'messageId': ?id,
        }),
        remote: true,
      );
  const image = {'type': 'image', 'data': '', 'mimeType': 'image/png'};

  test('an image-only prompt is drawn as a typed one with an image', () {
    expect(_entries([block(image, 'm1')]), [
      {'turnId': 'c1', 'kind': 'user', 'text': '[Image #1]'},
    ]);
  });

  test('images follow the words, as replay writes a prompt with images', () {
    expect(
      _entries([
        block(image, 'm1'),
        block({'type': 'text', 'text': 'Look at'}, 'm1'),
        block({'type': 'text', 'text': ' these'}, 'm1'),
        block(image, 'm1'),
      ]),
      [
        {
          'turnId': 'c1',
          'kind': 'user',
          'text': 'Look at these [Image #1] [Image #2]',
        },
      ],
    );
  });

  test('a resource gives its URI, audio its mark, another kind nothing', () {
    expect(
      _entries([
        block({
          'type': 'resource',
          'resource': {'uri': 'file:///a.md', 'text': 'x'},
        }, 'm1'),
        block({'type': 'audio', 'data': '', 'mimeType': 'audio/wav'}, 'm1'),
      ]),
      [
        {'turnId': 'c1', 'kind': 'user', 'text': 'file:///a.md[audio]'},
      ],
    );
    final before = fold([const CycleStartedAction('c1', 100)]);
    final after = fold([
      block({'type': 'resource_link', 'uri': 'x', 'name': 'x'}),
    ], before);
    expect(identical(before, after), isTrue);
  });

  group('CHD-663 tester: remote prompt reduction', () {
    test(
      'a thousand chunks keep identity and leave earlier states immutable',
      () {
        final first = fold([_heard('c1', 'start', messageId: 'm1')]);
        final initial = first.entries.single as UserEntry;
        const chunk = '界👩‍💻e\u0301\u001b[31m\n';
        final after = fold([
          for (var i = 0; i < 1000; i++) _heard('c1', chunk, messageId: 'm1'),
        ], first);
        final entry = after.entries.single as UserEntry;
        expect(entry.text, 'start${List.filled(1000, chunk).join()}');
        expect(entry.identity, initial.identity);
        expect(entry.messageId, 'm1');
        expect(entry.from, isNull);
        expect(initial.text, 'start');
        expect(first.entries.single, same(initial));
        expect(entry.heard, (text: entry.text, images: 0));
      },
    );

    test('a reused message id on another turn cannot merge prompts', () {
      final state = fold([
        _heard('c1', 'first', messageId: 'same'),
        _heard('c2', 'second', messageId: 'same'),
        _heard('c2', ' tail', messageId: 'same'),
      ]);
      final entries = state.entries.cast<UserEntry>().toList();
      expect(entries.map((entry) => entry.text), ['first', 'second tail']);
      expect(entries.map((entry) => entry.turnId), ['c1', 'c2']);
      expect(entries[0].identity, isNot(entries[1].identity));
    });

    test('ignored local and child echoes do not contaminate remote text', () {
      final first = fold([_heard('c1', 'start', messageId: 'm1')]);
      final after = fold([
        _heard('c1', 'local echo', messageId: 'm1', remote: false),
        _heard('c1', 'child echo', messageId: 'm1', subagentId: 'child'),
        _heard('c1', ' tail', messageId: 'm1'),
      ], first);
      final prompts = after.entries.whereType<UserEntry>().toList();
      expect(prompts, hasLength(1));
      expect(prompts.single.text, 'start tail');
      expect(prompts.single.identity, first.entries.single.identity);
    });

    test('mixed images keep identity and placeholders across later words', () {
      final first = fold([block(image, 'mixed')]);
      final after = fold([
        block({'type': 'text', 'text': 'See [Image #1]'}, 'mixed'),
        block(image, 'mixed'),
        block({'type': 'text', 'text': ' now'}, 'mixed'),
      ], first);
      final entry = after.entries.single as UserEntry;
      expect(entry.identity, first.entries.single.identity);
      expect(entry.text, 'See [Image #1] now [Image #2]');
      expect(entry.heard, (text: 'See [Image #1] now', images: 2));
      expect((first.entries.single as UserEntry).text, '[Image #1]');
      expect(entry.from, isNull);
    });

    test('empty text cannot make an entry or disturb an existing prompt', () {
      final empty = fold([]);
      expect(fold([_heard('c1', '', messageId: 'm1')], empty), same(empty));
      final first = fold([_heard('c1', 'words', messageId: 'm1')]);
      expect(fold([_heard('c1', '', messageId: 'm1')], first), same(first));
    });
  });
}
