import 'package:meta/meta.dart';

import 'picker_state.dart';

/// One thing a command palette can run: its [label], the dim [trailing]
/// words on its right (a key or a command), and what [onInvoke] does.
@immutable
class Command {
  /// A command shown as [label], run by [onInvoke].
  const Command({
    required this.label,
    required this.onInvoke,
    this.trailing,
    this.enabled = true,
    this.disabledReason,
  });

  /// What the row says; searched.
  final String label;

  /// What the row shows dim on its right, such as its key; searched.
  final String? trailing;

  /// What running the command does.
  final void Function() onInvoke;

  /// Whether Enter runs it; a disabled row is drawn dim.
  final bool enabled;

  /// The dim words a disabled row shows in place of [trailing].
  final String? disabledReason;
}

/// A named group of [commands], shown under its [label] while the query is
/// empty.
@immutable
class CommandGroup {
  /// The group [label] with its [commands], in order.
  const CommandGroup({required this.label, required this.commands});

  /// The group's name.
  final String label;

  /// The commands, in the order shown.
  final List<Command> commands;
}

/// One command among a palette's results: the [command], the [group] it
/// belongs to by index, and the letters the query matched in its label and
/// its trailing words.
typedef CommandResult = ({
  Command command,
  int group,
  List<int> labelMatches,
  List<int> trailingMatches,
});

/// One line of a palette's list as drawn, top to bottom.
sealed class CommandPaletteLine {
  const CommandPaletteLine();
}

/// A group's name; [pinned] when it heads the list for a group whose
/// first rows are scrolled away.
final class CommandGroupLine extends CommandPaletteLine {
  /// The name of group [group].
  const CommandGroupLine(this.group, this.label, {this.pinned = false});

  /// The group's index.
  final int group;

  /// The group's name.
  final String label;

  /// Whether the group's first rows are out of view above.
  final bool pinned;

  @override
  bool operator ==(Object other) =>
      other is CommandGroupLine &&
      other.group == group &&
      other.label == label &&
      other.pinned == pinned;

  @override
  int get hashCode => Object.hash(group, label, pinned);

  @override
  String toString() => 'group($label${pinned ? ', pinned' : ''})';
}

/// The blank line between two groups.
final class CommandGapLine extends CommandPaletteLine {
  /// The gap.
  const CommandGapLine();

  @override
  bool operator ==(Object other) => other is CommandGapLine;

  @override
  int get hashCode => 0;

  @override
  String toString() => 'gap';
}

/// Result [index]'s row; [highlighted] when it is the highlighted one.
final class CommandRowLine extends CommandPaletteLine {
  /// The row of result [index].
  const CommandRowLine(this.index, {this.highlighted = false});

  /// The result's place in [CommandPaletteState.results].
  final int index;

  /// Whether it is the highlighted result.
  final bool highlighted;

  @override
  bool operator ==(Object other) =>
      other is CommandRowLine &&
      other.index == index &&
      other.highlighted == highlighted;

  @override
  int get hashCode => Object.hash(index, highlighted);

  @override
  String toString() => 'row($index${highlighted ? ', highlighted' : ''})';
}

/// The rule saying [count] commands are out of view, above when [up], else
/// below.
final class CommandMoreLine extends CommandPaletteLine {
  /// [count] commands hidden above when [up], else below.
  const CommandMoreLine({required this.up, required this.count});

  /// Whether the hidden commands are above.
  final bool up;

  /// How many commands are hidden that way.
  final int count;

  @override
  bool operator ==(Object other) =>
      other is CommandMoreLine && other.up == up && other.count == count;

  @override
  int get hashCode => Object.hash(up, count);

  @override
  String toString() => 'more(${up ? '↑' : '↓'} $count)';
}

/// What a command palette shows, as plain data: its groups, the query, the
/// ranked results, the highlighted one and the first result in view.
///
/// An empty query lists every command by group; any other gives one list
/// ranked by [filter] against each label and its trailing words. The
/// highlight is a [PickerState]'s, so it stops at either end.
class CommandPaletteState {
  CommandPaletteState._(this.groups, this.filter, this._picker, this.first)
    : _flat = _flatten(groups);

  /// The palette as it opens: every command, the first highlighted.
  factory CommandPaletteState.initial(
    List<CommandGroup> groups, {
    PickerFilter filter = const FzfPickerFilter(),
  }) {
    final flat = _flatten(groups);
    return CommandPaletteState._(
      groups,
      filter,
      PickerState.initial([
        for (var i = 0; i < flat.length; i++)
          PickerItem(value: i, label: _searched(flat[i].command)),
      ]),
      0,
    );
  }

  /// The groups, as given.
  final List<CommandGroup> groups;

  /// How a query ranks the commands.
  final PickerFilter filter;

  final PickerState<int> _picker;
  final List<({Command command, int group})> _flat;

  /// The first result in view.
  final int first;

  static List<({Command command, int group})> _flatten(
    List<CommandGroup> groups,
  ) => [
    for (var g = 0; g < groups.length; g++)
      for (final c in groups[g].commands) (command: c, group: g),
  ];

  // The label and the trailing words, one space apart, as one string to
  // match.
  static String _searched(Command c) =>
      c.trailing == null ? c.label : '${c.label} ${c.trailing}';

  /// The query.
  String get query => _picker.query;

  /// Whether the results are shown by group, as with an empty query.
  bool get grouped => query.isEmpty;

  /// The commands the query matches, best first, or every command by
  /// group when it is empty.
  late final List<CommandResult> results = [
    for (final m in _picker.results) _result(m),
  ];

  CommandResult _result(PickerMatch m) {
    final at = _flat[m.index];
    final split = at.command.label.length + 1;
    return (
      command: at.command,
      group: at.group,
      labelMatches: [
        for (final p in m.matchedPositions)
          if (p < split - 1) p,
      ],
      trailingMatches: [
        for (final p in m.matchedPositions)
          if (p >= split) p - split,
      ],
    );
  }

  /// The highlighted result's index, or -1 when nothing matches.
  int get highlighted => _picker.highlighted;

  /// The highlighted command, or null when nothing matches.
  Command? get selected =>
      highlighted < 0 ? null : results[highlighted].command;

  /// The command Enter runs: the highlighted one when it is enabled.
  Command? get chosen {
    final c = selected;
    return c != null && c.enabled ? c : null;
  }

  /// The results for [query], the first highlighted and in view.
  CommandPaletteState withQuery(String query) {
    if (query == this.query) return this;
    final picker = _picker.withQuery(query, filter);
    return CommandPaletteState._(
      groups,
      filter,
      picker.results.isEmpty ? picker : _first(picker),
      0,
    );
  }

  static PickerState<int> _first(PickerState<int> p) => p.moved(-p.highlighted);

  /// The highlight moved [step] results, stopping at either end, with the
  /// list scrolled to show it in [budget] lines.
  CommandPaletteState moved(int step, int budget) {
    final picker = _picker.moved(step);
    if (identical(picker, _picker) || picker.highlighted == highlighted) {
      return this;
    }
    return CommandPaletteState._(
      groups,
      filter,
      picker,
      first,
    ).revealed(budget);
  }

  /// The highlight moved a page: as many results as [budget] lines show,
  /// down when [down], else up.
  CommandPaletteState paged(int budget, {required bool down}) {
    final shown = lines(budget).whereType<CommandRowLine>().length;
    final step = shown > 0 ? shown : 1;
    return moved(down ? step : -step, budget);
  }

  /// The same, scrolled as little as shows the highlight in [budget]
  /// lines.
  CommandPaletteState revealed(int budget) {
    if (highlighted < 0) return this;
    var top = first.clamp(0, results.length - 1);
    if (highlighted < top) top = highlighted;
    while (top < highlighted && !_shows(top, budget, highlighted)) {
      top++;
    }
    return top == first
        ? this
        : CommandPaletteState._(groups, filter, _picker, top);
  }

  bool _shows(int top, int budget, int index) =>
      _lines(top, budget).any((l) => l is CommandRowLine && l.index == index);

  /// The list's lines in [budget] lines, from [first]: group names and the
  /// gaps between groups while [grouped], the rows, and a rule for the
  /// commands out of view above or below.
  List<CommandPaletteLine> lines(int budget) => _lines(first, budget);

  // What the list keeps, fullest first: group names, the rule above, the
  // rule below. Where too few lines show the highlighted row even scrolled
  // to it, the names give way first, then the rule above, then the rule
  // below; other rows give way by scrolling.
  static const _keeps = [
    (names: true, up: true, down: true),
    (names: false, up: true, down: true),
    (names: false, up: false, down: true),
    (names: false, up: false, down: false),
  ];

  List<CommandPaletteLine> _lines(int top, int budget) {
    if (results.isEmpty || budget <= 0) return const [];
    top = top.clamp(0, results.length - 1);
    final at = highlighted < 0 ? 0 : highlighted;
    final keep = _keeps.firstWhere(
      (k) => _fit(at, budget, k).any((l) => l is CommandRowLine),
      orElse: () => _keeps.last,
    );
    return _fit(top, budget, keep);
  }

  List<CommandPaletteLine> _fit(
    int top,
    int budget,
    ({bool names, bool up, bool down}) keep,
  ) {
    final all = _fill(top, budget, names: keep.names, up: keep.up);
    if (all.$2 == results.length || !keep.down) return all.$1;
    final some = _fill(top, budget - 1, names: keep.names, up: keep.up);
    return [
      ...some.$1,
      CommandMoreLine(up: false, count: results.length - some.$2),
    ];
  }

  // The lines from result [top] that fit [budget], and the index past the
  // last result shown.
  (List<CommandPaletteLine>, int) _fill(
    int top,
    int budget, {
    required bool names,
    required bool up,
  }) {
    final out = <CommandPaletteLine>[];
    if (up && top > 0 && budget > 0) {
      out.add(CommandMoreLine(up: true, count: top));
    }
    var group = -1;
    var at = top;
    for (; at < results.length; at++) {
      final g = grouped && names ? results[at].group : -1;
      if (g != group) {
        final head = [
          if (group >= 0) const CommandGapLine(),
          CommandGroupLine(
            g,
            groups[g].label,
            pinned: at == top && at > 0 && results[at - 1].group == g,
          ),
        ];
        if (out.length + head.length + 1 > budget) break;
        out.addAll(head);
        group = g;
      }
      if (out.length + 1 > budget) break;
      out.add(CommandRowLine(at, highlighted: at == highlighted));
    }
    return (out, at);
  }
}
