// Prompts the person sends to a Claude session from elsewhere, through
// Claude Code's Remote Control (CHD-663), as claude-agent-acp reports
// them (recorded at 0.114.0): the prompt as user_message_chunks of one
// messageId with no turn of the client's asking, the reply, then the
// result's usage update of a human origin.
import 'dart:async';

import 'package:uuid/uuid.dart';

import '../options.dart';
import '../sessions.dart';
import '../turn.dart';
import 'cycles.dart' show quiet, sendTo, step;

/// The remote turn running on each session, which `session/cancel` stops
/// as the adapter's interrupt stops Claude Code's query.
final remoteTurns = <String, Aborter>{};

/// The remote turn each session plays, which a prompt of the client's
/// waits for, as Claude Code runs one turn at a time: the client's prompt
/// sent meanwhile runs after it (CHD-663).
final remoteBusy = <String, Future<void>>{};

/// Marks [sessionId] busy with a remote turn until the returned completer
/// completes.
Completer<void> _busy(String sessionId) {
  final done = Completer<void>();
  final future = done.future;
  remoteBusy[sessionId] = future;
  future.whenComplete(() {
    if (identical(remoteBusy[sessionId], future)) remoteBusy.remove(sessionId);
  });
  return done;
}

/// What a turn of a human origin adds to the session's cost, in USD.
const _remoteCost = 0.0125;

/// The usage update a result of a human origin ends with, a remote
/// prompt's and the client's own alike.
Update humanUsage(String sessionId) {
  final cost = (costs[sessionId] ?? costFrom) + _remoteCost;
  costs[sessionId] = cost;
  return {
    'sessionUpdate': 'usage_update',
    'used': 2000,
    'size': 200000,
    'cost': {'amount': cost, 'currency': 'USD'},
    '_meta': {
      '_claude/origin': {'kind': 'human'},
    },
  };
}

/// [chunks] of one prompt typed elsewhere, under one messageId.
Future<void> remotePrompt(
  Client client,
  String sessionId,
  List<String> chunks,
) async {
  final messageId = const Uuid().v4();
  for (final text in chunks) {
    await sendTo(client, sessionId, {
      'sessionUpdate': 'user_message_chunk',
      'messageId': messageId,
      'content': {'type': 'text', 'text': text},
    });
  }
}

/// The agent's reply in [chunks] under one messageId, a step apart, on
/// [signal].
Future<void> _reply(
  Client client,
  String sessionId,
  Signal signal,
  List<String> chunks,
) async {
  final messageId = const Uuid().v4();
  for (final text in chunks) {
    await pause(signal, step);
    await sendTo(client, sessionId, {
      'sessionUpdate': 'agent_message_chunk',
      'messageId': messageId,
      'content': {'type': 'text', 'text': text},
    });
  }
}

/// One remote turn: [prompt], if it was not sent before, the reply in
/// [reply], its human usage; the session is [busy] until then, or from now.
/// A cancel ends it with the interrupted result's usage, as the adapter's.
Future<void> _remoteTurn(
  Client client,
  String sessionId,
  List<String>? prompt,
  List<String> reply, [
  Completer<void>? busy,
]) async {
  final done = busy ?? _busy(sessionId);
  final stop = Aborter();
  remoteTurns[sessionId] = stop;
  try {
    try {
      if (prompt != null) await remotePrompt(client, sessionId, prompt);
      await _reply(client, sessionId, stop.signal, reply);
      await pause(stop.signal, step);
    } catch (_) {
      if (!stop.signal.aborted) rethrow;
    } finally {
      if (remoteTurns[sessionId] == stop) remoteTurns.remove(sessionId);
    }
    await sendTo(client, sessionId, humanUsage(sessionId));
  } finally {
    if (!done.isCompleted) done.complete();
  }
}

/// The two prompts the person sends from the phone, with their replies.
const remoteTurnsSent = [
  (prompt: ['Hello', ' from the phone'], reply: ['Hello!', ' I am here.']),
  (prompt: ['How are you?'], reply: ['Doing well;', ' the build is green.']),
];

/// The tokens a turn that sends its own usage reports in its answer.
const turnUsage = {
  'inputTokens': 1000,
  'outputTokens': 200,
  'cachedReadTokens': 800,
  'totalTokens': 2000,
};

final Map<String, Play> remote = {
  // Answers, then, once quiet, gets two prompts from the phone, one after
  // the other, each answered with no prompt of the client's.
  'remoteprompt': (turn) async {
    () async {
      try {
        await turn.over;
        for (final (:prompt, :reply) in remoteTurnsSent) {
          await pause(lifetime.signal, quiet);
          await _remoteTurn(turn.client, turn.sessionId, prompt, reply);
        }
      } catch (_) {
        // The client went first.
      }
    }();
    await turn.say(['Remote Control is connected.']);
    return 'end_turn';
  },

  // A prompt from the phone comes while the client's own turn runs and
  // is folded into it: one result answers both.
  'remotemid': (turn) async {
    await turn.say(['Working on your prompt.']);
    await remotePrompt(turn.client, turn.sessionId, ['Also check the tests']);
    await turn.say([' Checked the tests too.']);
    await turn.send(humanUsage(turn.sessionId));
    turn.usage = turnUsage;
    return 'end_turn';
  },

  // A prompt from the phone comes while the client's own turn runs and
  // gets its own turn after it: the client's result, then the remote
  // turn's work and its own result. A prompt the client sends meanwhile
  // waits for that result, as in Claude Code.
  'remoteafter': (turn) async {
    final busy = _busy(turn.sessionId);
    () async {
      try {
        await turn.over;
        await _remoteTurn(turn.client, turn.sessionId, null, [
          'The tests pass.',
          ' All 12 of them.',
        ], busy);
      } catch (_) {
        // The client went first.
      } finally {
        if (!busy.isCompleted) busy.complete();
      }
    }();
    await turn.say(['Working on your prompt.']);
    await remotePrompt(turn.client, turn.sessionId, ['Then run the tests']);
    await turn.say([' Done with yours.']);
    await turn.send(humanUsage(turn.sessionId));
    turn.usage = turnUsage;
    return 'end_turn';
  },
};
