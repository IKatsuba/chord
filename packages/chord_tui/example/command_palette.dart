import 'package:chord_tui/chord_tui.dart';

void main() => runApp(const PaletteExample());

/// A command palette over a page: Ctrl+P opens it, typing filters, Enter
/// runs the highlighted command, Esc closes; Ctrl+Q quits.
class PaletteExample extends StatefulWidget {
  /// The example.
  const PaletteExample({super.key});

  @override
  State<PaletteExample> createState() => _PaletteExampleState();
}

class _PaletteExampleState extends State<PaletteExample> {
  // Entries are not rebuilt with this widget: the page listens itself.
  final _ran = ValueNotifier('nothing yet');
  var _details = false;

  void _say(String what) => _ran.value = what;

  void _open(BuildContext context) => showCommandPalette(
    context: context,
    groups: [
      CommandGroup(
        label: 'Suggested',
        commands: [
          Command(
            label: 'Switch model',
            trailing: '/model',
            onInvoke: () => _say('Switch model'),
          ),
          Command(
            label: 'New session',
            trailing: '/new',
            onInvoke: () => _say('New session'),
          ),
        ],
      ),
      CommandGroup(
        label: 'Commands',
        commands: [
          for (final (label, name) in const [
            ('Clear the session', 'clear'),
            ('Context window', 'context'),
            ('Cost', 'cost'),
            ('Effort', 'effort'),
            ('Fast mode', 'fast'),
            ('MCP servers', 'mcp'),
            ('Status', 'status'),
            ('Theme', 'theme'),
            ('Vim mode', 'vim'),
          ])
            Command(
              label: label,
              trailing: '/$name',
              onInvoke: () => _say(label),
            ),
          Command(
            label: 'Rename the session',
            trailing: '/rename',
            onInvoke: () {},
            enabled: false,
            disabledReason: 'needs an empty prompt',
          ),
        ],
      ),
      // The page's own described keys, as they are bound now.
      CommandGroup.fromActions(
        context,
        label: 'Keys',
        where: (g) => g.id != null && g.id != 'example:commands',
      ),
    ],
  );

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Actions(
      bindings: [
        Binding('ctrl+q', 'Quit', () => exitApp(context)),
        Binding(
          'ctrl+o',
          'Toggle details',
          () =>
              _say((_details = !_details) ? 'details shown' : 'details hidden'),
          id: 'example:details',
        ),
        Binding(
          'ctrl+x b',
          'Say hello',
          () => _say('hello, from its key'),
          id: 'example:hello',
        ),
      ],
      child: Overlay(
        initialEntries: [
          OverlayEntry(
            builder: (context) => Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: ListenableBuilder(
                    listenable: _ran,
                    builder: (_) => Text('Ran: ${_ran.value}'),
                  ),
                ),
                Builder(
                  builder: (context) => Actions(
                    bindings: [
                      Binding(
                        'ctrl+p',
                        'Commands',
                        () => _open(context),
                        id: 'example:commands',
                      ),
                    ],
                    child: Focus(
                      autofocus: true,
                      debugLabel: 'prompt',
                      child: Text('› ', style: theme.dim),
                    ),
                  ),
                ),
                const KeyHelp(),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
