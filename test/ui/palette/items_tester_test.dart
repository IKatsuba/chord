import 'package:chord/acp/schema.dart' as acp;
import 'package:chord/ui/palette/items.dart';
import 'package:test/test.dart';

acp.AvailableCommand _agent(String name, String description, {String? hint}) =>
    acp.AvailableCommand.fromJson({
      'name': name,
      'description': description,
      if (hint != null) 'input': {'hint': hint},
    });

List<PaletteSection> _sections({
  List<acp.AvailableCommand> commands = const [],
  List<PaletteBinding> bindings = const [],
  bool empty = true,
  String agent = 'scripted',
}) => paletteSections(
  agentCommands: commands,
  agent: agent,
  draftEmpty: empty,
  bindings: bindings,
);

Iterable<PaletteItem> _items(List<PaletteSection> sections) =>
    sections.expand((section) => section.items);

void main() {
  group('tester: palette item mapping contract', () {
    test('every local command occurs once and has its specified dispatch', () {
      final items = _items(_sections()).toList();
      const fills = {'new', 'rename', 'team', 'fork'};
      const names = {
        'clear',
        'config',
        'context',
        'cost',
        'effort',
        'exit',
        'fast',
        'fork',
        'help',
        'mcp',
        'model',
        'new',
        'rename',
        'resume',
        'status',
        'team',
        'theme',
        'vim',
      };
      expect(items, hasLength(names.length));
      expect(items.map((item) => item.trailing).toSet(), {
        for (final name in names) '/$name',
      });
      for (final item in items) {
        final name = item.trailing!.substring(1);
        expect(item.title, isNotEmpty);
        expect(item.enabled, isTrue);
        expect(
          item.run,
          fills.contains(name)
              ? PaletteFill('/$name ')
              : PaletteSubmit('/$name'),
        );
      }
    });

    test(
      'all local collisions stay local even when advertisements need input',
      () {
        final baseline = _sections();
        final collisions = [
          for (final item in _items(baseline))
            _agent(
              item.trailing!.substring(1),
              'Advertised override',
              hint: 'words',
            ),
        ];
        final result = _sections(commands: collisions);
        expect(_items(result).toList(), _items(baseline).toList());
        expect(result.map((section) => section.label), [
          'Suggested',
          'Commands',
        ]);
      },
    );

    test(
      'draft changes only disable fills, including an empty advertised hint',
      () {
        final commands = [
          _agent('instant', 'Act immediately'),
          _agent('words', 'Needs words', hint: 'text'),
          _agent('emptyhint', 'An empty hint is still a hint', hint: ''),
        ];
        final ready = _items(_sections(commands: commands)).toList();
        final draft = _items(
          _sections(commands: commands, empty: false),
        ).toList();
        expect(draft, hasLength(ready.length));
        for (var index = 0; index < ready.length; index++) {
          expect(draft[index].title, ready[index].title);
          expect(draft[index].trailing, ready[index].trailing);
          expect(draft[index].run, ready[index].run);
          expect(draft[index].enabled, draft[index].run is! PaletteFill);
        }
        expect(ready.every((item) => item.enabled), isTrue);
      },
    );

    test(
      'agent summaries and names preserve Unicode and escape-bearing data',
      () {
        const name = '界🙂e\u0301';
        const title = '界👩‍💻e\u0301 \x1b[31mcommand\x1b[0m';
        final result = _sections(
          commands: [
            _agent(name, '  $title\r\nDo not use the second line  '),
            _agent('blank', '\t\r\n  '),
          ],
          agent: '界🙂',
        );
        final section = result.singleWhere(
          (section) => section.label == "界🙂's commands",
        );
        expect(section.items.singleWhere((item) => item.trailing == '/$name'), (
          title: title,
          trailing: '/$name',
          run: const PaletteSubmit('/$name'),
          enabled: true,
        ));
        expect(
          section.items.singleWhere((item) => item.trailing == '/blank').title,
          '/blank',
        );
      },
    );

    test(
      'malformed advertisements do not suppress a valid neighbouring row',
      () {
        final result = _sections(
          commands: [
            acp.AvailableCommand.fromJson({
              'name': 7,
              'description': 'Bad name',
            }),
            acp.AvailableCommand.fromJson({'name': 'bad', 'description': 7}),
            acp.AvailableCommand.fromJson({'name': 'missing'}),
            _agent('valid', 'Valid neighbour'),
          ],
        );
        final agent = result.singleWhere(
          (section) => section.label == "scripted's commands",
        );
        expect(agent.items.map((item) => item.trailing), ['/valid']);
      },
    );

    test('only admitted actions are offered, with current key spellings', () {
      const admitted = [
        'Pick a code block',
        'Search prompts',
        r'Edit the prompt in $EDITOR',
        'Paste an image',
        'Toggle transcript details',
        'Cycle permission mode',
        'Enter bash mode',
        'Scroll to the top',
        'Scroll to the bottom',
      ];
      final result = _sections(
        bindings: [
          for (final description in admitted.reversed)
            (description: description, keys: 'rebound $description'),
          (description: 'Answer waiting request', keys: 'alt+a'),
          (description: 'Show shortcuts', keys: 'f12'),
          (description: 'Send prompt', keys: 'enter'),
          (description: 'Interrupt turn or stop command', keys: 'esc'),
          (description: 'Unknown action', keys: 'ctrl+u'),
        ],
      );
      expect(result.last.items.map((item) => item.title), admitted);
      for (final item in result.last.items) {
        expect(item.trailing, 'rebound ${item.title}');
        expect(item.run, PaletteInvoke(item.title));
      }
      final answer = result.first.items.last;
      expect(answer.title, 'Answer what waits on you');
      expect(answer.trailing, 'alt+a');
      expect(answer.run, const PaletteInvoke('Answer waiting request'));
      final help = _items(
        result,
      ).singleWhere((item) => item.title == 'Shortcuts');
      expect(help.trailing, 'f12');
      expect(help.run, const PaletteInvoke('Show shortcuts'));
      expect(
        _items(result).where((item) => item.title == 'Unknown action'),
        isEmpty,
      );
    });

    test(
      'separate session snapshots and repeated advertisements stay independent',
      () {
        final commands = [_agent('alpha', 'Alpha')];
        final bindings = <PaletteBinding>[
          (description: 'Search prompts', keys: 'alt+s'),
        ];
        final original = _sections(commands: commands, bindings: bindings);
        for (var update = 0; update < 1000; update++) {
          final latest = _sections(
            commands: [_agent('beta', 'Beta', hint: 'text')],
            empty: update.isEven,
            agent: 'other',
          );
          final beta = _items(
            latest,
          ).singleWhere((item) => item.trailing == '/beta');
          expect(beta.enabled, update.isEven);
          expect(
            _items(latest).where((item) => item.trailing == '/alpha'),
            isEmpty,
          );
        }
        expect(commands.single.name, 'alpha');
        expect(bindings.single.keys, 'alt+s');
        expect(
          _items(
            original,
          ).singleWhere((item) => item.trailing == '/alpha').enabled,
          isTrue,
        );
        expect(original.last.items.single.trailing, 'alt+s');
        final empty = _sections();
        expect(empty.map((section) => section.label), [
          'Suggested',
          'Commands',
        ]);
      },
    );
  });
}
