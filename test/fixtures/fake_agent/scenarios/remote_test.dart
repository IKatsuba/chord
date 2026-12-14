import 'dart:async';
import 'dart:convert';

import 'package:fake_async/fake_async.dart';
import 'package:test/test.dart';

import '../options.dart' as options;
import '../rpc.dart';
import '../sessions.dart';
import '../turn.dart';
import 'remote.dart';

final class _Client {
  _Client() {
    connection = Connection.serve(
      input.stream,
      (bytes) {
        final message = jsonDecode(utf8.decode(bytes)) as Map;
        updates.add((message['params'] as Map)['update'] as Map);
      },
      () async {},
      requests: {},
      notifications: {},
    );
  }

  final input = StreamController<List<int>>();
  final updates = <Map>[];
  late final Connection connection;

  /// Each update, as `kind` or `kind:text` for a chunk.
  List<String> get said => [
    for (final update in updates)
      switch (update) {
        {'sessionUpdate': final String kind, 'content': {'text': final text}} =>
          '$kind:$text',
        {
          'sessionUpdate': 'usage_update',
          '_meta': {'_claude/origin': {'kind': final kind}},
        } =>
          'usage_update:$kind',
        {'sessionUpdate': final String kind} => kind,
        _ => '?',
      },
  ];

  void close() {
    connection.close();
    unawaited(input.close());
  }
}

void main() {
  setUp(() => options.args = ['--step-ms', '0']);
  tearDown(() {
    costs.remove('remote');
    remoteTurns.clear();
  });

  Turn turnOf(_Client client) =>
      Turn(client.connection.client, 'remote', Aborter().signal);

  test('remoteprompt sends two prompts from elsewhere once quiet', () {
    fakeAsync((clock) {
      final client = _Client();
      final turn = turnOf(client);
      remote['remoteprompt']!(turn);
      clock.elapse(Duration.zero);
      turn.end();
      clock.elapse(const Duration(seconds: 10));
      expect(client.said, [
        'agent_message_chunk:Remote Control is connected.',
        'user_message_chunk:Hello',
        'user_message_chunk: from the phone',
        'agent_message_chunk:Hello!',
        'agent_message_chunk: I am here.',
        'usage_update:human',
        'user_message_chunk:How are you?',
        'agent_message_chunk:Doing well;',
        'agent_message_chunk: the build is green.',
        'usage_update:human',
      ]);
      // One messageId for each prompt's chunks, another for the next.
      final ids = [
        for (final update in client.updates)
          if (update['sessionUpdate'] == 'user_message_chunk')
            update['messageId'],
      ];
      expect(ids[0], ids[1]);
      expect(ids[2], isNot(ids[0]));
      expect(client.updates[5]['cost'], {'amount': 0.0125, 'currency': 'USD'});
      expect(remoteTurns, isEmpty);
      client.close();
      clock.flushMicrotasks();
      expect(clock.nonPeriodicTimerCount, 0);
    });
  });

  test('a cancel stops a remote turn, which ends with its usage', () {
    fakeAsync((clock) {
      final client = _Client();
      final turn = turnOf(client);
      remote['remoteprompt']!(turn);
      clock.elapse(Duration.zero);
      turn.end();
      clock.elapse(const Duration(milliseconds: 1500 + 250));
      expect(client.said.last, 'agent_message_chunk:Hello!');
      remoteTurns['remote']!.abort();
      clock.elapse(const Duration(milliseconds: 1));
      expect(client.said.sublist(3), [
        'agent_message_chunk:Hello!',
        'usage_update:human',
      ]);
      client.close();
      clock.flushMicrotasks();
    });
  });

  test('remotemid folds a prompt from elsewhere into the running turn', () {
    fakeAsync((clock) {
      final client = _Client();
      final turn = turnOf(client);
      String? stop;
      remote['remotemid']!(turn).then((value) => stop = value);
      clock.elapse(const Duration(seconds: 1));
      expect(stop, 'end_turn');
      expect(turn.usage, turnUsage);
      expect(client.said, [
        'agent_message_chunk:Working on your prompt.',
        'user_message_chunk:Also check the tests',
        'agent_message_chunk: Checked the tests too.',
        'usage_update:human',
      ]);
      client.close();
      clock.flushMicrotasks();
    });
  });

  test('remoteafter answers the remote prompt after the turn ends', () {
    fakeAsync((clock) {
      final client = _Client();
      final turn = turnOf(client);
      remote['remoteafter']!(turn);
      clock.elapse(const Duration(seconds: 1));
      expect(client.said, hasLength(4));
      turn.end();
      clock.elapse(const Duration(seconds: 2));
      expect(client.said, [
        'agent_message_chunk:Working on your prompt.',
        'user_message_chunk:Then run the tests',
        'agent_message_chunk: Done with yours.',
        'usage_update:human',
        'agent_message_chunk:The tests pass.',
        'agent_message_chunk: All 12 of them.',
        'usage_update:human',
      ]);
      client.close();
      clock.flushMicrotasks();
      expect(clock.nonPeriodicTimerCount, 0);
    });
  });
}
