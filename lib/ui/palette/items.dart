import '../../acp/schema.dart' as acp;
import '../app/keys.dart' show windowKeyDescriptions;
import '../prompt/commands.dart';

/// What choosing a palette row does.
sealed class PaletteRun {
  const PaletteRun();
}

/// Runs [text], `/name`, as if it had been sent from the prompt.
final class PaletteSubmit extends PaletteRun {
  const PaletteSubmit(this.text);
  final String text;

  @override
  bool operator ==(Object other) =>
      other is PaletteSubmit && other.text == text;

  @override
  int get hashCode => Object.hash(PaletteSubmit, text);

  @override
  String toString() => 'submit $text';
}

/// Puts [text], `/name `, into the empty prompt for the words it takes.
final class PaletteFill extends PaletteRun {
  const PaletteFill(this.text);
  final String text;

  @override
  bool operator ==(Object other) => other is PaletteFill && other.text == text;

  @override
  int get hashCode => Object.hash(PaletteFill, text);

  @override
  String toString() => 'fill $text';
}

/// Invokes the window's binding described as [description], as its key
/// does.
final class PaletteInvoke extends PaletteRun {
  const PaletteInvoke(this.description);
  final String description;

  @override
  bool operator ==(Object other) =>
      other is PaletteInvoke && other.description == description;

  @override
  int get hashCode => Object.hash(PaletteInvoke, description);

  @override
  String toString() => 'invoke $description';
}

/// One palette row: its [title], the command or key on its right, what
/// choosing it does, and whether it can run now.
typedef PaletteItem = ({
  String title,
  String? trailing,
  PaletteRun run,
  bool enabled,
});

/// A named group of palette rows.
typedef PaletteSection = ({String label, List<PaletteItem> items});

/// A described binding of the window, as the palette reads it: what it
/// does and its keys, spelled.
typedef PaletteBinding = ({String description, String keys});

/// What a disabled command row says: its words would replace the draft.
const needsEmptyPrompt = 'needs an empty prompt';

/// chord's commands the Suggested group opens with, in order.
const suggestedCommands = ['model', 'new', 'resume', 'config'];

/// chord's commands that take words, so the palette puts them into the
/// prompt rather than running them.
const wordCommands = {'rename', 'new', 'team', 'fork'};

/// The Suggested row for the window's answer key, by its description.
final answerDescription = windowKeyDescriptions['ctrl+x a']!;

/// The window's keys the Keys group lists, in order, by description: those
/// that do something from anywhere, not in the middle of typing or a mode.
final paletteKeyDescriptions = [
  for (final key in const [
    'ctrl+x b',
    'ctrl+r',
    'ctrl+g',
    'ctrl+v',
    'ctrl+o',
    'shift+tab',
    '!',
    'home',
    'end',
  ])
    windowKeyDescriptions[key]!,
];

final _showShortcuts = windowKeyDescriptions['?']!;

/// The palette's groups: Suggested, chord's commands by title, the agent's
/// advertised commands as [agent] names it, and the window's keys found
/// among [bindings]. A command that takes words is disabled while the
/// prompt holds a draft, as [draftEmpty] says it does not.
List<PaletteSection> paletteSections({
  required List<acp.AvailableCommand> agentCommands,
  required String agent,
  required bool draftEmpty,
  required List<PaletteBinding> bindings,
}) {
  String? keysOf(String description) =>
      bindings.where((b) => b.description == description).firstOrNull?.keys;

  PaletteItem command(CommandItem c) {
    final words = wordCommands.contains(c.name);
    final shortcuts = c.name == 'help' ? keysOf(_showShortcuts) : null;
    return (
      title: c.title ?? c.name,
      trailing: shortcuts ?? '/${c.name}',
      run: shortcuts != null
          ? PaletteInvoke(_showShortcuts)
          : words
          ? PaletteFill('/${c.name} ')
          : PaletteSubmit('/${c.name}'),
      enabled: !words || draftEmpty,
    );
  }

  PaletteItem? key(String description, [String? title]) {
    final keys = keysOf(description);
    if (keys == null) return null;
    return (
      title: title ?? description,
      trailing: keys,
      run: PaletteInvoke(description),
      enabled: true,
    );
  }

  final local = {for (final c in localCommands) c.name: c};
  final own = local.keys.toSet();
  final agentItems = <PaletteItem>[];
  for (final c in agentCommands) {
    try {
      if (own.contains(c.name)) continue;
      final summary = c.description.trim().split('\n').first.trim();
      final words = c.hint != null;
      agentItems.add((
        title: summary.isEmpty ? '/${c.name}' : summary,
        trailing: '/${c.name}',
        run: words ? PaletteFill('/${c.name} ') : PaletteSubmit('/${c.name}'),
        enabled: !words || draftEmpty,
      ));
    } on TypeError {
      // A malformed advertised command cannot be offered.
    }
  }
  agentItems.sort((a, b) => compareCommandNames(a.trailing!, b.trailing!));
  final commands = [
    for (final c in localCommands)
      if (!suggestedCommands.contains(c.name)) command(c),
  ]..sort((a, b) => compareCommandNames(a.title, b.title));
  final keys = [for (final d in paletteKeyDescriptions) ?key(d)];
  return [
    (
      label: 'Suggested',
      items: [
        for (final name in suggestedCommands) command(local[name]!),
        ?key(answerDescription, 'Answer what waits on you'),
      ],
    ),
    (label: 'Commands', items: commands),
    if (agentItems.isNotEmpty) (label: "$agent's commands", items: agentItems),
    if (keys.isNotEmpty) (label: 'Keys', items: keys),
  ];
}
