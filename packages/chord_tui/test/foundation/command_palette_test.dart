import 'package:chord_tui/chord_tui.dart';
import 'package:test/test.dart';

const groups = [
  CommandPaletteSection(
    label: 'Suggested',
    rows: [
      CommandPaletteRow(
        value: 'Switch model',
        label: 'Switch model',
        trailing: '/model',
      ),
      CommandPaletteRow(
        value: 'New agent',
        label: 'New agent',
        trailing: '/new',
      ),
    ],
  ),
  CommandPaletteSection(
    label: 'Commands',
    rows: [
      CommandPaletteRow(
        value: 'Clear the session',
        label: 'Clear the session',
        trailing: '/clear',
      ),
      CommandPaletteRow(value: 'Cost', label: 'Cost', trailing: '/cost'),
      CommandPaletteRow(
        value: 'Rename the session',
        label: 'Rename the session',
        trailing: '/rename',
        enabled: false,
      ),
      CommandPaletteRow(value: 'Theme', label: 'Theme', trailing: '/theme'),
    ],
  ),
  CommandPaletteSection(
    label: 'Keys',
    rows: [
      CommandPaletteRow(
        value: 'Pick a code block',
        label: 'Pick a code block',
        trailing: 'ctrl+x b',
      ),
      CommandPaletteRow(value: 'Search prompts', label: 'Search prompts'),
    ],
  ),
];

List<String> labels(CommandPaletteState<String> s) => [
  for (final r in s.results) r.row.label,
];

// The lines as compact strings: `[Group]`, `[Group]^` pinned, blank gaps,
// `>Label` highlighted, `↑ n`/`↓ n` rules.
List<String> drawn(CommandPaletteState s, int budget) => [
  for (final l in s.lines(budget))
    switch (l) {
      CommandGroupLine(:final label, :final pinned) =>
        '[$label]${pinned ? '^' : ''}',
      CommandGapLine() => '',
      CommandRowLine(:final index, :final highlighted) =>
        '${highlighted ? '>' : ' '}${s.results[index].row.label}',
      CommandMoreLine(:final up, :final count) => '${up ? '↑' : '↓'} $count',
    },
];

void main() {
  group('empty query', () {
    test('lists every command by group, the first highlighted', () {
      final s = CommandPaletteState.initial(groups);
      expect(s.grouped, isTrue);
      expect(s.results, hasLength(8));
      expect(s.highlighted, 0);
      expect(s.selected!.label, 'Switch model');
      expect(drawn(s, 20), [
        '[Suggested]',
        '>Switch model',
        ' New agent',
        '',
        '[Commands]',
        ' Clear the session',
        ' Cost',
        ' Rename the session',
        ' Theme',
        '',
        '[Keys]',
        ' Pick a code block',
        ' Search prompts',
      ]);
    });

    test('no groups, or empty ones, give no lines', () {
      final s = CommandPaletteState<String>.initial(const []);
      expect(s.results, isEmpty);
      expect(s.highlighted, -1);
      expect(s.selected, isNull);
      expect(s.chosen, isNull);
      expect(s.lines(10), isEmpty);
      final e = CommandPaletteState.initial(const [
        CommandPaletteSection<String>(label: 'Empty', rows: []),
      ]);
      expect(e.lines(10), isEmpty);
    });
  });

  group('query', () {
    test('one ranked list without groups, the first highlighted', () {
      final s = CommandPaletteState.initial(groups).withQuery('session');
      expect(s.grouped, isFalse);
      expect(labels(s), ['Clear the session', 'Rename the session']);
      expect(s.highlighted, 0);
      expect(drawn(s, 10), ['>Clear the session', ' Rename the session']);
    });

    test('matches the trailing words, and splits the matched letters', () {
      final s = CommandPaletteState.initial(groups).withQuery('ctrl');
      expect(labels(s), ['Pick a code block']);
      final r = s.results.single;
      expect(r.labelMatches, isEmpty);
      expect(r.trailingMatches, [0, 1, 2, 3]);
      final m = CommandPaletteState.initial(groups).withQuery('cost');
      expect(m.results.first.row.label, 'Cost');
      expect(m.results.first.labelMatches, [0, 1, 2, 3]);
    });

    test('the highlight goes back to the first as the query changes', () {
      var s = CommandPaletteState.initial(groups).withQuery('s');
      s = s.moved(2, 10);
      expect(s.highlighted, 2);
      s = s.withQuery('se');
      expect(s.highlighted, 0);
      s = s.moved(1, 10).withQuery('');
      expect(s.highlighted, 0);
      expect(s.grouped, isTrue);
      expect(s.first, 0);
    });

    test('no match: nothing highlighted, no lines, Enter runs nothing', () {
      final s = CommandPaletteState.initial(groups).withQuery('zzzq');
      expect(s.results, isEmpty);
      expect(s.highlighted, -1);
      expect(s.chosen, isNull);
      expect(s.lines(10), isEmpty);
      expect(s.moved(1, 10).highlighted, -1);
      expect(s.paged(10, down: true).highlighted, -1);
      expect(s.withQuery('').highlighted, 0);
    });
  });

  group('highlight', () {
    test('up and down stop at the ends', () {
      var s = CommandPaletteState.initial(groups);
      expect(identical(s.moved(-1, 20), s), isTrue);
      for (var i = 0; i < 20; i++) {
        s = s.moved(1, 20);
      }
      expect(s.highlighted, 7);
      expect(s.selected!.label, 'Search prompts');
      expect(identical(s.moved(1, 20), s), isTrue);
    });

    test('a disabled row is highlighted but not chosen', () {
      final s = CommandPaletteState.initial(groups).moved(4, 20);
      expect(s.selected!.label, 'Rename the session');
      expect(s.chosen, isNull);
      expect(s.moved(1, 20).chosen!.label, 'Theme');
    });

    test('the list follows the highlight, with rules counting commands '
        'and the group name pinned', () {
      var s = CommandPaletteState.initial(groups);
      expect(drawn(s, 6), [
        '[Suggested]',
        '>Switch model',
        ' New agent',
        '↓ 6',
      ]);
      s = s.moved(3, 6);
      expect(s.selected!.label, 'Cost');
      expect(drawn(s, 6), [
        '↑ 2',
        '[Commands]',
        ' Clear the session',
        '>Cost',
        ' Rename the session',
        '↓ 3',
      ]);
      // Still in view: the list stays.
      s = s.moved(1, 6);
      expect(s.first, 2);
      s = s.moved(1, 6);
      expect(s.selected!.label, 'Theme');
      expect(drawn(s, 6), [
        '↑ 3',
        '[Commands]^',
        ' Cost',
        ' Rename the session',
        '>Theme',
        '↓ 2',
      ]);
    });

    test('at the end the last rows show without a rule below', () {
      final s = CommandPaletteState.initial(groups).moved(7, 6);
      expect(drawn(s, 6), [
        '↑ 6',
        '[Keys]',
        ' Pick a code block',
        '>Search prompts',
      ]);
      expect(s.moved(-1, 6).first, s.first);
      final back = s.moved(-7, 6);
      expect(back.first, 0);
      expect(drawn(back, 6).first, '[Suggested]');
    });

    test('a group name never ends the list without a row under it', () {
      final s = CommandPaletteState.initial(groups);
      expect(drawn(s, 5), [
        '[Suggested]',
        '>Switch model',
        ' New agent',
        '↓ 6',
      ]);
    });

    test('pgdn and pgup move a page of the rows shown', () {
      var s = CommandPaletteState.initial(groups);
      s = s.paged(6, down: true);
      expect(s.highlighted, 2);
      s = s.paged(6, down: true);
      expect(s.highlighted, greaterThan(2));
      for (var i = 0; i < 5; i++) {
        s = s.paged(6, down: true);
      }
      expect(s.highlighted, 7);
      for (var i = 0; i < 9; i++) {
        s = s.paged(6, down: false);
      }
      expect(s.highlighted, 0);
      expect(s.first, 0);
    });

    test('a filtered list scrolls without group names', () {
      var s = CommandPaletteState.initial(groups).withQuery('e');
      expect(s.results.length, greaterThan(4));
      s = s.moved(s.results.length, 3);
      final lines = drawn(s, 3);
      expect(lines.first, startsWith('↑ '));
      expect(lines.last, startsWith('>'));
      expect(lines.where((l) => l.startsWith('[')), isEmpty);
    });

    group('compact budgets keep the highlighted row, within the budget', () {
      // Cost, the fourth command: two above it, four below.
      CommandPaletteState<String> at(int budget) =>
          CommandPaletteState.initial(groups).moved(3, budget);

      test('3: the rules and the row, the pinned name given way', () {
        final s = at(3);
        expect(drawn(s, 3), ['↑ 3', '>Cost', '↓ 4']);
        expect(s.moved(1, 3).lines(3), hasLength(3));
        expect(drawn(s.moved(1, 3), 3), ['↑ 4', '>Rename the session', '↓ 3']);
        expect(drawn(CommandPaletteState.initial(groups).moved(1, 3), 3), [
          ' Switch model',
          '>New agent',
          '↓ 6',
        ]);
      });

      test('3 at the end: a command takes the line a pinned name would', () {
        final s = CommandPaletteState.initial(groups).moved(7, 3);
        expect(drawn(s, 3), ['↑ 6', ' Pick a code block', '>Search prompts']);
      });

      test('2: the rule above gives way before the rule below', () {
        expect(drawn(at(2), 2), ['>Cost', '↓ 4']);
      });

      test('1: only the highlighted row', () {
        expect(drawn(at(1), 1), ['>Cost']);
        final first = CommandPaletteState.initial(groups);
        expect(drawn(first, 1), ['>Switch model']);
        expect(drawn(first.moved(7, 1), 1), ['>Search prompts']);
      });

      test('0: nothing drawn, Enter still runs the highlight', () {
        final s = at(0);
        expect(s.lines(0), isEmpty);
        expect(s.chosen!.label, 'Cost');
        final disabled = s.moved(1, 0);
        expect(disabled.lines(0), isEmpty);
        expect(disabled.chosen, isNull);
      });

      test('every budget from 0 to 8 stays within it and shows the row', () {
        for (var budget = 0; budget <= 8; budget++) {
          var s = CommandPaletteState.initial(groups);
          for (var step = 0; step < 16; step++) {
            final lines = s.lines(budget);
            expect(lines.length, lessThanOrEqualTo(budget));
            if (budget > 0) {
              expect(
                lines.whereType<CommandRowLine>().where((l) => l.highlighted),
                hasLength(1),
                reason: 'budget $budget, highlight ${s.highlighted}',
              );
            }
            s = s.moved(step < 8 ? 1 : -1, budget);
          }
        }
      });
    });

    group('the wheel', () {
      test('scrolls the view; the highlight follows into it', () {
        final s = CommandPaletteState.initial(groups).scrolled(2, 6);
        expect(s.first, 2);
        expect(drawn(s, 6), [
          '↑ 2',
          '[Commands]',
          '>Clear the session',
          ' Cost',
          ' Rename the session',
          '↓ 3',
        ]);
        // Back up a row: Clear goes out of view below, so the highlight
        // takes the last row still shown.
        final back = s.scrolled(-1, 6);
        expect(back.first, 1);
        expect(back.selected!.label, 'New agent');
        expect(back.scrolled(1, 6).selected!.label, 'Clear the session');
      });

      test('stops where the last row shows, and at the top', () {
        var s = CommandPaletteState.initial(groups).scrolled(100, 6);
        expect(drawn(s, 6).last, ' Search prompts');
        expect(drawn(s, 6).where((l) => l.startsWith('>')), hasLength(1));
        expect(identical(s.scrolled(1, 6), s), isTrue);
        s = s.scrolled(-100, 6);
        expect(s.first, 0);
        expect(drawn(s, 6).first, '[Suggested]');
        expect(drawn(s, 6).where((l) => l.startsWith('>')), hasLength(1));
      });

      test('a list that fits, no rows or no budget: unchanged', () {
        final s = CommandPaletteState.initial(groups);
        expect(identical(s.scrolled(3, 40), s), isTrue);
        expect(identical(s.scrolled(0, 6), s), isTrue);
        expect(identical(s.scrolled(3, 0), s), isTrue);
        final none = s.withQuery('zzzq');
        expect(identical(none.scrolled(3, 6), none), isTrue);
      });
    });

    group('new sections', () {
      List<CommandPaletteSection<String>> copy() => [
        for (final g in groups)
          CommandPaletteSection(
            label: g.label,
            rows: [
              for (final r in g.rows)
                CommandPaletteRow(
                  value: '${r.value}!',
                  label: r.label,
                  trailing: r.trailing,
                  enabled: r.enabled,
                ),
            ],
          ),
      ];

      test('keep the highlighted row, the query and the scroll', () {
        final s = CommandPaletteState.initial(groups).moved(5, 6);
        final next = s.withSections(copy());
        expect(next.selected!.value, 'Theme!');
        expect(next.first, s.first);
        expect(drawn(next, 6), drawn(s, 6));
        final f = CommandPaletteState.initial(
          groups,
        ).withQuery('s').moved(2, 6);
        final g = f.withSections(copy());
        expect(g.query, 's');
        expect(g.selected!.label, f.selected!.label);
      });

      test('without the highlighted row, the first; with none, none', () {
        final s = CommandPaletteState.initial(groups).moved(5, 6);
        final fewer = s.withSections([groups.first]);
        expect(fewer.highlighted, 0);
        expect(fewer.first, lessThan(fewer.results.length));
        expect(s.withSections(const []).highlighted, -1);
      });
    });
  });
}
