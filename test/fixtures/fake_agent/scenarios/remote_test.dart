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
    remoteBusy.clear();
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

  test('a remote turn keeps the session busy until its usage, so a '
      "client's prompt waits for it as in Claude Code", () {
    fakeAsync((clock) {
      final client = _Client();
      final turn = turnOf(client);
      remote['remoteafter']!(turn);
      clock.elapse(Duration.zero);
      // Busy from the play on: the prompt answered first may come next.
      final busy = remoteBusy['remote'];
      expect(busy, isNotNull);
      var freed = false;
      busy!.then((_) => freed = true);
      clock.elapse(const Duration(seconds: 1));
      turn.end();
      clock.elapse(const Duration(milliseconds: 300));
      expect(freed, isFalse);
      clock.elapse(const Duration(seconds: 2));
      expect(freed, isTrue);
      expect(client.said.last, 'usage_update:human');
      expect(remoteBusy, isEmpty);

      remote['remoteprompt']!(turn);
      clock.elapse(const Duration(milliseconds: 1600));
      expect(remoteBusy['remote'], isNotNull);
      clock.elapse(const Duration(seconds: 10));
      expect(remoteBusy, isEmpty);
      client.close();
      clock.flushMicrotasks();
    });
  });

  group('CHD-663 tester: remote protocol boundaries', () {
    test('a burst preserves text chunks and separates subsequent messages', () {
      fakeAsync((clock) {
        final client = _Client();
        final chunks = List.generate(
          1000,
          (i) => '$i 界👩‍💻e\u0301\u001b[31m\n',
        );
        remotePrompt(client.connection.client, 'remote', chunks);
        clock.flushMicrotasks();
        expect(client.updates, hasLength(1000));
        expect([
          for (final update in client.updates)
            (update['content'] as Map)['text'],
        ], chunks);
        final firstId = client.updates.first['messageId'];
        expect(firstId, isA<String>());
        expect(client.updates.map((update) => update['messageId']).toSet(), {
          firstId,
        });
        expect(
          client.updates.every((update) => !update.containsKey('_meta')),
          isTrue,
        );
        remotePrompt(client.connection.client, 'remote', ['next']);
        clock.flushMicrotasks();
        expect(client.updates.last['messageId'], isNot(firstId));
        client.close();
        clock.flushMicrotasks();
        expect(clock.nonPeriodicTimerCount, 0);
      });
    });

    test('cancelling one remote session leaves the other answering', () {
      fakeAsync((clock) {
        final left = _Client();
        final right = _Client();
        final first = Turn(
          left.connection.client,
          'tester-left',
          Aborter().signal,
        );
        final second = Turn(
          right.connection.client,
          'tester-right',
          Aborter().signal,
        );
        remote['remoteprompt']!(first);
        remote['remoteprompt']!(second);
        clock.elapse(Duration.zero);
        first.end();
        second.end();
        clock.elapse(const Duration(milliseconds: 1500));
        expect(remoteTurns.keys, containsAll(['tester-left', 'tester-right']));
        remoteTurns['tester-left']!.abort();
        clock.elapse(const Duration(milliseconds: 700));
        expect(left.said, [
          'agent_message_chunk:Remote Control is connected.',
          'user_message_chunk:Hello',
          'user_message_chunk: from the phone',
          'usage_update:human',
        ]);
        expect(right.said, contains('agent_message_chunk: I am here.'));
        expect(remoteTurns, isEmpty);
        clock.elapse(const Duration(seconds: 5));
        expect(left.said.last, 'usage_update:human');
        expect(right.said.last, 'usage_update:human');
        expect(costs['tester-left'], 0.025);
        expect(costs['tester-right'], 0.025);
        costs.remove('tester-left');
        costs.remove('tester-right');
        left.close();
        right.close();
        clock.flushMicrotasks();
        expect(clock.nonPeriodicTimerCount, 0);
      });
    });

    test('a separate remote answer waits for the client turn to end', () {
      fakeAsync((clock) {
        final client = _Client();
        final turn = turnOf(client);
        remote['remoteafter']!(turn);
        clock.elapse(const Duration(hours: 1));
        expect(client.said, hasLength(4));
        expect(remoteTurns, isEmpty);
        turn.end();
        clock.flushMicrotasks();
        remoteTurns['remote']!.abort();
        clock.elapse(const Duration(seconds: 1));
        expect(client.said, hasLength(5));
        expect(client.said.last, 'usage_update:human');
        expect(remoteTurns, isEmpty);
        expect(costs['remote'], 0.025);
        client.close();
        clock.flushMicrotasks();
        expect(clock.nonPeriodicTimerCount, 0);
      });
    });
  });
}
