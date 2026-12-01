import 'package:chord/acp/schema.dart' as acp;
import 'package:chord/ui/app/keys.dart' show windowKeyDescriptions;
import 'package:chord/ui/palette/items.dart';
import 'package:test/test.dart';

/// The window's described bindings with their default keys.
final bindings = [
  for (final MapEntry(:key, :value) in windowKeyDescriptions.entries)
    (description: value, keys: key),
];

acp.AvailableCommand agentCommand(
  String name,
  String description, {
  String? hint,
}) => acp.AvailableCommand.fromJson({
  'name': name,
  'description': description,
  if (hint != null) 'input': {'hint': hint},
});

final fakeCommands = [
  agentCommand('greet', 'Say hello from the fake agent'),
  agentCommand('echo', 'Repeat what follows the command\nMore.', hint: 'text'),
  agentCommand('model', 'The agent would switch its model'),
  agentCommand('blank', '  '),
];

List<PaletteSection> sections({
  bool draftEmpty = true,
  List<PaletteBinding>? keys,
  List<acp.AvailableCommand>? agent,
}) => paletteSections(
  agentCommands: agent ?? fakeCommands,
  agent: 'fake',
  draftEmpty: draftEmpty,
  bindings: keys ?? bindings,
);

List<String> rows(PaletteSection s) => [
  for (final i in s.items) '${i.title} | ${i.trailing} | ${i.run}',
];

PaletteItem item(String title) => [
  for (final s in sections()) ...s.items,
].firstWhere((i) => i.title == title);

void main() {
  test('groups: Suggested, Commands, the agent\'s, Keys', () {
    expect(
      [for (final s in sections()) s.label],
      ['Suggested', 'Commands', "fake's commands", 'Keys'],
    );
  });

  test('Suggested: four commands and the answer key', () {
    expect(rows(sections().first), [
      'Switch model | /model | submit /model',
      'New agent | /new | fill /new ',
      'Resume a session | /resume | submit /resume',
      'Settings | /config | submit /config',
      'Answer what waits on you | ctrl+x a | invoke Answer waiting request',
    ]);
  });

  test('Commands: by title, without Suggested\'s, help as Shortcuts ?', () {
    expect(rows(sections()[1]), [
      'Clear the session | /clear | submit /clear',
      'Context window | /context | submit /context',
      'Cost | /cost | submit /cost',
      'Effort | /effort | submit /effort',
      'Fast mode | /fast | submit /fast',
      'Fork the conversation | /fork | fill /fork ',
      'MCP servers | /mcp | submit /mcp',
      'Quit chord | /exit | submit /exit',
      'Rename the session | /rename | fill /rename ',
      'Shortcuts | ? | invoke Show shortcuts',
      'Status | /status | submit /status',
      'Teams | /team | fill /team ',
      'Theme | /theme | submit /theme',
      'Vim mode | /vim | submit /vim',
    ]);
  });

  test('the agent\'s: by name, titled by the first line, chord\'s own '
      'names left out; a hint fills', () {
    expect(rows(sections()[2]), [
      '/blank | /blank | submit /blank',
      'Repeat what follows the command | /echo | fill /echo ',
      'Say hello from the fake agent | /greet | submit /greet',
    ]);
    expect([
      for (final s in sections(agent: const [])) s.label,
    ], isNot(contains("fake's commands")));
  });

  test('Keys: the listed window keys, in order, by their bound keys', () {
    expect(rows(sections().last), [
      'Pick a code block | ctrl+x b | invoke Pick a code block',
      'Search prompts | ctrl+r | invoke Search prompts',
      r'Edit the prompt in $EDITOR | ctrl+g | invoke Edit the prompt in $EDITOR',
      'Paste an image | ctrl+v | invoke Paste an image',
      'Toggle transcript details | ctrl+o | invoke Toggle transcript details',
      'Cycle permission mode | shift+tab | invoke Cycle permission mode',
      'Enter bash mode | ! | invoke Enter bash mode',
      'Scroll to the top | home | invoke Scroll to the top',
      'Scroll to the bottom | end | invoke Scroll to the bottom',
    ]);
  });

  test('a rebound key shows its keys; an unbound one has no row', () {
    final keys = [
      for (final b in bindings)
        if (b.description == 'Search prompts')
          (description: b.description, keys: 'ctrl+s')
        else if (b.description != 'Answer waiting request' &&
            b.description != 'Show shortcuts')
          b,
    ];
    final s = sections(keys: keys);
    expect(
      s.last.items.firstWhere((i) => i.title == 'Search prompts').trailing,
      'ctrl+s',
    );
    expect(
      s.first.items.map((i) => i.title),
      isNot(contains('Answer what waits on you')),
    );
    final help = s[1].items.firstWhere((i) => i.title == 'Shortcuts');
    expect(help.trailing, '/help');
    expect(help.run, const PaletteSubmit('/help'));
    expect(
      [for (final x in sections(keys: const [])) x.label],
      ['Suggested', 'Commands', "fake's commands"],
    );
  });

  test('with a draft, commands that take words are disabled', () {
    final s = sections(draftEmpty: false);
    final disabled = [
      for (final x in s)
        for (final i in x.items)
          if (!i.enabled) i.trailing,
    ];
    expect(disabled, ['/new', '/fork', '/rename', '/team', '/echo']);
    expect(needsEmptyPrompt, 'needs an empty prompt');
    expect(item('Switch model').enabled, isTrue);
  });
}
