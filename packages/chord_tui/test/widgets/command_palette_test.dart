import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

/// A page whose prompt opens a palette on ctrl+p, with what ran in [log].
class Page extends StatefulWidget {
  const Page(
    this.log, {
    super.key,
    this.extra = 0,
    this.draft = false,
    this.cancelId,
    this.toggle = false,
    this.filled = false,
    this.closeKeys = const [],
    this.controller,
  });

  /// Closes the palette from outside.
  final CommandPaletteController? controller;

  /// More keys that close the palette.
  final List<String> closeKeys;

  /// Whether the page is full of #, under the box.
  final bool filled;

  /// The palette's Esc id.
  final String? cancelId;

  /// Whether ctrl+p, which opens it, closes it again.
  final bool toggle;

  final List<String> log;

  /// More commands, to make the list scroll.
  final int extra;

  /// Whether Rename is disabled, as with a draft present.
  final bool draft;

  @override
  State<Page> createState() => _PageState();
}

class _PageState extends State<Page> {
  final other = FocusNode(debugLabel: 'other');

  @override
  void dispose() {
    other.dispose();
    super.dispose();
  }

  Future<void>? closed;

  void _open(BuildContext context) {
    final log = widget.log;
    Command run(String label, String trailing) => Command(
      label: label,
      trailing: trailing,
      onInvoke: () => log.add(label),
    );
    closed = showCommandPalette(
      context: context,
      cancelId: widget.cancelId,
      closeKeys: widget.closeKeys,
      controller: widget.controller,
      toggleKey: widget.toggle ? 'ctrl+p' : null,
      toggleId: widget.toggle ? 'app:commands' : null,
      groups: [
        CommandGroup(
          label: 'Suggested',
          commands: [run('Switch model', '/model'), run('New agent', '/new')],
        ),
        CommandGroup(
          label: 'Commands',
          commands: [
            run('Clear the session and start over', '/clear'),
            run('Cost', '/cost'),
            Command(
              label: 'Rename the session',
              trailing: '/rename',
              onInvoke: () => log.add('Rename the session'),
              enabled: !widget.draft,
              disabledReason: 'needs an empty prompt',
            ),
            for (var i = 0; i < widget.extra; i++) run('Extra $i', '/extra$i'),
          ],
        ),
        CommandGroup.fromActions(
          context,
          label: 'Keys',
          where: (g) => g.id == 'pick',
        ),
      ],
    ).then((_) => log.add('closed'));
  }

  @override
  Widget build(BuildContext context) => Actions(
    bindings: [
      Binding(
        'ctrl+x b',
        'Pick a code block',
        () => widget.log.add('pick'),
        id: 'pick',
      ),
      Binding('ctrl+q', 'Quit', () {}),
      Binding('ctrl+o', 'Close from outside', () => widget.controller?.close()),
      Binding('ctrl+y', 'Take the focus', () => other.requestFocus()),
    ],
    child: Overlay(
      initialEntries: [
        OverlayEntry(
          builder: (context) => Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Focus(focusNode: other, child: Text('other')),
              Expanded(
                child: Text(
                  widget.filled
                      ? List.filled(30, '#' * 120).join('\n')
                      : 'transcript',
                ),
              ),
              Builder(
                builder: (context) => Actions(
                  bindings: [
                    Binding('ctrl+p', ' Commands', () => _open(context)),
                  ],
                  child: Focus(
                    autofocus: true,
                    debugLabel: 'prompt',
                    child: Text('> prompt'),
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

/// The box's rows, frame included, from its top-left corner.
List<String> box(WidgetTester t) {
  final lines = t.screen.lines;
  final top = lines.indexWhere((l) => l.contains('╭'));
  final left = lines[top].indexOf('╭');
  final right = lines[top].indexOf('╮');
  final out = <String>[];
  for (var y = top; y < lines.length; y++) {
    out.add(lines[y].substring(left, right + 1));
    if (lines[y].contains('╰')) break;
  }
  return out;
}

/// An inside row of a box [width] wide: [left], then [right] at its end.
String row(String left, String right, int width) =>
    left + ' ' * (width - 3 - left.length - right.length) + right;

/// [rows] without the frame.
List<String> inside(List<String> rows) => [
  for (final r in rows.sublist(1, rows.length - 1))
    r.substring(1, r.length - 1).trimRight(),
];

void main() {
  for (final (size, width) in const [(Size(120, 40), 76), (Size(80, 24), 72)]) {
    testWidgets('empty query: field, groups and marker at $size', (t) async {
      final log = <String>[];
      await t.pumpWidget(Page(log), size: size);
      await t.press('ctrl+p');
      final lines = t.screen.lines;
      final top = size.height * 12 ~/ 100;
      final left = (size.width - width) ~/ 2;
      expect(lines[top].indexOf('╭'), left);
      expect(lines[top].indexOf('╮'), left + width - 1);
      final rows = box(t);
      expect(inside(rows), [
        row(' › Search commands', 'esc', width),
        '',
        ' Suggested',
        row('▌ Switch model', '/model', width),
        row('  New agent', '/new', width),
        '',
        ' Commands',
        row('  Clear the session and start over', '/clear', width),
        row('  Cost', '/cost', width),
        row('  Rename the session', '/rename', width),
        '',
        ' Keys',
        row('  Pick a code block', 'ctrl+x b', width),
      ]);
      final dark = ThemeData.dark();
      expect(t.screen.styleAt(left, top), dark.focus);
      // The marker, the highlighted label bold in the focus colour, its key
      // in the focus colour, a group name bold and dim.
      expect(t.screen.styleAt(left + 1, top + 4), dark.focus);
      expect(t.screen.styleAt(left + 3, top + 4), dark.focus.merge(Style.bold));
      expect(t.screen.styleAt(left + width - 3, top + 4), dark.focus);
      expect(t.screen.styleAt(left + 3, top + 5), dark.text);
      expect(t.screen.styleAt(left + width - 3, top + 5), dark.dim);
      expect(t.screen.styleAt(left + 2, top + 3), dark.dim.merge(Style.bold));
      expect(t.screen.styleAt(left + 4, top + 1), dark.dim);
      // The › in the focus colour; the cursor on the placeholder's first
      // letter.
      expect(t.screen.styleAt(left + 2, top + 1), dark.focus);
      expect(t.screen.buffer.cursor, Offset(left + 4, top + 1));
      await t.type('mo');
      expect(t.screen.buffer.cursor, Offset(left + 6, top + 1));
      await t.press('backspace');
      await t.press('backspace');
      expect(t.screen.buffer.cursor, Offset(left + 4, top + 1));
      expect(t.screen.charAt(left + 4, top + 1), 'S');
    });
  }

  testWidgets('typing ranks one list, matched letters bold; Enter runs it, '
      'closes and gives the focus back', (t) async {
    final log = <String>[];
    await t.pumpWidget(Page(log), size: const Size(80, 24));
    await t.press('ctrl+p');
    await t.type('cost');
    final rows = inside(box(t));
    expect(rows.first, startsWith(' › cost'));
    expect(rows[2], row('▌ Cost', '/cost', 72));
    final dark = ThemeData.dark();
    // The label matched: bold over the highlight's style; the trailing
    // matched too.
    expect(t.screen.styleAt(7, 5), dark.focus.merge(Style.bold));
    expect(t.screen.styleAt(7, 6), dark.text.merge(Style.bold));
    await t.press('enter');
    expect(log, ['Cost', 'closed']);
    expect(t.screen.text, isNot(contains('╭')));
    // The prompt has the focus again: its key opens the palette.
    await t.press('ctrl+p');
    expect(t.screen.text, contains('Search commands'));
  });

  testWidgets('a match on a key bolds it, unhighlighted rows plain', (t) async {
    final log = <String>[];
    await t.pumpWidget(Page(log), size: const Size(80, 24));
    await t.press('ctrl+p');
    await t.type('se');
    final rows = inside(box(t)).skip(2).toList();
    expect(rows.length, greaterThan(1));
    expect(rows.first, startsWith('▌'));
    expect(rows.skip(1).every((r) => r.startsWith(' ')), isTrue);
    expect(rows.any((r) => r.contains('Group')), isFalse);
  });

  testWidgets('no match: one dim row, Enter does nothing, Esc closes', (
    t,
  ) async {
    final log = <String>[];
    await t.pumpWidget(Page(log), size: const Size(80, 24));
    await t.press('ctrl+p');
    await t.type('deploy');
    expect(inside(box(t)), [
      row(' › deploy', 'esc', 72),
      '',
      '   No command matches',
    ]);
    await t.press('enter');
    expect(log, isEmpty);
    for (var i = 0; i < 6; i++) {
      await t.press('backspace');
    }
    expect(inside(box(t))[2], ' Suggested');
    await t.press('esc');
    expect(log, ['closed']);
    expect(t.screen.text, isNot(contains('╭')));
  });

  testWidgets('a disabled row shows why, dim; Enter passes it by', (t) async {
    final log = <String>[];
    await t.pumpWidget(Page(log, draft: true), size: const Size(80, 24));
    await t.press('ctrl+p');
    await t.type('rename');
    final rows = inside(box(t));
    expect(rows[2], row('▌ Rename the session', 'needs an empty prompt', 72));
    expect(t.screen.styleAt(13, 5), ThemeData.dark().dim);
    await t.press('enter');
    expect(log, isEmpty);
  });

  testWidgets('a long list folds under rules, follows the highlight, and '
      'keeps its group name pinned', (t) async {
    final log = <String>[];
    await t.pumpWidget(Page(log, extra: 20), size: const Size(80, 24));
    await t.press('ctrl+p');
    var rows = inside(box(t));
    // 24 rows: the top at 2, the foot 5 rows above the window's.
    expect(box(t), hasLength(18));
    expect(rows.last, startsWith(' ── ↓ '));
    expect(rows.last, contains(' more · pgdn ──'));
    expect(rows.last.length, 69);
    await t.press('pagedown');
    await t.press('pagedown');
    rows = inside(box(t));
    expect(rows[2], startsWith(' ── ↑ '));
    expect(rows[3], ' Commands');
    expect(rows.where((r) => r.startsWith('▌')), hasLength(1));
    for (var i = 0; i < 40; i++) {
      await t.press('down');
    }
    rows = inside(box(t));
    expect(rows.last, startsWith('▌ Pick a code block'));
    await t.press('enter');
    expect(log, ['pick', 'closed']);
  });

  testWidgets('up stops at the first row', (t) async {
    final log = <String>[];
    await t.pumpWidget(Page(log), size: const Size(80, 24));
    await t.press('ctrl+p');
    await t.press('up');
    await t.press('pageup');
    expect(inside(box(t))[3], startsWith('▌ Switch model'));
    await t.press('enter');
    expect(log, ['Switch model', 'closed']);
  });

  testWidgets('below 40 columns: the whole width less 2', (t) async {
    final log = <String>[];
    await t.pumpWidget(Page(log, extra: 20), size: const Size(36, 24));
    await t.press('ctrl+p');
    final rows = box(t);
    expect(t.screen.lines[2].indexOf('╭'), 1);
    expect(rows.first.length, 34);
    // A long label ends in …; the key column never cuts.
    expect(
      inside(rows),
      contains(matches(RegExp(r'^  Clear the session and.*… +/clear$'))),
    );
  });

  testWidgets('below 12 rows: the field and 3 rows, with no group names', (
    t,
  ) async {
    final log = <String>[];
    await t.pumpWidget(Page(log), size: const Size(80, 10));
    await t.press('ctrl+p');
    final rule = ' ── ↓ 4 more · pgdn ${'─' * 55}';
    expect(inside(box(t)).sublist(2), [
      row('▌ Switch model', '/model', 78),
      row('  New agent', '/new', 78),
      rule,
    ]);
    await t.press('down');
    expect(inside(box(t)).sublist(2), [
      row('  Switch model', '/model', 78),
      row('▌ New agent', '/new', 78),
      rule,
    ]);
    // At the end a command takes the line a name would.
    for (var i = 0; i < 9; i++) {
      await t.press('down');
    }
    expect(inside(box(t)).sublist(2), [
      ' ── ↑ 4 more ${'─' * 62}',
      row('  Rename the session', '/rename', 78),
      row('▌ Pick a code block', 'ctrl+x b', 78),
    ]);
  });

  MouseEvent wheel(int rows) => MouseEvent(
    MouseEventKind.wheel,
    position: const Offset(40, 8),
    scrollDelta: Offset(0, rows),
  );

  testWidgets('the wheel scrolls the list; the highlight stays in view', (
    t,
  ) async {
    final log = <String>[];
    await t.pumpWidget(Page(log, extra: 20), size: const Size(80, 24));
    await t.press('ctrl+p');
    await t.mouse(wheel(3));
    var rows = inside(box(t));
    expect(rows[2], ' ── ↑ 3 more ${'─' * 56}');
    expect(rows[3], ' Commands');
    // Switch model scrolled away: the highlight is on the first row shown.
    expect(rows[4], startsWith('▌ Cost'));
    await t.mouse(wheel(100));
    rows = inside(box(t));
    expect(rows.last, startsWith('  Pick a code block'));
    expect(rows.where((r) => r.startsWith('▌')), hasLength(1));
    await t.mouse(wheel(-100));
    rows = inside(box(t));
    expect(rows[2], ' Suggested');
    expect(rows.where((r) => r.startsWith('▌')), hasLength(1));
    await t.press('enter');
    expect(log, hasLength(2));
  });

  testWidgets('a keymap moves the close key by its id, and the field says '
      'so', (t) async {
    final log = <String>[];
    await t.pumpWidget(
      Keymap(
        data: KeymapData({
          'select:cancel': [Chord.parse('ctrl+g')],
        }),
        child: Page(log, cancelId: 'select:cancel'),
      ),
      size: const Size(80, 24),
    );
    await t.press('ctrl+p');
    expect(inside(box(t)).first, row(' › Search commands', 'ctrl+g', 72));
    await t.press('esc');
    expect(log, isEmpty);
    expect(t.screen.text, contains('Search commands'));
    await t.press('ctrl+g');
    expect(log, ['closed']);
    expect(t.screen.text, isNot(contains('╭')));
  });

  testWidgets('the key that opened it closes it again, as a keymap '
      'moves it', (t) async {
    final log = <String>[];
    await t.pumpWidget(Page(log, toggle: true), size: const Size(80, 24));
    await t.press('ctrl+p');
    await t.type('co');
    await t.press('ctrl+p');
    expect(log, ['closed']);
    expect(t.screen.text, isNot(contains('╭')));
    await t.pumpWidget(
      Keymap(
        data: KeymapData({
          'app:commands': [Chord.parse('ctrl+t')],
        }),
        child: Page(log, toggle: true),
      ),
      size: const Size(80, 24),
    );
    await t.press('ctrl+p');
    expect(t.screen.text, contains('Search commands'));
    await t.press('ctrl+t');
    expect(log, ['closed', 'closed']);
  });

  testWidgets('more close keys close it as Esc does, mid-query', (t) async {
    final log = <String>[];
    await t.pumpWidget(
      Page(log, closeKeys: const ['ctrl+c']),
      size: const Size(80, 24),
    );
    await t.press('ctrl+p');
    await t.type('co');
    await t.press('ctrl+c');
    expect(log, ['closed']);
    expect(t.screen.text, isNot(contains('╭')));
    // A key the field edits with stays the field's.
    await t.pumpWidget(
      Page(log, closeKeys: const ['ctrl+u']),
      size: const Size(80, 24),
    );
    await t.press('ctrl+p');
    await t.type('co');
    await t.press('ctrl+u');
    expect(log, ['closed']);
    expect(t.screen.text, contains('Search commands'));
  });

  group('a controller', () {
    testWidgets('closes it from outside, as Esc does; the focus goes back', (
      t,
    ) async {
      final log = <String>[];
      final controller = CommandPaletteController();
      await t.pumpWidget(
        Page(log, controller: controller),
        size: const Size(80, 24),
      );
      expect(controller.isOpen, isFalse);
      controller.close();
      await t.press('ctrl+p');
      expect(controller.isOpen, isTrue);
      await t.type('co');
      await t.press('ctrl+o');
      expect(log, ['closed']);
      expect(t.screen.text, isNot(contains('╭')));
      await t.pump();
      expect(controller.isOpen, isFalse);
      // The prompt has the focus again: its key opens it.
      await t.press('ctrl+p');
      expect(t.screen.text, contains('Search commands'));
    });

    testWidgets('leaves the focus where something else took it meanwhile', (
      t,
    ) async {
      final log = <String>[];
      final controller = CommandPaletteController();
      await t.pumpWidget(
        Page(log, controller: controller),
        size: const Size(80, 24),
      );
      await t.press('ctrl+p');
      await t.press('ctrl+y');
      final other = t.focusManager.primaryFocus;
      expect(other?.debugLabel, 'other');
      controller.close();
      await t.pump();
      expect(t.focusManager.primaryFocus, same(other));
      // Not the prompt's: its key opens nothing.
      await t.press('ctrl+p');
      expect(t.screen.text, isNot(contains('Search commands')));
    });
  });

  testWidgets('without a toggle key, ctrl+p leaves it open', (t) async {
    final log = <String>[];
    await t.pumpWidget(Page(log), size: const Size(80, 24));
    await t.press('ctrl+p');
    await t.press('ctrl+p');
    expect(log, isEmpty);
    expect(t.screen.text, contains('Search commands'));
  });

  testWidgets('a keymap that unbinds the close key hides esc', (t) async {
    final log = <String>[];
    await t.pumpWidget(
      Keymap(
        data: const KeymapData({'select:cancel': []}),
        child: Page(log, cancelId: 'select:cancel'),
      ),
      size: const Size(80, 24),
    );
    await t.press('ctrl+p');
    expect(inside(box(t)).first, ' › Search commands');
  });

  group('TextInput.placeholderUnderCursor', () {
    Widget field({required bool under}) => Column(
      children: [
        TextInput(
          autofocus: true,
          prefix: '> ',
          placeholder: 'Search',
          placeholderUnderCursor: under,
        ),
      ],
    );

    testWidgets('puts the cursor on the first letter', (t) async {
      await t.pumpWidget(field(under: true), size: const Size(80, 24));
      expect(t.screen.lines.first, '> Search');
      expect(t.screen.buffer.cursor, const Offset(2, 0));
    });

    testWidgets('off by default: a cell before it', (t) async {
      await t.pumpWidget(field(under: false), size: const Size(80, 24));
      expect(t.screen.lines.first, '>  Search');
      expect(t.screen.buffer.cursor, const Offset(2, 0));
    });
  });

  testWidgets('the box is opaque: the page never shows between its words', (
    t,
  ) async {
    final log = <String>[];
    await t.pumpWidget(Page(log, filled: true), size: const Size(80, 24));
    await t.press('ctrl+p');
    final rows = box(t);
    expect(rows.join(), isNot(contains('#')));
    await t.type('co');
    expect(box(t).join(), isNot(contains('#')));
  });

  group('rebuilt with new command objects', () {
    testWidgets('keeps the highlighted row, after moving and filtering, and '
        'runs the new callback', (t) async {
      final log = <String>[];
      await t.pumpWidget(Rebuilding(log), size: const Size(80, 24));
      for (var i = 0; i < 3; i++) {
        await t.press('down');
      }
      expect(t.screen.text, contains('▌ Cost'));
      await t.press('ctrl+r');
      await t.press('ctrl+r');
      expect(t.screen.text, contains('▌ Cost'));
      await t.type('se');
      await t.press('down');
      final before = t.screen.lines;
      await t.press('ctrl+r');
      expect(t.screen.lines, before);
      await t.press('enter');
      expect(log.single, 'Rename the session 3');
    });
  });
}

/// A palette rebuilt with fresh commands on ctrl+r; each run logs the label
/// and the generation that made it.
class Rebuilding extends StatefulWidget {
  const Rebuilding(this.log, {super.key});
  final List<String> log;

  @override
  State<Rebuilding> createState() => _RebuildingState();
}

class _RebuildingState extends State<Rebuilding> {
  var generation = 0;

  @override
  Widget build(BuildContext context) {
    final g = generation;
    Command run(String label, String trailing) => Command(
      label: label,
      trailing: trailing,
      onInvoke: () => widget.log.add('$label $g'),
    );
    return Actions(
      bindings: [
        Binding('ctrl+r', 'Rebuild', () => setState(() => generation++)),
      ],
      child: CommandPalette(
        onClose: (c) => c?.onInvoke(),
        groups: [
          CommandGroup(
            label: 'Suggested',
            commands: [run('Switch model', '/model'), run('New agent', '/new')],
          ),
          CommandGroup(
            label: 'Commands',
            commands: [
              run('Clear the session', '/clear'),
              run('Cost', '/cost'),
              run('Rename the session', '/rename'),
              run('Status', '/status'),
            ],
          ),
        ],
      ),
    );
  }
}
