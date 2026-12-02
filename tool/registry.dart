/// Rewrites lib/registry.dart from the ACP Registry's npx and uvx agents,
/// each at the exact version the registry pins. Run from anywhere:
///
///   dart run tool/registry.dart
///
/// chord never reads the registry at run time, so an agent's version moves
/// only when this runs and the diff is committed.
library;

import 'dart:convert';
import 'dart:io';

import 'package:chord/node_semver.dart' as semver;
import 'package:chord/registry.dart' as before;
import 'package:http/http.dart' as http;
import 'package:path/path.dart' as p;

/// Where the registry is.
const registryUrl =
    'https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json';

/// One agent as lib/registry.dart writes it.
typedef Frozen = ({
  String id,
  String name,
  String runner,
  String package,
  String version,
  List<String> args,
  Map<String, String> env,
  String? website,
  String? repository,
});

Future<void> main() async {
  final response = await http.get(Uri.parse(registryUrl));
  if (response.statusCode != 200) {
    stderr.writeln('$registryUrl: ${response.statusCode}');
    exit(1);
  }
  exit(
    await writeRegistry(
      port: p.dirname(p.dirname(p.fromUri(Platform.script))),
      registry: jsonDecode(utf8.decode(response.bodyBytes)),
      fetched: DateTime.now().toUtc().toIso8601String().substring(0, 10),
    ),
  );
}

/// Writes lib/registry.dart under the repository [port] from [registry],
/// fetched on [fetched], and says what moved; answers the exit code,
/// saying on stderr why it is not 0.
Future<int> writeRegistry({
  required String port,
  required Object? registry,
  required String fetched,
}) async {
  final List<Frozen> agents;
  try {
    agents = frozenAgents(registry);
  } on FormatException catch (error) {
    stderr.writeln(error.message);
    return 1;
  }
  for (final id in binaryOnly(registry)) {
    stdout.writeln('$id: left out, binary only.');
  }
  final file = p.join(port, 'lib', 'registry.dart');
  File(file).writeAsStringSync(registrySource(agents, fetched));
  final format = await Process.run(Platform.resolvedExecutable, [
    'format',
    file,
  ]);
  if (format.exitCode != 0) {
    stderr.write(format.stderr);
    return 1;
  }
  final old = {
    for (final agent in before.registryAgents)
      agent.id: '${agent.package}@${agent.version}',
  };
  for (final agent in agents) {
    final was = old.remove(agent.id);
    final now = '${agent.package}@${agent.version}';
    if (was == null) {
      stdout.writeln('${agent.id}: added, $now.');
    } else if (was != now) {
      stdout.writeln('${agent.id}: $was -> $now.');
    }
  }
  for (final id in old.keys) {
    stdout.writeln('$id: dropped.');
  }
  stdout.writeln('${agents.length} agents from $registryUrl, $fetched.');
  return 0;
}

/// The registry's agents that npx or uvx starts, in its order, npx where it
/// offers both. A package at no exact version is refused rather than
/// frozen: a tag or a range would move under chord without a commit.
List<Frozen> frozenAgents(Object? registry) => [
  for (final agent in _agents(registry))
    if (_package(agent) case (final runner, final found))
      _frozen(agent, runner, found),
];

/// The ids of the registry's agents neither npx nor uvx starts, which
/// [frozenAgents] leaves out.
List<String> binaryOnly(Object? registry) => [
  for (final agent in _agents(registry))
    if (_package(agent) == null) _text(agent, 'id'),
];

List<Map<String, Object?>> _agents(Object? registry) {
  if (registry case {'agents': final List<Object?> agents}) {
    return [
      for (final agent in agents)
        if (agent is Map<String, Object?>)
          agent
        else
          throw const FormatException('An agent is not an object.'),
    ];
  }
  throw const FormatException('The registry has no list of agents.');
}

(String, Map<String, Object?>)? _package(Map<String, Object?> agent) {
  final distribution = agent['distribution'];
  if (distribution is! Map<String, Object?>) {
    throw FormatException('${agent['id']}: no distribution.');
  }
  for (final runner in const ['npx', 'uvx']) {
    if (distribution[runner] case final Map<String, Object?> found) {
      return (runner, found);
    }
  }
  return null;
}

Frozen _frozen(
  Map<String, Object?> agent,
  String runner,
  Map<String, Object?> found,
) {
  final id = _text(agent, 'id');
  final spec = _text(found, 'package');
  final exact = runner == 'npx' ? _npmExact(spec) : _pythonExact(spec);
  if (exact == null) {
    throw FormatException('$id: "$spec" is not a package at an exact version.');
  }
  final args = found['args'] ?? const <Object?>[];
  final env = found['env'] ?? const <String, Object?>{};
  if (args is! List || args.any((word) => word is! String)) {
    throw FormatException('$id: args are not a list of strings.');
  }
  if (env is! Map || env.values.any((value) => value is! String)) {
    throw FormatException('$id: env is not a map of strings.');
  }
  return (
    id: id,
    name: _text(agent, 'name'),
    runner: runner,
    package: exact.package,
    version: exact.version,
    args: args.cast<String>(),
    env: env.cast<String, String>(),
    website: agent['website'] as String?,
    repository: agent['repository'] as String?,
  );
}

String _text(Map<String, Object?> json, String key) => switch (json[key]) {
  final String text when text.isNotEmpty => text,
  _ => throw FormatException('${json['id'] ?? json}: no $key.'),
};

typedef _Exact = ({String package, String version});

/// `name@version` or `@scope/name@version`, the version exact as npm's
/// semver reads it.
_Exact? _npmExact(String spec) {
  final at = spec.lastIndexOf('@');
  if (at <= 0) return null;
  final version = spec.substring(at + 1);
  return semver.valid(version) == version
      ? (package: spec.substring(0, at), version: version)
      : null;
}

/// A released PEP 440 version in its normal form: no epoch, no local part.
final _pep440 = RegExp(r'^\d+(\.\d+)*((a|b|rc)\d+)?(\.post\d+)?(\.dev\d+)?$');

final _pythonName = RegExp(r'^[A-Za-z0-9]([A-Za-z0-9._-]*[A-Za-z0-9])?$');

/// uv's own `name@version`, or a requirement pinned with a single `==` and
/// no extras or markers.
_Exact? _pythonExact(String spec) {
  final at = spec.indexOf('@');
  final eq = spec.indexOf('==');
  final (name, version) = at != -1
      ? (spec.substring(0, at), spec.substring(at + 1))
      : eq != -1
      ? (spec.substring(0, eq).trim(), spec.substring(eq + 2).trim())
      : (spec, '');
  return _pythonName.hasMatch(name) && _pep440.hasMatch(version)
      ? (package: name, version: version)
      : null;
}

/// The source of lib/registry.dart, before `dart format` lays it out.
String registrySource(List<Frozen> agents, String fetched) {
  String list(List<String> words) => '[${words.map(_dart).join(', ')}]';
  String map(Map<String, String> env) =>
      '{${[for (final MapEntry(:key, :value) in env.entries) '${_dart(key)}: ${_dart(value)}'].join(', ')}}';
  final entries = [
    for (final agent in agents)
      [
        '  RegistryAgent(',
        '    id: ${_dart(agent.id)},',
        '    name: ${_dart(agent.name)},',
        '    runner: Runner.${agent.runner},',
        '    package: ${_dart(agent.package)},',
        '    version: ${_dart(agent.version)},',
        '    args: ${list(agent.args)},',
        '    env: ${map(agent.env)},',
        if (agent.website case final website?)
          '    website: ${_dart(website)},',
        if (agent.repository case final repository?)
          '    repository: ${_dart(repository)},',
        '  ),',
      ].join('\n'),
  ].join('\n');
  return '''
// Generated by tool/registry.dart from the ACP Registry,
// $registryUrl.
// Do not edit: run `dart run tool/registry.dart` and commit the diff.

/// What starts a registry agent: npx or uvx, with the registry's package.
enum Runner { npx, uvx }

/// An agent the ACP Registry offers through npx or uvx, at the version
/// fetched, with where it says to install it from.
class RegistryAgent {
  /// An agent as the registry lists it.
  const RegistryAgent({
    required this.id,
    required this.name,
    required this.runner,
    required this.package,
    required this.version,
    required this.args,
    required this.env,
    this.website,
    this.repository,
  });

  /// The registry's id, which `chord <name>` takes unless an alias stands in.
  final String id;

  /// What the registry calls it, for people.
  final String name;

  /// Whether npx or uvx runs it.
  final Runner runner;

  /// The package npx or uvx runs.
  final String package;

  /// The exact version of [package] that runs.
  final String version;

  /// The words after the package.
  final List<String> args;

  /// Laid over chord's own environment for the agent alone.
  final Map<String, String> env;

  /// The agent's site, where the registry gives one.
  final String? website;

  /// The agent's repository, where the registry gives one.
  final String? repository;
}

/// The day the registry was fetched.
const fetched = ${_dart(fetched)};

/// The registry's npx and uvx agents, in the registry's order.
const registryAgents = <RegistryAgent>[
$entries
];
''';
}

/// [value] as a single-quoted Dart string.
String _dart(String value) {
  final escaped = value
      .replaceAll(r'\', r'\\')
      .replaceAll("'", r"\'")
      .replaceAll(r'$', r'\$')
      .replaceAll('\n', r'\n');
  return "'$escaped'";
}
