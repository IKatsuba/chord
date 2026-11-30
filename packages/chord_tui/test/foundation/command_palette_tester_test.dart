import 'package:chord_tui/chord_tui.dart';
import 'package:test/test.dart';

CommandPaletteState<String> _palette(List<int> sizes) =>
    CommandPaletteState.initial([
      for (var group = 0; group < sizes.length; group++)
        CommandPaletteSection(
          label: 'Group $group',
          rows: [
            for (var row = 0; row < sizes[group]; row++)
              CommandPaletteRow(
                label: 'Command $group:$row',
                trailing: '/command-$group-$row',
                enabled: row.isEven,
                value: '$group:$row',
              ),
          ],
        ),
    ]);

void _checkViewport(CommandPaletteState<String> state, int budget) {
  final lines = state.lines(budget);
  expect(lines.length, lessThanOrEqualTo(budget < 0 ? 0 : budget));
  final rows = lines.whereType<CommandRowLine>().toList();
  if (state.results.isEmpty || budget <= 0) {
    expect(rows, isEmpty);
    return;
  }
  expect(rows, isNotEmpty);
  expect(rows.where((row) => row.highlighted).map((row) => row.index), [
    state.highlighted,
  ]);
  expect(rows.map((row) => row.index).toSet().length, rows.length);
  expect(rows.first.index, state.first);
  for (var index = 1; index < rows.length; index++) {
    expect(rows[index].index, rows[index - 1].index + 1);
  }
  for (final rule in lines.whereType<CommandMoreLine>()) {
    expect(rule.count, greaterThan(0));
    expect(
      rule.count,
      rule.up ? rows.first.index : state.results.length - rows.last.index - 1,
    );
  }
  for (var index = 0; index < lines.length; index++) {
    if (lines[index] is CommandGroupLine) {
      expect(index + 1, lessThan(lines.length));
      expect(lines[index + 1], isA<CommandRowLine>());
      final header = lines[index] as CommandGroupLine;
      final row = lines[index + 1] as CommandRowLine;
      expect(header.group, state.results[row.index].group);
    }
  }
  if (!state.grouped) {
    expect(lines.whereType<CommandGroupLine>(), isEmpty);
    expect(lines.whereType<CommandGapLine>(), isEmpty);
  }
}

void main() {
  group('tester: command palette reducer contract', () {
    for (final filtered in [false, true]) {
      test(
        'compact budgets and bidirectional traversal, filtered=$filtered',
        () {
          for (final sizes in [
            [0],
            [0, 1, 0],
            [1, 1, 1, 1, 1, 1],
            [0, 3, 0, 7, 1, 0],
          ]) {
            for (var budget = 0; budget <= 14; budget++) {
              var state = _palette(sizes);
              if (filtered) state = state.withQuery('command');
              for (final direction in [1, -1]) {
                for (var step = 0; step < state.results.length + 2; step++) {
                  _checkViewport(state, budget);
                  state = state.moved(direction, budget);
                }
              }
              expect(state.highlighted, state.results.isEmpty ? -1 : 0);
            }
          }
        },
      );

      test('paging counts visible commands, filtered=$filtered', () {
        for (var budget = 0; budget <= 14; budget++) {
          var state = _palette([2, 0, 3, 6]);
          if (filtered) state = state.withQuery('command');
          for (final down in [true, false]) {
            for (var step = 0; step < 13; step++) {
              final shown = state
                  .lines(budget)
                  .whereType<CommandRowLine>()
                  .length;
              final distance = shown == 0 ? 1 : shown;
              final expected =
                  (state.highlighted + (down ? distance : -distance)).clamp(
                    0,
                    state.results.length - 1,
                  );
              state = state.paged(budget, down: down);
              expect(state.highlighted, expected);
              _checkViewport(state, budget);
            }
          }
          expect(state.highlighted, 0);
        }
      });
    }

    test('resizing preserves selection and reveals it at each new budget', () {
      for (var selected = 0; selected < 12; selected++) {
        var state = _palette([3, 4, 5]).moved(selected, 40);
        final command = state.selected;
        for (final budget in [24, 1, 0, 3, 2, 12, 40, -1, 1]) {
          state = state.revealed(budget);
          expect(state.selected, same(command));
          expect(state.highlighted, selected);
          _checkViewport(state, budget);
        }
      }
    });

    test(
      'disabled selection survives filtering and paging without invocation',
      () {
        final original = _palette([4, 4]);
        var state = original.withQuery('/command-0-1');
        expect(state.results, hasLength(1));
        expect(state.selected!.enabled, isFalse);
        expect(state.chosen, isNull);
        for (final budget in [0, 1, 2, 24]) {
          state = state.paged(budget, down: true).paged(budget, down: false);
          expect(state.selected!.label, 'Command 0:1');
          expect(state.chosen, isNull);
        }
        state = state.withQuery('no such command');
        for (final budget in [0, 1, 24]) {
          state = state.moved(1000, budget).paged(budget, down: false);
          expect(state.highlighted, -1);
          expect(state.selected, isNull);
          expect(state.chosen, isNull);
          _checkViewport(state, budget);
        }
        state = state.withQuery('');
        expect(state.highlighted, 0);
        expect(state.first, 0);
        expect(state.chosen, same(original.results.first.row));
        expect(original.query, isEmpty);
        expect(original.highlighted, 0);
      },
    );

    test(
      'a thousand query and navigation updates leave prior states intact',
      () {
        final original = _palette([4, 0, 8]);
        var state = original;
        for (var update = 0; update < 1000; update++) {
          state = state.withQuery(update.isEven ? 'command' : '');
          expect(state.highlighted, 0);
          expect(state.first, 0);
          state = state.moved(update % 12, 3).revealed(1);
        }
        _checkViewport(state, 1);
        expect(original.query, isEmpty);
        expect(original.highlighted, 0);
        expect(original.first, 0);
        expect(original.results, hasLength(12));
      },
    );

    test('Unicode and escape-bearing data retain their labels and keys', () {
      const labels = [
        '界command界',
        '👩‍💻command🙂',
        'e\u0301commande\u0301',
        '\x1b[31mcommand\x1b[0m',
      ];
      final state = CommandPaletteState.initial([
        CommandPaletteSection(
          label: '界🙂e\u0301\x1b[0m',
          rows: [
            for (var index = 0; index < labels.length; index++)
              CommandPaletteRow(
                label: labels[index],
                trailing: '/unique$index',
                value: '$index',
              ),
          ],
        ),
      ]);
      for (var index = 0; index < labels.length; index++) {
        final found = state.withQuery('/unique$index');
        expect(found.results, hasLength(1));
        expect(found.selected!.label, labels[index]);
        expect(
          found.results.single.trailingMatches,
          List.generate(8, (i) => i),
        );
        _checkViewport(found, 1);
      }
    });
  });
}
