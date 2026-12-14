// Remote Control prompts through the hosted ACP session and a later load.
@Tags(['fake_agent'])
library;

import 'package:test/test.dart';

import 'acp_client.dart';
import 'fixtures/fake_harness.dart';

List<Map> _updates(AcpClient client, String sessionId) => [
  for (final params in client.notified('session/update'))
    if (params['sessionId'] == sessionId) params['update'] as Map,
];

void main() {
  group('CHD-663 tester: hosted remote relay', () {
    test(
      'live remote chunks and saved load reach the upstream client in order',
      () async {
        final client = AcpClient(flags: ['--adapter', 'claude']);
        await client.initialize();
        final sessionId = await client.newSession();
        final answered = await client.request('session/prompt', {
          'sessionId': sessionId,
          'prompt': [
            {'type': 'text', 'text': 'remoteprompt'},
          ],
        });
        expect((answered['result'] as Map)['stopReason'], 'end_turn');
        await client.until(() {
          final humanResults = _updates(client, sessionId).where((update) {
            final meta = update['_meta'];
            return update['sessionUpdate'] == 'usage_update' &&
                meta is Map &&
                meta['_claude/origin'] is Map &&
                (meta['_claude/origin'] as Map)['kind'] == 'human';
          });
          return humanResults.length == 2 ? true : null;
        });
        final live = _updates(client, sessionId);
        final messages = live
            .where(
              (u) =>
                  u['sessionUpdate'] == 'user_message_chunk' ||
                  u['sessionUpdate'] == 'agent_message_chunk',
            )
            .toList();
        expect(
          [
            for (final message in messages)
              (message['sessionUpdate'], (message['content'] as Map)['text']),
          ],
          [
            ('agent_message_chunk', 'Remote Control is connected.'),
            ('user_message_chunk', 'Hello'),
            ('user_message_chunk', ' from the phone'),
            ('agent_message_chunk', 'Hello!'),
            ('agent_message_chunk', ' I am here.'),
            ('user_message_chunk', 'How are you?'),
            ('agent_message_chunk', 'Doing well;'),
            ('agent_message_chunk', ' the build is green.'),
          ],
        );
        final prompts = messages
            .where((m) => m['sessionUpdate'] == 'user_message_chunk')
            .toList();
        expect(prompts[0]['messageId'], isA<String>());
        expect(prompts[0]['messageId'], prompts[1]['messageId']);
        expect(prompts[2]['messageId'], isNot(prompts[0]['messageId']));
        expect(prompts.every((p) => !p.containsKey('remote')), isTrue);
        await client.request('session/close', {'sessionId': sessionId});
        final from = client.lines.messages.length;
        final load = client.ask('session/load', {
          'sessionId': sessionId,
          'cwd': client.cwd,
          'mcpServers': <Object?>[],
        });
        final loaded = await client.answer(load);
        expect(loaded, contains('result'));
        final history = [
          for (final message
              in client.lines.messages
                  .skip(from)
                  .takeWhile((m) => m['id'] != load || m.containsKey('method')))
            if (message['method'] == 'session/update')
              (message['params'] as Map)['update'] as Map,
        ];
        final loadedRemote = history
            .where(
              (u) =>
                  u['sessionUpdate'] == 'user_message_chunk' &&
                  u['messageId'] != null,
            )
            .toList();
        expect(loadedRemote, prompts);
        expect(
          [
            for (final update in history)
              if (update['sessionUpdate'] == 'user_message_chunk' ||
                  update['sessionUpdate'] == 'agent_message_chunk')
                (update['content'] as Map)['text'],
          ],
          [
            'remoteprompt',
            ...messages.map((m) => (m['content'] as Map)['text']),
          ],
        );
      },
    );
  }, skip: fakeAgentSkip);
}
