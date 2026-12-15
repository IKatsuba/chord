import 'package:chord/acp/schema.dart' as acp;
import 'package:chord/session/transcript/entries.dart';
import 'package:chord/session/transcript/text_run.dart';
import 'package:chord/session/transcript/types.dart' as model;
import 'package:chord/ui/app/selection.dart' as copy;
import 'package:chord/ui/app/state.dart';
import 'package:chord/ui/app/window.dart';
import 'package:chord/ui/transcript/selection.dart';
import 'package:chord/ui/transcript/transcript.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import '../app/selection_window_test.dart';

model.AssistantEntry _reply(String text) =>
    model.AssistantEntry('target', TextRun.empty.plus(text));

List<model.Entry> _history() => [
  _reply('Measured prose 界🙂é\n\n```dart\nprint("retained");\n```'),
  model.ToolEntry(
    'tool',
    model.ToolCall(
      'tool',
      title: 'Bash echo',
      status: 'completed',
      content: [
        acp.ToolCallContent.fromJson({
          'type': 'content',
          'content': {'type': 'text', 'text': '\x1b[31moutput 界🙂é\x1b[0m'},
        }),
        acp.ToolCallContent.fromJson({
          'type': 'diff',
          'path': 'sample.dart',
          'oldText': 'old value\n',
          'newText': 'new value\n',
        }),
      ],
    ),
  ),
  for (var i = 0; i < 100; i++) model.UserEntry('u$i', 'later history $i'),
];

class _CountingSources extends TranscriptSources {
  _CountingSources() : super(Object());
  final built = <int>{};

  @override
  SelectionSource drawnEntryAt(
    model.Transcript transcript,
    int index, {
    required int width,
    bool expanded = false,
  }) {
    built.add(index);
    return super.drawnEntryAt(
      transcript,
      index,
      width: width,
      expanded: expanded,
    );
  }
}

List<model.Entry> _lessCommon() => [
  model.FinishedPlanEntry('plan', [
    acp.PlanEntry.fromJson({
      'content': 'Plan 界🙂é ${'long task ' * 20}',
      'priority': 'high',
      'status': 'completed',
    }),
  ]),
  const model.MonitorsLeftEntry('monitors', [
    (id: 'm1', description: 'Watch 界🙂é'),
    (id: 'm2', description: 'Other monitor'),
  ]),
  model.SubagentEntry(
    'child',
    model.Subagent(
      'child',
      title: 'Worker 界🙂é',
      state: model.SubagentState.completed,
      entries: [_reply('Nested reply 界🙂é\n\n```sh\necho nested\n```')],
    ),
  ),
  const model.ToolEntry(
    'settings',
    model.ToolCall(
      'settings',
      title: 'settings',
      status: 'completed',
      chord: model.ChordCall(
        tool: model.ChordTool.settings,
        input: {
          'action': 'set',
          'path': ['agent'],
          'value': 'fixture',
        },
        answer: {
          'before': 'previous',
          'after': 'fixture',
          'saved': true,
          'file': '.chord/settings.json',
          'takesEffect': 'next start',
        },
      ),
    ),
  ),
];

void main() {
  group('tester CHD-665 A1: sources first drawn after cold measurement', () {
    for (final size in [const Size(120, 40), const Size(80, 24)]) {
      testWidgets(
        'scroll-in selection, code picking and mixed tool copy $size',
        (t) async {
          final connection = selectionConnection(_history());
          addTearDown(connection.close);
          final writes = <String>[];
          await t.pumpWidget(
            TranscriptWindow(
              launch: selectionLaunch,
              connection: connection,
              copyOnSelect: false,
              copy: (text, _) {
                writes.add(text);
                return const copy.CopyResult.sent();
              },
            ),
            size: size,
          );
          expect(t.screen, isNot(shows('Measured prose')));
          final focus = t.focusManager.primaryFocus;
          await t.press('home');
          await select(t, 'Measured prose 界🙂é');
          await t.press('ctrl+shift+c');
          expect(writes, ['Measured prose 界🙂é']);
          await t.press('ctrl+x b c');
          expect(writes.last, 'print("retained");');
          expect(t.focusManager.primaryFocus, same(focus));

          await t.resize(
            size.width == 120 ? const Size(80, 24) : const Size(120, 40),
          );
          await t.press('home');
          await select(t, 'output 界🙂é');
          await t.press('ctrl+shift+c');
          expect(writes.last, 'output 界🙂é');
          await select(t, 'new value');
          await t.press('ctrl+shift+c');
          expect(writes.last, 'new value');
          await t.press('end home ctrl+x b esc');
          await select(t, 'Measured prose 界🙂é');
          await t.press('ctrl+shift+c');
          expect(writes.last, 'Measured prose 界🙂é');
        },
      );

      testWidgets(
        'stream after cold resume uses current code and keeps focus $size',
        (t) async {
          final connection = selectionConnection(_history());
          addTearDown(connection.close);
          final writes = <String>[];
          await t.pumpWidget(
            TranscriptWindow(
              launch: selectionLaunch,
              connection: connection,
              copyOnSelect: false,
              copy: (text, _) {
                writes.add(text);
                return const copy.CopyResult.sent();
              },
            ),
            size: size,
          );
          await t.press('home ctrl+x b');
          expect(t.screen, shows('↑ ↓ another block'));
          final old = connection.app.value;
          for (var i = 0; i < 1000; i++) {
            connection.app.value = AppState(
              start: old.start,
              scroll: old.scroll,
              transcript: model.Transcript(
                entries: replacedAt(
                  old.transcript.entries,
                  0,
                  _reply('Measured prose 界🙂é\n\n```dart\nprint($i);\n```'),
                ),
                turn: const model.Working('target', 0),
              ),
            );
          }
          await t.pump();
          expect(t.screen, shows('↑ ↓ another block'));
          await t.press('c');
          expect(writes, ['print(999);']);
          await t.type('draft');
          expect(connection.app.value.draft, 'draft');
        },
      );
    }

    test('current source identity survives widths and entry revisions', () {
      var entries = appended([], [_reply('```dart\nold\n```')]);
      final sources = TranscriptSources(Object())..retain(entries);
      final first = sources.source(entries.single, width: 120);
      final code = first.codeBlocks.single.id;
      entries = replacedAt(entries, 0, _reply('```dart\nnew\n```'));
      for (final width in [0, 1, 80, 120]) {
        final measured = sources.source(entries.single, width: width);
        expect(measured.codeBlocks.single.id, code);
        expect(measured.codeBlocks.single.text, 'new');
        expect(sources.cachedEntryCount, 1);
      }
      final current = sources.source(entries.single, width: 80);
      expect(current.codeBlocks.single.id, code);
      expect(current.codeBlocks.single.text, 'new');
      expect(sources.source(entries.single, width: 80), same(current));
      expect(first.codeBlocks.single.text, 'old');
      sources.retain([]);
      expect(sources.cachedEntryCount, 0);
    });
  });

  group('tester CHD-665 B2: less-common measured entry heights', () {
    for (final size in [const Size(120, 40), const Size(80, 24)]) {
      for (final expanded in [false, true]) {
        testWidgets('source-free measuring and per-item heights $size '
            'expanded=$expanded', (t) async {
          final transcript = model.Transcript(
            entries: appended([], [
              for (var i = 0; i < 80; i++) model.UserEntry('u$i', 'History $i'),
              ..._lessCommon(),
            ]),
          );
          final sources = _CountingSources()..retain(transcript.entries);
          final scroll = ScrollController();
          addTearDown(scroll.dispose);
          await t.pumpWidget(
            Transcript(
              transcript: transcript,
              controller: scroll,
              expanded: expanded,
              bindKeys: false,
              selectionSources: sources,
              selectionNamespace: sources.namespace,
            ),
            size: size,
          );
          expect(sources.built, isNotEmpty);
          expect(sources.built.every((i) => i <= scroll.lastVisible), isTrue);
          expect(sources.built.any((i) => i >= 80), isFalse);
          for (final target in [size, const Size(1, 1), const Size(80, 24)]) {
            await t.resize(target);
            // Compare actual cached heights only: unvisited items are
            // estimates until the view comes near them.
            // ignore: invalid_use_of_internal_member
            final extents = scroll.itemExtents;
            final seen = <int, int>{};
            void checkKnown() {
              for (var i = 0; i < transcript.entries.length; i++) {
                final rows = extents.heightOf(i);
                if (rows == null) continue;
                expect(
                  rows,
                  seen.putIfAbsent(i, () => rows),
                  reason: 'item $i at width ${target.width}',
                );
              }
            }

            checkKnown();
            for (var i = 80; i < transcript.entries.length; i++) {
              scroll.jumpToAnchor(ListAnchor(i, 0));
              await t.pump();
              checkKnown();
              expect(extents.isKnown(i), isTrue);
            }
          }
          expect(sources.built, containsAll([80, 81, 82, 83]));
          await t.pumpWidget(Text('removed'));
          await t.pump(const Duration(seconds: 3));
        });
      }
    }
  });
}
