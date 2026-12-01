import 'dart:async';

import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

List<CommandGroup> _groups(void Function(String) run, {int count = 30}) => [
  CommandGroup(
    label: 'Commands',
    commands: [
      for (var index = 0; index < count; index++)
        Command(
          label: 'Row $index',
          trailing: '/row$index',
          onInvoke: () => run('Row $index'),
        ),
    ],
  ),
];

Widget _host({
  required FocusNode prompt,
  required TextEditingController draft,
  required List<CommandGroup> groups,
  required List<String> log,
  KeymapData keymap = const KeymapData(),
  bool toggle = true,
  List<String> closeKeys = const [],
  CommandPaletteController? controller,
}) => Keymap(
  data: keymap,
  child: Actions(
    bindings: [
      Binding('ctrl+x b', 'Run bound action', () {
        log.add('action focus=${prompt.hasPrimaryFocus}');
      }, id: 'tester:action'),
      Binding('ctrl+q', '', () {}),
    ],
    child: Overlay(
      initialEntries: [
        OverlayEntry(
          builder: (context) => Actions(
            bindings: [
              Binding('ctrl+p', 'Open commands', () {
                showCommandPalette(
                  context: context,
                  groups: [
                    ...groups,
                    CommandGroup.fromActions(
                      context,
                      label: 'Actions',
                      where: (g) => g.id == 'tester:action',
                    ),
                  ],
                  cancelId: 'tester:cancel',
                  closeKeys: closeKeys,
                  controller: controller,
                  toggleKey: toggle ? 'ctrl+p' : null,
                  toggleId: toggle ? 'tester:toggle' : null,
                ).then(
                  (_) => log.add('closed focus=${prompt.hasPrimaryFocus}'),
                );
              }),
            ],
            child: Column(
              children: [
                Expanded(child: Text('Underlying transcript')),
                TextInput(
                  controller: draft,
                  focusNode: prompt,
                  autofocus: true,
                ),
              ],
            ),
          ),
        ),
      ],
    ),
  ),
);

String _highlight(WidgetTester tester) =>
    tester.screen.lines.where((line) => line.contains('▌')).single;

void main() {
  group('tester: command palette widget contract', () {
    testWidgets(
      'controller close is guarded and reusable after overlay closes',
      (t) async {
        final controller = CommandPaletteController();
        final focus = FocusNode();
        final draft = TextEditingController(text: 'keep')..cursor = 2;
        final log = <String>[];
        addTearDown(focus.dispose);
        addTearDown(draft.dispose);
        await t.pumpWidget(
          _host(
            prompt: focus,
            draft: draft,
            groups: _groups(log.add),
            log: log,
            controller: controller,
          ),
        );
        controller.close();
        expect(log, isEmpty);
        await t.press('ctrl+p');
        await t.type('no match');
        controller.close();
        controller.close();
        await t.pump();
        expect(controller.isOpen, isFalse);
        expect(log, ['closed focus=true']);
        expect(draft.text, 'keep');
        expect(draft.cursor, 2);
        await t.press('ctrl+p');
        expect(controller.isOpen, isTrue);
        expect(t.screen.text, contains('Search commands'));
        controller.close();
        await t.pump();
        expect(log, ['closed focus=true', 'closed focus=true']);
      },
    );

    testWidgets('controller moves on rebuild and detaches on removal', (
      t,
    ) async {
      final first = CommandPaletteController();
      final second = CommandPaletteController();
      final current = ValueNotifier(first);
      final closed = <Command?>[];
      addTearDown(current.dispose);
      await t.pumpWidget(
        ListenableBuilder(
          listenable: current,
          builder: (_) => CommandPalette(
            controller: current.value,
            groups: _groups((_) {}),
            onClose: closed.add,
          ),
        ),
      );
      expect(first.isOpen, isTrue);
      current.value = second;
      await t.pump();
      expect(first.isOpen, isFalse);
      expect(second.isOpen, isTrue);
      first.close();
      expect(closed, isEmpty);
      await t.pumpWidget(const SizedBox());
      expect(second.isOpen, isFalse);
      second.close();
      expect(closed, isEmpty);
    });

    group('additional close keys', () {
      for (final query in ['', 'row', 'no-match-for-this-query']) {
        testWidgets('Ctrl+C restores draft and focus with query "$query"', (
          t,
        ) async {
          final focus = FocusNode();
          final draft = TextEditingController(text: '界🙂 draft')..cursor = 1;
          final log = <String>[];
          addTearDown(focus.dispose);
          addTearDown(draft.dispose);
          await t.pumpWidget(
            _host(
              prompt: focus,
              draft: draft,
              groups: _groups(log.add),
              log: log,
              closeKeys: ['ctrl+c'],
            ),
          );
          await t.press('ctrl+p');
          if (query.isNotEmpty) await t.type(query);
          await t.press('ctrl+c');
          expect(log, ['closed focus=true']);
          expect(draft.text, '界🙂 draft');
          expect(draft.cursor, 1);
          expect(t.screen.text, isNot(contains('Search commands')));
          expect(t.exitRequested, isFalse);
          await t.press('ctrl+p');
          expect(t.screen.text, contains('Search commands'));
          await t.press('esc');
          expect(log, ['closed focus=true', 'closed focus=true']);
        });
      }

      for (final (key, expected) in [
        ('ctrl+u', ''),
        ('backspace', 'ro'),
        ('left', 'row'),
        ('home', 'row'),
        ('x', 'rowx'),
      ]) {
        testWidgets(
          'field editing wins over an additional $key close binding',
          (t) async {
            final closed = <Command?>[];
            await t.pumpWidget(
              CommandPalette(
                groups: _groups((_) {}),
                closeKeys: [key],
                onClose: closed.add,
              ),
            );
            await t.type('row');
            await t.press(key);
            expect(closed, isEmpty);
            expect(
              t.screen.text,
              contains(expected.isEmpty ? 'Search commands' : '› $expected'),
            );
            await t.press('esc');
            expect(closed, [null]);
          },
        );
      }

      testWidgets('unconfigured Ctrl+C does not close the generic palette', (
        t,
      ) async {
        final closed = <Command?>[];
        await t.pumpWidget(
          CommandPalette(groups: _groups((_) {}), onClose: closed.add),
        );
        await t.type('row');
        await t.press('ctrl+c');
        expect(closed, isEmpty);
        expect(t.screen.text, contains('› row'));
        await t.press('esc');
        expect(closed, [null]);
      });
    });

    testWidgets('field retains query when focus moves away and back', (
      t,
    ) async {
      final away = FocusNode();
      final log = <String>[];
      late BuildContext paletteContext;
      addTearDown(away.dispose);
      await t.pumpWidget(
        Column(
          children: [
            Focus(focusNode: away, child: Text('Elsewhere')),
            Builder(
              builder: (context) {
                paletteContext = context;
                return CommandPalette(
                  groups: _groups(log.add),
                  onClose: (command) => command?.onInvoke(),
                );
              },
            ),
          ],
        ),
      );
      await t.type('row');
      final input = paletteContext.owner.focusManager.primaryFocus!;
      away.requestFocus();
      await t.type('x');
      expect(t.screen.text, contains('› row'));
      expect(t.screen.text, isNot(contains('› rowx')));
      input.requestFocus();
      await t.type('0');
      await t.press('enter');
      expect(log, ['Row 0']);
    });

    for (final (name, keys, toggle, closeKey) in [
      ('default toggle', const KeymapData(), true, 'ctrl+p'),
      (
        'rebound toggle',
        KeymapData({
          'tester:toggle': [Chord.parse('ctrl+t')],
        }),
        true,
        'ctrl+t',
      ),
      (
        'rebound cancel',
        KeymapData({
          'tester:cancel': [Chord.parse('ctrl+g')],
        }),
        false,
        'ctrl+g',
      ),
      ('omitted toggle', const KeymapData(), false, 'esc'),
    ]) {
      testWidgets('$name closes after editing the query', (t) async {
        final closed = <Command?>[];
        await t.pumpWidget(
          Keymap(
            data: keys,
            child: CommandPalette(
              groups: _groups((_) {}),
              onClose: closed.add,
              toggleKey: toggle ? 'ctrl+p' : null,
              toggleId: 'tester:toggle',
              cancelId: 'tester:cancel',
            ),
          ),
        );
        await t.type('row');
        if (closeKey != 'ctrl+p') {
          await t.press('ctrl+p');
          expect(closed, isEmpty);
        }
        if (closeKey == 'ctrl+g') {
          await t.press('esc');
          expect(closed, isEmpty);
        }
        await t.press(closeKey);
        expect(closed, [null]);
      });
    }

    for (final size in const [Size(120, 40), Size(80, 24)]) {
      testWidgets('callback sees restored focus and unchanged draft at $size', (
        t,
      ) async {
        final focus = FocusNode(debugLabel: 'tester prompt');
        final draft = TextEditingController(text: '界🙂e\u0301 draft')
          ..cursor = 2;
        final log = <String>[];
        addTearDown(focus.dispose);
        addTearDown(draft.dispose);
        await t.pumpWidget(
          _host(
            prompt: focus,
            draft: draft,
            log: log,
            groups: [
              CommandGroup(
                label: 'Commands',
                commands: [
                  Command(
                    label: 'Inspect focus',
                    onInvoke: () =>
                        log.add('command focus=${focus.hasPrimaryFocus}'),
                  ),
                ],
              ),
            ],
          ),
          size: size,
        );
        await t.press('ctrl+p');
        expect(focus.hasPrimaryFocus, isFalse);
        await t.press('enter');
        expect(log, ['command focus=true', 'closed focus=true']);
        expect(draft.text, '界🙂e\u0301 draft');
        expect(draft.cursor, 2);
        await t.type('X');
        expect(draft.text, '界🙂Xe\u0301 draft');
      });

      testWidgets('rebound Actions extraction invokes after close at $size', (
        t,
      ) async {
        final focus = FocusNode();
        final draft = TextEditingController();
        final log = <String>[];
        addTearDown(focus.dispose);
        addTearDown(draft.dispose);
        await t.pumpWidget(
          _host(
            prompt: focus,
            draft: draft,
            log: log,
            groups: [],
            keymap: KeymapData({
              'tester:action': [Chord.parse('alt+a'), Chord.parse('ctrl+x b')],
            }),
          ),
          size: size,
        );
        await t.press('ctrl+p');
        expect(_highlight(t), contains('Run bound action'));
        expect(_highlight(t), contains('alt+a'));
        await t.press('enter');
        expect(log, ['action focus=true', 'closed focus=true']);
        expect(t.screen.text, isNot(contains('Search commands')));
      });
    }

    testWidgets(
      'live rebuild preserves filtered scroll and uses newest enabled callback',
      (t) async {
        final generation = ValueNotifier(0);
        final log = <String>[];
        addTearDown(generation.dispose);
        await t.pumpWidget(
          ListenableBuilder(
            listenable: generation,
            builder: (_) {
              final current = generation.value;
              return CommandPalette(
                groups: [
                  CommandGroup(
                    label: 'Live',
                    commands: [
                      for (var index = 0; index < 40; index++)
                        Command(
                          label: 'Row $index',
                          trailing: '/row$index',
                          enabled: current.isEven,
                          disabledReason: 'unavailable now',
                          onInvoke: () => log.add('$index generation $current'),
                        ),
                    ],
                  ),
                ],
                onClose: (command) => command?.onInvoke(),
              );
            },
          ),
          size: const Size(80, 10),
        );
        await t.type('row');
        for (var index = 0; index < 12; index++) {
          await t.press('down');
        }
        final before = t.screen.lines;
        for (var update = 1; update <= 1000; update++) {
          generation.value = update;
        }
        await t.pump();
        expect(t.screen.lines, before);
        expect(_highlight(t), contains('Row 12'));
        generation.value = 1001;
        await t.pump();
        expect(_highlight(t), contains('unavailable now'));
        await t.press('enter');
        expect(log, isEmpty);
        generation.value = 1002;
        await t.pump();
        await t.press('enter');
        expect(log, ['12 generation 1002']);
      },
    );

    testWidgets(
      'resize and wheel retain one visible selection in both directions',
      (t) async {
        final log = <String>[];
        await t.pumpWidget(
          CommandPalette(
            groups: _groups(log.add),
            onClose: (command) => command?.onInvoke(),
          ),
          size: const Size(120, 40),
        );
        await t.press('pagedown');
        final chosen = _highlight(
          t,
        ).split('/row').last.trim().replaceAll('│', '').trim();
        for (final size in const [Size(80, 24), Size(36, 10), Size(120, 40)]) {
          await t.resize(size);
          await t.pump();
          expect(_highlight(t), contains('/row$chosen'));
        }
        for (final delta in [3, 100, -3, -100]) {
          await t.mouse(
            MouseEvent(
              MouseEventKind.wheel,
              position: const Offset(10, 5),
              scrollDelta: Offset(0, delta),
            ),
          );
          expect(
            t.screen.lines.where((line) => line.contains('▌')),
            hasLength(1),
          );
        }
        await t.press('enter');
        expect(log, hasLength(1));
      },
    );

    testWidgets(
      'home/end edit the query while j/k remain text and Esc resets it',
      (t) async {
        final focus = FocusNode();
        final draft = TextEditingController();
        final log = <String>[];
        addTearDown(focus.dispose);
        addTearDown(draft.dispose);
        await t.pumpWidget(
          _host(
            prompt: focus,
            draft: draft,
            groups: _groups(log.add),
            log: log,
          ),
        );
        await t.press('ctrl+p');
        await t.type('row');
        await t.press('home');
        await t.type('j');
        await t.press('end');
        await t.type('k');
        expect(t.screen.text, contains('jrowk'));
        expect(t.screen.text, contains('No command matches'));
        await t.press('enter');
        expect(log, isEmpty);
        await t.press('esc');
        expect(draft.text, isEmpty);
        await t.press('ctrl+p');
        expect(t.screen.text, contains('Search commands'));
        expect(_highlight(t), contains('Row 0'));
      },
    );

    for (final size in const [Size.zero, Size(1, 1), Size(2, 2), Size(8, 4)]) {
      testWidgets('tiny viewport stays usable through resize from $size', (
        t,
      ) async {
        final log = <String>[];
        await t.pumpWidget(
          CommandPalette(
            groups: _groups(log.add),
            onClose: (command) => command?.onInvoke(),
          ),
          size: size,
        );
        await t.press('down');
        await t.resize(const Size(80, 24));
        await t.pump();
        expect(_highlight(t), contains('Row 1'));
        await t.press('enter');
        expect(log, ['Row 1']);
      });
    }

    for (final edge in ['界', '🙂', 'e\u0301', '\x1b[31m']) {
      testWidgets(
        'Unicode and escape-bearing text survives narrow clipping: $edge',
        (t) async {
          final log = <String>[];
          await t.pumpWidget(
            CommandPalette(
              groups: [
                CommandGroup(
                  label: '$edge Group $edge',
                  commands: [
                    Command(
                      label: '$edge ${'long label ' * 8}$edge',
                      trailing: '/$edge',
                      onInvoke: () => log.add(edge),
                    ),
                  ],
                ),
              ],
              onClose: (command) => command?.onInvoke(),
            ),
            size: const Size(36, 10),
          );
          expect(t.screen.text, contains('…'));
          expect(_highlight(t), contains('/'));
          await t.paste(edge);
          expect(t.screen.text, isNot(contains('No command matches')));
          expect(t.screen.text, isNot(contains('\uFFFD')));
          await t.resize(const Size(120, 40));
          await t.pump();
          await t.press('enter');
          expect(log, [edge]);
        },
      );
    }

    testWidgets('unbounded height fits content and still navigates', (t) async {
      final log = <String>[];
      await t.pumpWidget(
        Column(
          children: [
            CommandPalette(
              groups: _groups(log.add, count: 3),
              onClose: (command) => command?.onInvoke(),
            ),
          ],
        ),
      );
      expect(t.screen.text, isNot(contains('more')));
      await t.press('pagedown');
      await t.press('enter');
      expect(log, ['Row 2']);
    });

    testWidgets(
      'removal releases field focus while its parent keeps updating',
      (t) async {
        final visible = ValueNotifier(true);
        final updates = ValueNotifier(0);
        final stream = StreamController<int>();
        final subscription = stream.stream.listen(
          (value) => updates.value = value,
        );
        addTearDown(subscription.cancel);
        addTearDown(stream.close);
        final focus = FocusNode();
        final log = <String>[];
        addTearDown(visible.dispose);
        addTearDown(updates.dispose);
        addTearDown(focus.dispose);
        await t.pumpWidget(
          ListenableBuilder(
            listenable: visible,
            builder: (_) => Column(
              children: [
                Focus(focusNode: focus, autofocus: true, child: Text('back')),
                if (visible.value)
                  ListenableBuilder(
                    listenable: updates,
                    builder: (_) => CommandPalette(
                      groups: _groups(log.add),
                      onClose: (_) {},
                    ),
                  ),
              ],
            ),
          ),
        );
        await t.type('row');
        visible.value = false;
        await t.pump();
        for (var update = 1; update <= 1000; update++) {
          stream.add(update);
        }
        focus.requestFocus();
        await t.pump();
        expect(focus.hasPrimaryFocus, isTrue);
        expect(t.screen.text, isNot(contains('Search commands')));
        visible.value = true;
        await t.pump();
        expect(t.screen.text, contains('Search commands'));
        expect(_highlight(t), contains('Row 0'));
      },
    );
  });
}
