@Tags(['fake_agent'])
library;

import 'dart:convert';
import 'dart:io';

import 'package:chord/session/questions.dart';
import 'package:chord/session/start_connection.dart';
import 'package:chord/session/transcript/types.dart' as model;
import 'package:chord/ui/app/state.dart';
import 'package:chord/ui/app/window.dart';
import 'package:chord/ui/start_state.dart';
import 'package:chord/ui/shortcuts/bindings.dart' show readKeybindings;
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import '../../fixtures/fake_harness.dart';
import 'keymap_window_test.dart' show launchWith;
import 'window_fake_test.dart' as fixture;

bool _open(WidgetTester t) => t.screen.lines.any(
  (line) => line.contains(' esc │') || line.contains(' ctrl+g │'),
);

Future<StartConnection> _staticWindow(
  WidgetTester t,
  Size size, {
  List<Object?> bindings = const [],
}) async {
  expect(readKeybindings(jsonEncode({'bindings': bindings})).problems, isEmpty);
  final connection = StartConnection(
    command: 'unused',
    cwd: '.',
  )..app.value = const AppState(start: StartState(phase: StartPhase.connected));
  addTearDown(connection.close);
  await t.pumpWidget(
    TranscriptWindow(
      launch: launchWith(bindings),
      connection: connection,
      copyOnSelect: false,
    ),
    size: size,
  );
  return connection;
}

const _question = model.FormWait(
  'question',
  'Choose a language',
  questions: Questions(QuestionsAgent.codex, [
    Question(
      id: 'language',
      text: 'Which language?',
      multiSelect: false,
      required: true,
      options: [QuestionOption(value: 'dart', title: 'Dart')],
    ),
  ]),
);

void main() {
  group('tester: palette window key and request ownership', () {
    for (final size in const [Size(120, 40), Size(80, 24)]) {
      testWidgets(
        'rebound opening, closing and hint retain draft/cursor at $size',
        (t) async {
          final c = await _staticWindow(
            t,
            size,
            bindings: [
              {
                'context': 'Global',
                'bindings': {'ctrl+p': null, 'ctrl+t': 'app:commandPalette'},
              },
              {
                'context': 'Select',
                'bindings': {'escape': null, 'ctrl+g': 'select:cancel'},
              },
            ],
          );
          await t.type('界🙂e\u0301 draft');
          await t.press('left');
          final draft = c.app.value.draft, cursor = c.app.value.cursor;
          expect(t.screen.lines.last, contains('ctrl+t for commands'));
          await t.press('ctrl+p');
          expect(_open(t), isFalse);
          await t.press('ctrl+t');
          expect(_open(t), isTrue);
          await t.paste('rename');
          await t.press('enter');
          expect(_open(t), isTrue);
          await t.press('esc');
          expect(_open(t), isTrue);
          await t.press('ctrl+g');
          expect(_open(t), isFalse);
          expect(c.app.value.draft, draft);
          expect(c.app.value.cursor, cursor);
          await t.press('ctrl+t');
          await t.type('cost');
          await t.press('ctrl+t');
          expect(_open(t), isFalse);
          expect(c.app.value.draft, draft);
          expect(c.app.value.cursor, cursor);
        },
      );

      for (final (kind, request) in const <(String, model.ElicitationWait)>[
        ('question', _question),
        (
          'link',
          model.LinkWait(
            'link',
            'Sign in to continue',
            'https://example.invalid/login',
          ),
        ),
      ]) {
        testWidgets(
          '$kind arrival dismisses query and keeps request focus at $size',
          (t) async {
            final c = await _staticWindow(t, size);
            await t.type('retained 界🙂');
            await t.press('left');
            final draft = c.app.value.draft, cursor = c.app.value.cursor;
            final prompt = t.focusManager.primaryFocus;
            await t.press('ctrl+p');
            await t.type('discarded-query');
            c.app.value = AppState(
              start: const StartState(phase: StartPhase.connected),
              transcript: model.Transcript(
                turn: const model.Working('t', 0),
                asking: [request],
              ),
              draft: draft,
              cursor: cursor,
            );
            await t.pump();
            await t.pump();
            expect(_open(t), isFalse);
            expect(t.screen.text, isNot(contains('discarded-query')));
            expect(t.focusManager.primaryFocus, isNot(same(prompt)));
            expect(
              requestHasKeys(c.app.value) || inputHasKeys(c.app.value),
              isTrue,
            );
            expect(c.app.value.draft, draft);
            expect(c.app.value.cursor, cursor);
            await t.press('ctrl+p');
            expect(_open(t), isFalse);
            expect(t.screen.lines.last, isNot(contains('for commands')));
            c.app.value = AppState(
              start: const StartState(phase: StartPhase.connected),
              draft: draft,
              cursor: cursor,
            );
            await t.pump();
            expect(_open(t), isFalse);
            await t.press('ctrl+p');
            expect(t.screen.text, contains('Search commands'));
            expect(t.screen.text, isNot(contains('discarded-query')));
            await t.press('ctrl+c');
            expect(c.app.value.draft, draft);
            expect(c.app.value.cursor, cursor);
          },
        );
      }

      testWidgets('word-taking row fills only an empty draft at $size', (
        t,
      ) async {
        final c = await _staticWindow(t, size);
        await t.press('ctrl+p');
        await t.type('/rename');
        await t.press('enter');
        expect(_open(t), isFalse);
        expect(c.app.value.draft, '/rename ');
        expect(c.app.value.cursor, '/rename '.length);
        await t.press('ctrl+p');
        await t.type('/new');
        await t.press('enter');
        expect(_open(t), isTrue);
        expect(c.app.value.draft, '/rename ');
        await t.press('ctrl+c');
        expect(c.app.value.draft, '/rename ');
        expect(c.app.value.quitArmed, isFalse);
      });
    }
  });

  group(
    'tester: palette against misbehaving fake sessions',
    skip: fakeAgentSkip,
    () {
      for (final size in const [Size(120, 40), Size(80, 24)]) {
        testWidgets(
          'late answer updates do not reset palette selection or draft at $size',
          (t) async {
            final c = await fixture.connected(
              t,
              size,
              flags: ['--step-ms', '150'],
            );
            await fixture.sent(t, c, 'late');
            await t.type('keep 界🙂e\u0301');
            await t.press('left');
            final draft = c.app.value.draft, cursor = c.app.value.cursor;
            await t.press('ctrl+p');
            await t.type('session');
            await t.press('down');
            final selected = t.screen.lines.singleWhere(
              (line) => line.contains('▌'),
            );
            await fixture.until(
              () => c.app.value.transcript.entries
                  .whereType<model.AssistantEntry>()
                  .any(
                    (entry) =>
                        entry.text.text.contains('Late, after the answer.'),
                  ),
            );
            await t.pump();
            expect(_open(t), isTrue);
            expect(t.screen.lines, contains(selected));
            await t.press('ctrl+c');
            expect(c.app.value.draft, draft);
            expect(c.app.value.cursor, cursor);
          },
        );

        testWidgets(
          'Ctrl+C closes palette before a running turn is cancelled at $size',
          (t) async {
            final c = await fixture.connected(
              t,
              size,
              flags: ['--step-ms', '1000'],
            );
            await t.type('text');
            await t.press('enter');
            await fixture.until(
              () => c.app.value.transcript.turn is model.Working,
            );
            await t.press('ctrl+p');
            await t.type('cost');
            await t.press('ctrl+c');
            expect(_open(t), isFalse);
            expect(c.app.value.transcript.turn, isA<model.Working>());
            expect(c.app.value.quitArmed, isFalse);
            await t.press('esc');
            await fixture.until(
              () => c.app.value.transcript.turn is model.Idle,
            );
            await t.pump();
            await t.press('ctrl+p');
            expect(t.screen.text, contains('Search commands'));
            await t.press('ctrl+c');
          },
        );

        testWidgets(
          'an agent exiting under the palette retains the draft at $size',
          (t) async {
            late int pid;
            final c = await fixture.connected(
              t,
              size,
              onPid: (value) => pid = value,
            );
            await t.type('keep after exit');
            await t.press('ctrl+p');
            await t.type('cost');
            Process.killPid(-pid, ProcessSignal.sigkill);
            await fixture.until(
              () => c.app.value.start.phase == StartPhase.gone,
            );
            await t.pump();
            await t.press('ctrl+c');
            expect(_open(t), isFalse);
            expect(c.app.value.draft, 'keep after exit');
            expect(c.app.value.quitArmed, isFalse);
          },
        );
      }

      testWidgets(
        'two live fake sessions keep palette queries and drafts separate',
        (t) async {
          final other = WidgetTester();
          addTearDown(other.dispose);
          final first = await fixture.connected(t, const Size(80, 24));
          final second = await fixture.connected(
            other,
            const Size(80, 24),
            flags: ['--hang', 'turn'],
          );
          await other.type('text');
          await other.press('enter');
          await fixture.until(
            () => second.app.value.transcript.turn is model.Working,
          );
          await t.type('first draft');
          await other.type('second draft');
          await t.press('ctrl+p');
          await other.press('ctrl+p');
          await t.type('rename');
          await other.type('model');
          expect(t.screen.text, contains('› rename'));
          expect(other.screen.text, contains('› model'));
          await other.press('ctrl+c');
          expect(second.app.value.draft, 'second draft');
          expect(second.app.value.transcript.turn, isA<model.Working>());
          expect(_open(t), isTrue);
          await t.press('ctrl+c');
          expect(first.app.value.draft, 'first draft');
        },
      );

      testWidgets(
        'agent command without input submits once while preserving a draft',
        (t) async {
          final c = await fixture.connected(t, const Size(80, 24));
          await fixture.until(() => c.app.value.agent.commands.isNotEmpty);
          await t.type('held draft');
          await t.press('left');
          final cursor = c.app.value.cursor;
          await t.press('ctrl+p');
          await t.type('/greet');
          await t.press('enter');
          await fixture.until(
            () => c.app.value.transcript.entries
                .whereType<model.AssistantEntry>()
                .any(
                  (entry) => entry.text.text.contains('from the fake agent.'),
                ),
          );
          await t.pump();
          expect(_open(t), isFalse);
          expect(
            c.app.value.transcript.entries.whereType<model.UserEntry>().where(
              (entry) => entry.text == '/greet',
            ),
            hasLength(1),
          );
          expect(c.app.value.draft, 'held draft');
          expect(c.app.value.cursor, cursor);
        },
      );
    },
  );
}
