// Prompts sent to a Claude session from elsewhere through Remote Control
// (CHD-663), on a scripted session under fake time: a remote turn is held
// as chord's own (working, Esc stops it, the queue waits), ends on its
// human-origin usage, and one sent during chord's turn draws under it.
// Work after a turn a remote prompt came in is a cycle that holds no queue
// (owner, Q468).
import 'dart:async';
import 'dart:io';

import 'package:chord/session/conversation.dart';
import 'package:chord/session/session.dart';
import 'package:chord/session/transcript/types.dart';
import 'package:chord/ui/app/state.dart';
import 'package:fake_async/fake_async.dart';
import 'package:test/test.dart';

import 'conversation_fake.dart';
import 'session_fake.dart';

/// [events] by kind and turn, `remote` marking a remote prompt's chunk.
List<String> _said(List<ConversationEvent> events) => [
  for (final event in events)
    if (event case Transcribed(:final action))
      switch (action) {
        CycleStartedAction() => 'cycle',
        PromptAction(:final turnId) => 'prompt $turnId',
        UpdateAction(:final turnId, :final update, remote: true) =>
          'remote ${update.kind} $turnId',
        UpdateAction(:final turnId, :final update) => '${update.kind} $turnId',
        CancelAction(:final turnId) => 'cancel $turnId',
        ResultAction(:final turnId, result: TurnAnswered(:final stopReason)) =>
          'result $turnId $stopReason',
        UsageAction() => null,
        _ => '${action.runtimeType}',
      }
    else if (event case Queued(:final turnId))
      'queued $turnId'
    else if (event is QueueWithdrawn)
      'withdrawn',
].nonNulls.toList();

/// The ids chord gave the cycles the events began, in order.
List<String> _cycles(List<ConversationEvent> events) => [
  for (final event in events)
    if (event case Transcribed(action: CycleStartedAction(:final turnId)))
      turnId,
];

const _human = {
  'sessionUpdate': 'usage_update',
  'used': 2000,
  'size': 200000,
  'cost': {'amount': 0.0125, 'currency': 'USD'},
  '_meta': {
    '_claude/origin': {'kind': 'human'},
  },
};

extension on ScriptedSession {
  /// A chunk of a prompt sent from elsewhere, of message [id].
  void remote(String text, String id) => say({
    'sessionUpdate': 'user_message_chunk',
    'messageId': id,
    'content': {'type': 'text', 'text': text},
  });
}

/// A connected Claude conversation whose first turn has answered and
/// settled, quiet since.
Scripted _idle(FakeAsync async, {bool claude = true}) {
  final s = Scripted();
  s.session.ownCycles = claude;
  s.conversation.start();
  async.flushMicrotasks();
  s.conversation.send('build');
  async.flushMicrotasks();
  s.session.turns.single.answer();
  async.elapse(const Duration(seconds: 2));
  return s;
}

Transcript _transcript(Scripted s) =>
    s.events.fold(AppState.starting, reduceApp).transcript;

void main() {
  test('a remote prompt with nothing running is a turn of its own: drawn '
      'as a prompt, working, ended by its human-origin usage', () {
    fakeAsync((async) {
      final s = _idle(async);
      final from = s.events.length;
      s.session.remote('Hello', 'm1');
      s.session.remote(' from the phone', 'm1');
      s.session.chunk('Hello!');
      async.flushMicrotasks();

      final cycle = _cycles(s.events).single;
      expect(_transcript(s).turn, isA<Working>());
      expect((_transcript(s).turn as Working).turnId, cycle);
      final prompt = _transcript(s).entries.whereType<UserEntry>().last;
      expect(
        (prompt.turnId, prompt.text, prompt.from),
        (cycle, 'Hello from the phone', null),
      );

      s.session.say(_human);
      async.flushMicrotasks();
      expect(_said(s.since(from)), [
        'cycle',
        'remote user_message_chunk $cycle',
        'remote user_message_chunk $cycle',
        'agent_message_chunk $cycle',
        'usage_update $cycle',
        'result $cycle end_turn',
      ]);
      expect(_transcript(s).turn, isA<Idle>());
    });
  });

  test('a prompt typed during a remote turn queues and goes once it ends', () {
    fakeAsync((async) {
      final s = _idle(async);
      s.session.remote('Hello', 'm1');
      async.flushMicrotasks();
      final cycle = _cycles(s.events).single;
      final from = s.events.length;

      s.conversation.send('next');
      async.flushMicrotasks();
      expect(s.session.turns, hasLength(1));

      s.session.chunk('Hello!');
      s.session.say(_human);
      async.flushMicrotasks();
      expect(s.session.turns, hasLength(2));
      expect(_said(s.since(from)), [
        'queued turn-2',
        'agent_message_chunk $cycle',
        'usage_update $cycle',
        'result $cycle end_turn',
        'prompt turn-2',
      ]);
    });
  });

  test('Esc stops a remote turn: session/cancel, the turn ends cancelled '
      'and the queue comes back', () {
    fakeAsync((async) {
      final s = _idle(async);
      s.session.remote('Hello', 'm1');
      s.conversation.send('next');
      async.flushMicrotasks();
      final cycle = _cycles(s.events).single;
      final from = s.events.length;

      s.conversation.interrupt();
      async.flushMicrotasks();
      expect(s.session.cancels, 1);
      expect(_said(s.since(from)), [
        'withdrawn',
        'cancel $cycle',
        'result $cycle cancelled',
      ]);

      // The interrupted result's usage ends nothing more.
      s.session.say(_human);
      async.flushMicrotasks();
      expect(_said(s.events).where((e) => e.startsWith('result')), [
        'result turn-1 end_turn',
        'result $cycle cancelled',
      ]);
      expect(s.session.turns, hasLength(1));
    });
  });

  test("a remote prompt during chord's turn, folded into it, draws in order "
      'and starts, queues and ends nothing', () {
    fakeAsync((async) {
      final s = _idle(async);
      s.conversation.send('fix it');
      async.flushMicrotasks();
      final from = s.events.length;
      s.session.chunk('Working.');
      s.session.remote('Also check the tests', 'm1');
      s.session.chunk(' Checked.');
      s.session.say(_human);
      async.flushMicrotasks();
      s.session.turns.last.answer();
      async.flushMicrotasks();

      expect(_cycles(s.events), isEmpty);
      expect(_said(s.since(from)), [
        'agent_message_chunk turn-2',
        'remote user_message_chunk turn-2',
        'agent_message_chunk turn-2',
        'usage_update turn-2',
        'result turn-2 end_turn',
      ]);

      // A prompt typed after goes at once.
      async.elapse(const Duration(seconds: 2));
      s.conversation.send('next');
      async.flushMicrotasks();
      expect(s.session.turns, hasLength(3));
    });
  });

  test("a remote prompt while chord's answered turn waits out its tail "
      'opens a remote turn; the queued prompt waits for it', () {
    fakeAsync((async) {
      final s = _idle(async);
      s.conversation.send('fix it');
      async.flushMicrotasks();
      s.conversation.send('queued');
      async.flushMicrotasks();
      s.session.turns.last.answer();
      async.flushMicrotasks();
      // turn-2 answered; its tail is awaited before turn-3 goes.
      final from = s.events.length;
      s.session.remote('Hello', 'm1');
      async.elapse(const Duration(seconds: 5));
      expect(s.session.turns, hasLength(2));
      final cycle = _cycles(s.events).single;

      s.session.chunk('Hello!');
      s.session.say(_human);
      async.flushMicrotasks();
      expect(s.session.turns, hasLength(3));
      expect(_said(s.since(from)), [
        'cycle',
        'remote user_message_chunk $cycle',
        'result turn-2 end_turn',
        'agent_message_chunk $cycle',
        'usage_update $cycle',
        'result $cycle end_turn',
        'prompt turn-3',
      ]);
    });
  });

  test("an agent that is not Claude's: a user chunk is no remote prompt", () {
    fakeAsync((async) {
      final s = _idle(async, claude: false);
      final from = s.events.length;
      s.session.remote('Hello', 'm1');
      async.flushMicrotasks();
      expect(_cycles(s.events), isEmpty);
      expect(_said(s.since(from)), ['user_message_chunk turn-1']);
    });
  });

  test("a remote prompt during chord's turn that gets its own turn after "
      'it: both human results arrive; its work is a cycle, working and '
      'ended by its own, which holds no typed prompt', () {
    fakeAsync((async) {
      final s = _idle(async);
      s.conversation.send('fix it');
      async.flushMicrotasks();
      final from = s.events.length;
      s.session.remote('Then run the tests', 'm1');
      s.session.chunk('Done with yours.');
      s.session.say(_human);
      async.flushMicrotasks();
      s.session.turns.last.answer();
      async.flushMicrotasks();
      expect(_cycles(s.events), isEmpty);

      // Its work comes within the quiet, and is a cycle at once.
      async.elapse(const Duration(milliseconds: 200));
      s.session.chunk('The tests pass.');
      async.flushMicrotasks();
      final cycle = _cycles(s.events).single;
      expect(_transcript(s).turn, isA<Working>());
      s.session.say(_human);
      async.flushMicrotasks();
      expect(_transcript(s).turn, isA<Idle>());
      expect(_said(s.since(from)), [
        'remote user_message_chunk turn-2',
        'agent_message_chunk turn-2',
        'usage_update turn-2',
        'result turn-2 end_turn',
        'cycle',
        'agent_message_chunk $cycle',
        'usage_update $cycle',
        'result $cycle end_turn',
      ]);
    });
  });

  test('a prompt typed while that cycle runs goes at once and takes it '
      'over', () {
    fakeAsync((async) {
      final s = _idle(async);
      s.conversation.send('fix it');
      async.flushMicrotasks();
      s.session.remote('Then run the tests', 'm1');
      s.session.say(_human);
      s.session.turns.last.answer();
      async.flushMicrotasks();
      s.session.chunk('The tests pass.');
      async.flushMicrotasks();
      expect(_cycles(s.events), hasLength(1));

      s.conversation.send('next');
      async.flushMicrotasks();
      expect(s.session.turns, hasLength(3));
      // Esc then stops chord's turn, not a cycle that is no more.
      expect(_said(s.events).last, 'prompt turn-3');
    });
  });

  test('Esc stops a cycle of work after a turn as it stops any cycle', () {
    fakeAsync((async) {
      final s = _idle(async);
      s.conversation.send('fix it');
      async.flushMicrotasks();
      s.session.remote('Then run the tests', 'm1');
      s.session.turns.last.answer();
      async.flushMicrotasks();
      s.session.chunk('Running them.');
      async.flushMicrotasks();
      final cycle = _cycles(s.events).single;
      s.conversation.interrupt();
      async.flushMicrotasks();
      expect(s.session.cancels, 1);
      expect(_said(s.events).last, 'result $cycle cancelled');
    });
  });

  test('two prompts from the phone and a typed one queued (CHD-663 review '
      'finding 1): the typed prompt goes when the first remote turn ends; '
      "the second's work and human result fold under chord's turn, ending "
      'nothing', () {
    fakeAsync((async) {
      final s = _idle(async);
      s.session.remote('One', 'm1');
      async.flushMicrotasks();
      final first = _cycles(s.events).single;
      s.conversation.send('typed');
      s.session.remote('Two', 'm2');
      s.session.chunk('First.');
      async.flushMicrotasks();
      expect(s.session.turns, hasLength(1));

      s.session.say(_human);
      async.flushMicrotasks();
      expect(s.session.turns, hasLength(2));
      final from = s.events.length;
      s.session.chunk('Second.');
      s.session.say(_human);
      async.flushMicrotasks();
      expect(_cycles(s.events), [first]);
      expect(_transcript(s).turn, isA<Working>());
      expect(_said(s.since(from)), [
        'agent_message_chunk turn-2',
        'usage_update turn-2',
      ]);
      s.session.turns.last.answer();
      async.flushMicrotasks();
      expect(_said(s.events).last, 'result turn-2 end_turn');
    });
  });

  test("two prompts from the phone with nothing typed: the second's work "
      'after the first ends is a cycle that holds no queue', () {
    fakeAsync((async) {
      final s = _idle(async);
      s.session.remote('One', 'm1');
      s.session.chunk('First.');
      s.session.remote('Two', 'm2');
      s.session.say(_human);
      async.flushMicrotasks();
      s.session.chunk('Second.');
      async.flushMicrotasks();
      final cycles = _cycles(s.events);
      expect(cycles, hasLength(2));
      expect(_transcript(s).turn, isA<Working>());
      s.conversation.send('typed');
      async.flushMicrotasks();
      expect(s.session.turns, hasLength(2));
      expect(_said(s.events).skipWhile((e) => e != 'cycle'), [
        'cycle',
        'remote user_message_chunk ${cycles[0]}',
        'agent_message_chunk ${cycles[0]}',
        'remote user_message_chunk ${cycles[0]}',
        'usage_update ${cycles[0]}',
        'result ${cycles[0]} end_turn',
        'cycle',
        'agent_message_chunk ${cycles[1]}',
        'prompt turn-2',
      ]);
    });
  });

  group('CHD-663 tester: Q468 nonholding remote work', () {
    test('a thousand chunks of one message owe only one later cycle', () {
      fakeAsync((async) {
        final s = _idle(async);
        s.conversation.send('own');
        async.flushMicrotasks();
        for (var i = 0; i < 1000; i++) {
          s.session.remote('x', 'one-message');
        }
        s.session.say(_human);
        s.session.turns.last.answer();
        async.flushMicrotasks();
        s.session.chunk('separate work');
        async.flushMicrotasks();
        expect(_cycles(s.events), hasLength(1));
        s.session.say(_human);
        async.flushMicrotasks();
        s.session.chunk('late tail');
        async.flushMicrotasks();
        expect(_cycles(s.events), hasLength(1));
        s.conversation.send('next');
        async.flushMicrotasks();
        expect(s.session.turns, hasLength(3));
        s.conversation.close();
        async.elapse(const Duration(seconds: 5));
        expect(async.nonPeriodicTimerCount, 0);
      });
    });

    test('late remote usage cannot drain the queue behind a new own turn', () {
      fakeAsync((async) {
        final s = _idle(async);
        s.conversation.send('own');
        async.flushMicrotasks();
        s.session.remote('phone', 'm1');
        s.conversation.send('first queued');
        s.conversation.send('second queued');
        s.session.say(_human);
        s.session.turns.last.answer();
        async.elapse(const Duration(seconds: 2));
        expect(s.session.turns, hasLength(3));
        s.session.chunk('phone reply while the new prompt runs');
        s.session.say(_human);
        async.elapse(const Duration(seconds: 2));
        expect(s.session.turns, hasLength(3));
        expect(_transcript(s).turn, isA<Working>());
        s.session.turns.last.answer();
        async.elapse(const Duration(seconds: 2));
        expect(s.session.turns, hasLength(4));
        final prompts = s.events
            .whereType<Transcribed>()
            .map((e) => e.action)
            .whereType<PromptAction>();
        expect(prompts.map((p) => p.text), [
          'build',
          'own',
          'first queued',
          'second queued',
        ]);
        s.conversation.close();
        async.elapse(const Duration(seconds: 5));
        expect(async.nonPeriodicTimerCount, 0);
      });
    });
  });

  group('CHD-663 tester: Q468 process fake', () {
    test(
      'separate-after work shows working and a typed prompt takes it over',
      () async {
        final f = _TesterRemoteFake();
        await f.ready;
        f.conversation.send('remoteafter');
        await f.until(
          () => f.actions.whereType<UpdateAction>().any(
            (a) =>
                (a.update.toJson()['content'] as Map?)?['text'] ==
                'The tests pass.',
          ),
        );
        expect(_cycles(f.events), hasLength(1));
        expect(
          f.events.fold(AppState.starting, reduceApp).transcript.turn,
          isA<Working>(),
        );
        f.conversation.send('text');
        await f.until(() => f.actions.whereType<PromptAction>().length == 2);
        expect(f.events.whereType<Queued>(), isEmpty);
        final typed = f.actions.whereType<PromptAction>().last;
        expect(typed.text, 'text');
        await f.until(
          () => f.actions.whereType<ResultAction>().any(
            (a) => a.turnId == typed.turnId,
          ),
        );
        final replies = f.events
            .fold(AppState.starting, reduceApp)
            .transcript
            .entries
            .whereType<AssistantEntry>()
            .toList();
        final phone = replies
            .firstWhere((e) => e.text.text == 'The tests pass.')
            .messageId;
        expect(phone, isNotNull);
        expect(
          replies
              .where((e) => e.messageId == phone)
              .map((e) => e.text.text)
              .join(),
          'The tests pass. All 12 of them.',
        );
        expect(replies.last.messageId, isNot(phone));
        expect(
          replies.last.text.text,
          'Hello, world. This reply came in chunks.',
        );
      },
    );

    test(
      'cancel while the client waits for remote work stops both and permits another prompt',
      () async {
        final f = _TesterRemoteFake();
        await f.ready;
        f.conversation.send('remoteafter');
        await f.until(
          () => f.actions.whereType<UpdateAction>().any(
            (a) =>
                (a.update.toJson()['content'] as Map?)?['text'] ==
                'The tests pass.',
          ),
        );
        f.conversation.send('text');
        await f.until(() => f.actions.whereType<PromptAction>().length == 2);
        final typed = f.actions.whereType<PromptAction>().last;
        f.conversation.interrupt();
        await f.until(
          () =>
              f.actions
                  .whereType<UpdateAction>()
                  .where(
                    (a) =>
                        a.update.kind == 'usage_update' &&
                        ((a.update.toJson()['_meta'] as Map?)?['_claude/origin']
                                as Map?)?['kind'] ==
                            'human',
                  )
                  .length >=
              2,
        );
        await f.until(
          () => f.actions.whereType<ResultAction>().any(
            (a) => a.turnId == typed.turnId,
          ),
        );
        final result = f.actions
            .whereType<ResultAction>()
            .where((a) => a.turnId == typed.turnId)
            .single;
        expect((result.result as TurnAnswered).stopReason, 'cancelled');
        final replies = f.events
            .fold(AppState.starting, reduceApp)
            .transcript
            .entries
            .whereType<AssistantEntry>()
            .map((e) => e.text.text);
        expect(
          replies.any((text) => text.contains('came in chunks.')),
          isFalse,
        );
        f.conversation.send('text');
        await f.until(() => f.actions.whereType<PromptAction>().length == 3);
        final next = f.actions.whereType<PromptAction>().last.turnId;
        await f.until(
          () =>
              f.actions.whereType<ResultAction>().any((a) => a.turnId == next),
        );
        expect(
          f.events
              .fold(AppState.starting, reduceApp)
              .transcript
              .entries
              .whereType<AssistantEntry>()
              .last
              .text
              .text,
          'Hello, world. This reply came in chunks.',
        );
      },
    );

    test('folded remote work does not leave a queue-holding cycle', () async {
      final f = _TesterRemoteFake();
      await f.ready;
      f.conversation.send('remotemid');
      await f.until(() => f.actions.whereType<ResultAction>().isNotEmpty);
      final entries = f.events
          .fold(AppState.starting, reduceApp)
          .transcript
          .entries;
      expect(entries.whereType<UserEntry>().map((e) => e.text), [
        'remotemid',
        'Also check the tests',
      ]);
      expect(_cycles(f.events), isEmpty);
      f.conversation.send('text');
      await f.until(() => f.actions.whereType<ResultAction>().length == 2);
      expect(_cycles(f.events), isEmpty);
      expect(f.actions.whereType<PromptAction>().last.text, 'text');
    });
  }, skip: fakeAgentSkip);

  group('CHD-663 tester: idle remote lifecycle', () {
    test('a thousand chunks open one cycle and keep one prompt', () {
      fakeAsync((async) {
        final s = _idle(async);
        for (var i = 0; i < 1000; i++) {
          s.session.remote('界👩‍💻e\u0301\u001b[31m', 'burst');
        }
        async.flushMicrotasks();
        expect(_cycles(s.events), hasLength(1));
        final prompt = _transcript(s).entries.whereType<UserEntry>().last;
        expect(
          prompt.text,
          List.filled(1000, '界👩‍💻e\u0301\u001b[31m').join(),
        );
        expect(_transcript(s).turn, isA<Working>());
        s.session.say(_human);
        async.flushMicrotasks();
        expect(_transcript(s).turn, isA<Idle>());
        s.conversation.close();
        async.elapse(const Duration(seconds: 5));
        expect(async.nonPeriodicTimerCount, 0);
      });
    });

    test(
      'closing a remote conversation drops queued work and late updates',
      () {
        fakeAsync((async) {
          final s = _idle(async);
          s.session.remote('Hello', 'm1');
          s.conversation.send('queued');
          async.flushMicrotasks();
          s.conversation.close();
          async.flushMicrotasks();
          final count = s.events.whereType<Transcribed>().length;
          s.session.chunk('late reply');
          s.session.say(_human);
          async.elapse(const Duration(seconds: 30));
          expect(s.events.whereType<Transcribed>(), hasLength(count));
          expect(s.session.turns, hasLength(1));
          expect(async.nonPeriodicTimerCount, 0);
        });
      },
    );
  });

  group('CHD-663 tester: idle remote process fake', () {
    test(
      'queued typed work reaches the fake after remote completion',
      () async {
        final f = _TesterRemoteFake();
        await f.ready;
        f.conversation.send('remoteprompt');
        await f.until(
          () => f.actions.whereType<UpdateAction>().any((a) => a.remote),
        );
        final remoteId = f.actions
            .whereType<CycleStartedAction>()
            .single
            .turnId;
        f.conversation.send('text');
        expect(f.events.whereType<Queued>(), hasLength(1));
        expect(f.actions.whereType<PromptAction>(), hasLength(1));
        await f.until(
          () =>
              f.actions.whereType<PromptAction>().any((a) => a.text == 'text'),
        );
        final resultAt = f.actions.indexWhere(
          (a) => a is ResultAction && a.turnId == remoteId,
        );
        final typedAt = f.actions.indexWhere(
          (a) => a is PromptAction && a.text == 'text',
        );
        expect(resultAt, greaterThan(0));
        expect(typedAt, greaterThan(resultAt));
        await f.until(() => f.actions.whereType<ResultAction>().length >= 3);
      },
    );

    test(
      'RPC cancel withdraws one session queue while another finishes',
      () async {
        final left = _TesterRemoteFake();
        final right = _TesterRemoteFake();
        await Future.wait([left.ready, right.ready]);
        left.conversation.send('remoteprompt');
        right.conversation.send('remoteprompt');
        await Future.wait([
          left.until(
            () => left.actions.whereType<UpdateAction>().any((a) => a.remote),
          ),
          right.until(
            () => right.actions.whereType<UpdateAction>().any((a) => a.remote),
          ),
        ]);
        final id = left.actions.whereType<CycleStartedAction>().single.turnId;
        left.conversation.send('withdraw me');
        left.conversation.interrupt();
        expect(left.events.whereType<QueueWithdrawn>(), hasLength(1));
        expect(left.actions.whereType<CancelAction>().single.turnId, id);
        await right.until(
          () => right.actions.whereType<ResultAction>().length >= 2,
        );
        expect(right.actions.whereType<CancelAction>(), isEmpty);
        expect(left.actions.whereType<PromptAction>(), hasLength(1));
        final results = left.actions.whereType<ResultAction>().where(
          (a) => a.turnId == id,
        );
        expect(results, hasLength(1));
        expect((results.single.result as TurnAnswered).stopReason, 'cancelled');
      },
    );
  }, skip: fakeAgentSkip);
}

final class _TesterRemoteFake {
  _TesterRemoteFake() {
    final dir = Directory.systemTemp.createTempSync('chord-remote-tester-');
    conversation = Conversation(
      ({required onTraffic, required cancellationToken}) => openSession(
        agent: 'fake',
        command: fakeAgentCommand(null, ['--adapter', 'claude']),
        cwd: dir.path,
        open: fakeSessionOpener(pids.add),
        onTraffic: onTraffic,
        cancellationToken: cancellationToken,
      ),
    );
    conversation.listen((event) {
      events.add(event);
      for (final waiter in [..._waiters]) {
        if (waiter.$1()) {
          _waiters.remove(waiter);
          waiter.$2.complete();
        }
      }
    });
    addTearDown(() async {
      await conversation.close();
      expect(
        pids.where(
          (pid) => Process.runSync('kill', ['-0', '$pid']).exitCode == 0,
        ),
        isEmpty,
      );
      dir.deleteSync(recursive: true);
    });
    conversation.start();
  }

  late final Conversation conversation;
  final events = <ConversationEvent>[];
  final pids = <int>[];
  final _waiters = <(bool Function(), Completer<void>)>[];
  List<TranscriptAction> get actions => [
    for (final event in events)
      if (event case Transcribed(:final action)) action,
  ];
  Future<void> get ready => until(() => events.any((e) => e is Connected));
  Future<void> until(bool Function() holds) {
    if (holds()) return Future.value();
    final done = Completer<void>();
    _waiters.add((holds, done));
    return done.future.timeout(const Duration(seconds: 20));
  }
}
