import 'dart:async';

import 'package:meta/meta.dart';

import '../foundation/command_palette.dart';
import '../foundation/geometry.dart';
import '../foundation/picker_state.dart';
import '../foundation/text_editing.dart';
import '../rendering/basic.dart';
import '../rendering/flex.dart';
import '../terminal/style.dart';
import '../text/layout.dart';
import '../text/span.dart';
import '../text/width.dart';
import 'basic.dart';
import 'focus.dart';
import 'focus_manager.dart';
import 'framework.dart';
import 'key_help.dart';
import 'keymap.dart';
import 'layout_builder.dart';
import 'listener.dart';
import 'overlay.dart';
import 'text_input.dart';
import 'theme.dart';
import 'theme_data.dart';

/// One thing a [CommandPalette] can run: its [label], the dim [trailing]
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

  /// What running the command does, once the palette has closed and the
  /// focus is back where it was.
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

  /// Every described action bound around [context] that [where] keeps, by
  /// its description, its first keys as trailing words; running one
  /// invokes the binding its keys do. A [Keymap]'s rebinding shows.
  factory CommandGroup.fromActions(
    BuildContext context, {
    required String label,
    bool Function(BindingGroup group)? where,
  }) {
    final fm = context.owner.focusManager;
    return CommandGroup(
      label: label,
      commands: [
        for (final group in groupBindings(listedBindings(fm, null)))
          if (group.description.isNotEmpty && (where?.call(group) ?? true))
            Command(
              label: group.description,
              trailing: group.chords.first.toString(),
              onInvoke: group.bindings.first.onInvoke,
            ),
      ],
    );
  }

  /// The group's name.
  final String label;

  /// The commands, in the order shown.
  final List<Command> commands;
}

/// Closes a [CommandPalette] from outside it, as when something more
/// urgent than it takes the window; one palette at a time.
class CommandPaletteController {
  void Function()? _close;

  /// Whether a palette is open with this controller.
  bool get isOpen => _close != null;

  /// Closes the open palette as Esc does; nothing when none is.
  void close() => _close?.call();
}

/// Opens a [CommandPalette] of [groups] over the nearest [Overlay], with
/// the focus; the [Future] ends when it closes, and the focus is back
/// where it was. A command chosen runs after that.
///
/// The box is [width] cells wide, or the window less 8 where that is
/// narrower, centred, its top at 12% of the window's height; it grows down
/// to 4 rows above the window's foot. Below 40 columns or 12 rows it takes
/// the whole width less 2 and keeps the field and 3 rows.
Future<void> showCommandPalette({
  required BuildContext context,
  required List<CommandGroup> groups,
  String hintText = 'Search commands',
  int width = 76,
  PickerFilter filter = const FzfPickerFilter(),
  String emptyText = 'No command matches',
  String? cancelId,
  String? toggleKey,
  String? toggleId,
  List<String> closeKeys = const [],
  CommandPaletteController? controller,
}) {
  final overlay = Overlay.of(context);
  final back = context.owner.focusManager.primaryFocus;
  // Around the palette, never focused itself: whether the focus is still
  // inside when it closes.
  final inside = FocusNode(canRequestFocus: false, debugLabel: 'palette');
  final done = Completer<void>();
  late final OverlayEntry entry;
  entry = OverlayEntry(
    builder: (_) => _Placed(
      width: width,
      focusNode: inside,
      child: CommandPalette(
        groups: groups,
        hintText: hintText,
        filter: filter,
        emptyText: emptyText,
        cancelId: cancelId,
        toggleKey: toggleKey,
        toggleId: toggleId,
        closeKeys: closeKeys,
        controller: controller,
        onClose: (command) {
          if (done.isCompleted) return;
          // The focus goes back only from the palette: what took it
          // meanwhile keeps it.
          final had = inside.hasFocus;
          entry
            ..remove()
            ..dispose();
          if (had && back != null && back.attached) back.requestFocus();
          // Disposed once the entry has let go of it.
          context.owner.afterLayout(inside.dispose);
          done.complete();
          command?.onInvoke();
        },
      ),
    ),
  );
  overlay.insert(entry);
  return done.future;
}

/// Where [showCommandPalette] puts the box over the overlay.
class _Placed extends StatelessWidget {
  const _Placed({
    required this.width,
    required this.focusNode,
    required this.child,
  });

  final int width;
  final FocusNode focusNode;
  final Widget child;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, c) {
      final w = c.maxWidth, h = c.maxHeight;
      final narrow = w < 40 || h < 12;
      final boxWidth = narrow ? w - 2 : (width < w - 8 ? width : w - 8);
      final top = h * 12 ~/ 100;
      // The field, its gap, the frame and 3 rows at least.
      final most = h - 4 - top;
      final height = narrow
          ? (most > 7 ? most : (h - top < 7 ? h - top : 7))
          : most;
      if (boxWidth <= 0 || height <= 0) return const SizedBox();
      return Stack(
        children: [
          Positioned(
            left: (w - boxWidth) ~/ 2,
            top: top,
            width: boxWidth,
            child: ConstrainedBox(
              constraints: BoxConstraints(maxHeight: height),
              child: Focus(
                focusNode: focusNode,
                canRequestFocus: false,
                child: child,
              ),
            ),
          ),
        ],
      );
    },
  );
}

/// A command palette: a search field over [groups] of commands, typed to
/// filter, Enter to run the highlighted one, Esc to close; in a rounded
/// frame in the focus colour.
///
/// With an empty query it lists the commands by group; typing gives one
/// list ranked by [filter] against each label and its trailing words, the
/// matched letters bold. Up and down move the highlight, stopping at the
/// ends; page up and page down move a page. Rows out of view fold under
/// `↑ N more` and `↓ N more · pgdn` rules, and the group of the first row
/// shown keeps its name above it. A disabled row is dim and Enter passes
/// it by. Most apps open it with [showCommandPalette].
class CommandPalette extends StatefulWidget {
  /// A palette of [groups] that calls [onClose] with the command chosen,
  /// or null when closed without one.
  const CommandPalette({
    super.key,
    required this.groups,
    required this.onClose,
    this.hintText = 'Search commands',
    this.filter = const FzfPickerFilter(),
    this.emptyText = 'No command matches',
    this.cancelId,
    this.toggleKey,
    this.toggleId,
    this.closeKeys = const [],
    this.controller,
  });

  /// The commands, by group.
  final List<CommandGroup> groups;

  /// Called once with the command Enter chose, or null for Esc.
  final void Function(Command? command) onClose;

  /// The field's placeholder.
  final String hintText;

  /// How a query ranks the commands.
  final PickerFilter filter;

  /// The row shown when nothing matches.
  final String emptyText;

  /// The id of the Esc binding that closes it, for a [Keymap] to move its
  /// key by, as a picker's cancel key; the field's `esc` shows the key
  /// it moves to.
  final String? cancelId;

  /// The key that opened it, which closes it again; none when null.
  final String? toggleKey;

  /// The id of the [toggleKey] binding, for a [Keymap] to move it by, as
  /// it moves the key that opens the palette.
  final String? toggleId;

  /// More keys that close it as Esc does, such as an app's ctrl+c; a key
  /// the field edits with never reaches them.
  final List<String> closeKeys;

  /// Closes it from outside, while it is open.
  final CommandPaletteController? controller;

  @override
  State<CommandPalette> createState() => _CommandPaletteState();
}

class _CommandPaletteState extends State<CommandPalette> {
  final _query = TextEditingController();
  late CommandPaletteState<Command> _state = _initial();
  // The list's lines as last laid out.
  var _budget = 1;

  CommandPaletteState<Command> _initial() =>
      CommandPaletteState.initial(_sections(), filter: widget.filter);

  List<CommandPaletteSection<Command>> _sections() => [
    for (final g in widget.groups)
      CommandPaletteSection(
        label: g.label,
        rows: [
          for (final c in g.commands)
            CommandPaletteRow(
              value: c,
              label: c.label,
              trailing: c.trailing,
              enabled: c.enabled,
            ),
        ],
      ),
  ];

  @override
  void didUpdateWidget(CommandPalette oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.controller != widget.controller) {
      if (oldWidget.controller?._close == _cancel) {
        oldWidget.controller!._close = null;
      }
      widget.controller?._close = _cancel;
    }
    if (oldWidget.filter != widget.filter) {
      _state = _initial().withQuery(_query.text).revealed(_budget);
    } else if (!identical(oldWidget.groups, widget.groups)) {
      // A rebuild with new command objects keeps the highlighted row and
      // the scroll, as a picker keeps its value.
      _state = _state.withSections(_sections()).revealed(_budget);
    }
  }

  @override
  void initState() {
    super.initState();
    widget.controller?._close = _cancel;
  }

  void _cancel() => widget.onClose(null);

  @override
  void dispose() {
    if (widget.controller?._close == _cancel) widget.controller!._close = null;
    _query.dispose();
    super.dispose();
  }

  void _set(CommandPaletteState<Command> next) {
    if (!identical(next, _state)) setState(() => _state = next);
  }

  void _run() {
    final row = _state.chosen;
    if (row != null) widget.onClose(row.value);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final some = _state.results.isNotEmpty;
    return Actions(
      bindings: [
        Binding(
          'up',
          'Previous command',
          () => _set(_state.moved(-1, _budget)),
        ),
        Binding('down', 'Next command', () => _set(_state.moved(1, _budget))),
        Binding(
          'pageup',
          'Page up',
          () => _set(_state.paged(_budget, down: false)),
        ),
        Binding(
          'pagedown',
          'Page down',
          () => _set(_state.paged(_budget, down: true)),
        ),
        Binding('enter', 'Run command', _run, enabled: some),
        Binding(
          'esc',
          'Close commands',
          () => widget.onClose(null),
          id: widget.cancelId,
        ),
        for (final key in widget.closeKeys)
          Binding(key, 'Close commands', () => widget.onClose(null)),
        if (widget.toggleKey case final key?)
          Binding(
            key,
            'Close commands',
            () => widget.onClose(null),
            id: widget.toggleId,
          ),
      ],
      child: Listener(
        behavior: HitTestBehavior.opaque,
        absorbPointerSignal: true,
        onPointerSignal: (event) =>
            _set(_state.scrolled(event.scrollDelta.y, _budget)),
        child: Box(
          border: Border.rounded.withStyle(theme.focus),
          // Opaque: what is under it never shows between its words.
          background: Style.plain,
          padding: const EdgeInsets.only(right: 1),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _field(theme),
              Text(''),
              if (some)
                Flexible(child: LayoutBuilder(builder: _list))
              else
                Text(
                  '   ${widget.emptyText}',
                  style: theme.dim,
                  softWrap: false,
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _field(ThemeData theme) => SizedBox(
    height: 1,
    child: Row(
      children: [
        Expanded(
          child: TextInput(
            controller: _query,
            autofocus: true,
            prefix: ' › ',
            prefixStyle: theme.focus,
            placeholder: widget.hintText,
            placeholderUnderCursor: true,
            onSubmit: (_) => _run(),
            onChanged: (text) => _set(_state.withQuery(text).revealed(_budget)),
          ),
        ),
        if (_closeKey() case final key?) Text(' $key', style: theme.dim),
      ],
    ),
  );

  // The key that closes it, as the keymap binds it; none when unbound.
  String? _closeKey() {
    final id = widget.cancelId;
    final keys = id == null ? null : Keymap.of(context).keysFor(id);
    if (keys == null) return 'esc';
    return keys.isEmpty ? null : keys.first.toString();
  }

  Widget _list(BuildContext context, BoxConstraints constraints) {
    final theme = Theme.of(context);
    final rows = constraints.hasBoundedHeight ? constraints.maxHeight : 1 << 20;
    final budget = rows < 3 ? 3 : rows;
    if (budget != _budget) {
      _budget = budget;
      final shown = _state.revealed(budget);
      if (!identical(shown, _state)) {
        context.owner.afterLayout(() => mounted ? _set(shown) : null);
      }
    }
    final width = constraints.maxWidth;
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final line in _state.lines(budget))
          switch (line) {
            CommandGroupLine(:final label) => Text(
              ' $label',
              style: theme.dim.merge(Style.bold),
              softWrap: false,
              overflow: TextOverflow.ellipsis,
            ),
            CommandGapLine() => Text(''),
            CommandMoreLine(:final up, :final count) => Text(
              ' ${_rule(up, count, width - 1)}',
              style: theme.dim,
              softWrap: false,
            ),
            CommandRowLine(:final index, :final highlighted) => _row(
              theme,
              _state.results[index],
              highlighted,
            ),
          },
      ],
    );
  }

  static String _rule(bool up, int count, int width) {
    final whole = '── ${up ? '↑' : '↓'} $count more${up ? '' : ' · pgdn'} ';
    final text = cellWidth(whole) <= width || up ? whole : '── ↓ $count more ';
    final fill = width - cellWidth(text);
    return fill > 0 ? text + '─' * fill : text;
  }

  Widget _row(
    ThemeData theme,
    CommandPaletteResult<Command> result,
    bool highlighted,
  ) {
    final command = result.row.value;
    final enabled = command.enabled;
    final labelStyle = !enabled
        ? theme.dim
        : highlighted
        ? theme.focus.merge(Style.bold)
        : theme.text;
    final trailing = enabled
        ? command.trailing
        : (command.disabledReason ?? command.trailing);
    final trailingStyle = enabled && highlighted ? theme.focus : theme.dim;
    return Row(
      children: [
        SizedBox(
          width: 2,
          child: Text(highlighted ? '▌' : ' ', style: theme.focus),
        ),
        Expanded(
          child: Text.rich(
            _marked(command.label, result.labelMatches, labelStyle),
            softWrap: false,
            overflow: TextOverflow.ellipsis,
          ),
        ),
        if (trailing != null && trailing.isNotEmpty)
          Text.rich(
            TextSpan(
              ' ',
              children: [
                _marked(
                  trailing,
                  enabled ? result.trailingMatches : const [],
                  trailingStyle,
                ),
              ],
            ),
            softWrap: false,
          ),
      ],
    );
  }

  // [text] in [style], the letters at [positions] bold.
  static TextSpan _marked(String text, List<int> positions, Style style) {
    if (positions.isEmpty) return TextSpan(text, style: style);
    final hits = positions.toSet();
    final runs = <TextSpan>[];
    var start = 0;
    for (var i = 1; i <= text.length; i++) {
      if (i == text.length || hits.contains(i) != hits.contains(start)) {
        final run = text.substring(start, i);
        runs.add(
          TextSpan(run, style: hits.contains(start) ? Style.bold : null),
        );
        start = i;
      }
    }
    return TextSpan('', style: style, children: runs);
  }
}
