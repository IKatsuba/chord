// Prompts sent to a Claude session from elsewhere through Remote Control
// (CHD-663), on a scripted session under fake time: a remote turn is held
// as chord's own (working, Esc stops it, the queue waits), ends on its
// human-origin usage, and one sent during chord's turn draws under it.
// Work after a turn a remote prompt came in waits on owner question Q468.
import 'package:chord/session/conversation.dart';
import 'package:chord/session/transcript/types.dart';
import 'package:chord/ui/app/state.dart';
import 'package:fake_async/fake_async.dart';
import 'package:test/test.dart';

import 'conversation_fake.dart';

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
}
