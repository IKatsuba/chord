@Tags(['fake_agent'])
library;

import 'dart:async';

import 'package:chord/server/tools.dart';
import 'package:chord/session/agents_host.dart';
import 'package:chord/session/transcript/types.dart' as model;
import 'package:chord/ui/app/state.dart';
import 'package:chord/ui/app/window_fold.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import '../../fixtures/fake_harness.dart';
import 'editor_window_test.dart' show EditorTerminal, settle;
import 'front_routing_test.dart' as scripted;
import 'monitors_window_test.dart' show monitorsWindow, until;

bool _view(WidgetTester t) => t.screen.text.contains('│ Background ·');

bool _bound(WidgetTester t, String description) => t.focusManager.activeBindings
    .any((binding) => binding.description == description);

Future<void> _open(WidgetTester t, {int rows = 1}) async {
  for (var i = 0; i < rows; i++) {
    await t.press('down');
  }
  await t.press('enter');
  await t.pump();
  expect(_view(t), isTrue, reason: t.screen.text);
  expect(_bound(t, 'Stop the focused item'), isTrue);
}

void main() {
  group('CHD-664 tester: cached background freshness', skip: fakeAgentSkip, () {
    for (final size in const [Size(120, 40), Size(80, 24)]) {
      testWidgets('a subagent changes from asking to running to stopping and '
          'back after a late refusal at $size', (t) async {
        final w = await scripted.window(t, size, EditorTerminal());
        void state(String value) => w.session.say({
          'sessionUpdate': 'subagent_update',
          'sessionId': 'worker',
          'description': 'Watch 界🙂e\u0301',
          'state': {
            'state': value,
            if (value == 'idle') 'stopReason': 'end_turn',
          },
          'capabilities': {'cancel': <String, Object?>{}},
        });
        state('requires_action');
        await settle(t);
        expect(t.screen.text, contains('agent asking'));
        await _open(t, rows: 3);
        expect(t.screen.text, contains('● waiting'));
        state('running');
        await settle(t);
        expect(t.screen.text, isNot(contains('● waiting')));
        expect(t.screen.text, contains('running'));
        final stop = Completer<void>();
        w.session.stopping = (_) => stop.future;
        await t.press('x');
        await t.press('x');
        expect(w.session.stopped, ['worker']);
        expect(t.screen.text, contains('■ stopping'));
        stop.completeError(StateError('retry this stop'));
        await settle(t);
        expect(t.screen.text, contains('could not stop: retry this stop'));
        expect(t.screen.text, isNot(contains('■ stopping')));
        state('idle');
        await settle(t);
        expect(_view(t), isFalse);
        expect(_bound(t, 'Stop the focused item'), isFalse);
        expect(t.screen.text, isNot(contains('agent running')));
      });

      testWidgets('monitor endings under a palette and a kept detail refresh '
          'rows, hints and prompt keys at $size', (t) async {
        final c = await monitorsWindow(t, size);
        await t.type('monitors');
        await t.press('enter');
        await until(t, () => c.app.value.monitors.length == 2);
        expect(t.screen.text, contains('2 monitors running'));
        await t.press('ctrl+p');
        c.conversation.stopMonitor('m1');
        await until(t, () => c.app.value.monitors.length == 1);
        expect(t.screen.text, contains('Search commands'));
        await t.press('ctrl+c');
        expect(t.screen.text, contains('monitor running'));
        expect(t.screen.text, isNot(contains('2 monitors running')));
        await _open(t);
        expect(t.screen.text, contains('CI run 4812'));
        expect(t.screen.text, isNot(contains('dev server errors  monitor')));
        await t.press('enter');
        expect(c.app.value.backgroundView?.detail?.id, 'm2');
        await t.press('x');
        await until(t, () => t.screen.text.contains('1 of 1 · ended'));
        expect(t.screen.text, contains('stopped'));
        await t.resize(
          size.width == 120 ? const Size(80, 24) : const Size(120, 40),
        );
        expect(t.screen.text, contains('1 of 1 · ended'));
        await t.press('left');
        await t.pump();
        expect(_view(t), isFalse);
        expect(_bound(t, 'Stop the focused item'), isFalse);
        await t.type('fresh 界🙂e\u0301');
        expect(c.app.value.draft, 'fresh 界🙂e\u0301');
      });

      testWidgets('a task starts, survives a permission overlay, and leaves '
          'after its close report at $size', (t) async {
        final c = await monitorsWindow(t, size);
        await t.type('tasklong');
        await t.press('enter');
        await until(
          t,
          () => t.screen.text.contains('The build is being watched.'),
        );
        expect(t.screen.text, contains('task running'));
        await _open(t);
        await t.press('enter');
        await until(t, () => t.screen.text.contains('Watching the build.'));
        final detail = c.app.value.backgroundView?.detail;
        c.conversation.send('permission');
        await until(
          t,
          () => c.app.value.transcript.turn is model.AwaitingPermission,
        );
        expect(_view(t), isFalse);
        expect(_bound(t, 'Stop the focused item'), isFalse);
        await t.press('enter');
        await until(t, () => _view(t));
        expect(c.app.value.backgroundView?.detail, detail);
        expect(t.screen.text, contains('Watch the build'));
        expect(_bound(t, 'Stop the focused item'), isTrue);
        await t.press('escape');
        await t.press('escape');
        await t.press('escape');
        await t.type('taskclose');
        await t.press('enter');
        await until(
          t,
          () => t.screen.text.contains('The build is no longer watched.'),
        );
        expect(t.screen.text, isNot(contains('task running')));
        expect(_view(t), isFalse);
        expect(_bound(t, 'Stop the focused item'), isFalse);
      });

      testWidgets('an opened child contributes items through session switches '
          'and closing removes its summary and keys at $size', (t) async {
        final c = await monitorsWindow(t, size);
        final host = c.window! as AgentsHost;
        await host.open(
          mainKey,
          const SpawnArgs(agent: 'fake', prompt: 'monitors', name: 'watcher'),
          Caller(role: Role.person, key: mainKey, window: host),
        );
        final child = c.agents.agents.children.single;
        await until(t, () => c.fold.stateOf(child.key)!.monitors.length == 2);
        expect(t.screen.text, contains('2 monitors running'));
        await _open(t, rows: 3);
        expect(t.screen.text, contains('watcher'));
        c.fold.dispatch(SessionShown(child.key));
        await t.pump();
        expect(t.screen.text, contains('2 monitors running'));
        await t.press('escape');
        await t.press('escape');
        await t.type('child draft');
        c.fold.dispatch(SessionShown(mainKey));
        await t.pump();
        expect(c.app.value.draft, isEmpty);
        c.fold.dispatch(SessionShown(child.key));
        await t.pump();
        expect(c.app.value.draft, 'child draft');
        host.closeByPerson(child.key);
        await until(t, () => c.agents.agents.children.isEmpty);
        await t.pump();
        expect(c.fold.front, mainKey);
        expect(t.screen.text, isNot(contains('2 monitors running')));
        expect(_view(t), isFalse);
        expect(_bound(t, 'Stop the focused item'), isFalse);
      });
    }
  });
}
