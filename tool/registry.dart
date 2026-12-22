/// Rewrites lib/registry.dart from the ACP Registry's npx and uvx agents:
/// their names, launch words and environment as the registry gives them,
/// each package at its latest stable release on its own index (npm's
/// `latest` tag, PyPI's newest final release not yanked), not at the
/// version the registry lists, which may lag or be a prerelease (Q478).
/// Run from anywhere:
///
///   dart run tool/registry.dart
///
/// chord never reads the registry at run time, so an agent's version moves
/// only when this runs and the diff is committed.
library;

import 'dart:convert';
import 'dart:io';

import 'package:chord/node_semver.dart' as semver;
import 'package:http/http.dart' as http;
import 'package:path/path.dart' as p;

/// Where the registry is.
const registryUrl =
    'https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json';

/// Where npm's registry is.
final npmRegistry = Uri.parse('https://registry.npmjs.org/');

/// Where PyPI's JSON API is.
final pypiApi = Uri.parse('https://pypi.org/pypi/');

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
  final client = http.Client();
  final int code;
  try {
    final response = await client.get(Uri.parse(registryUrl));
    if (response.statusCode != 200) {
      stderr.writeln('$registryUrl: ${response.statusCode}');
      exit(1);
    }
    code = await writeRegistry(
      port: p.dirname(p.dirname(p.fromUri(Platform.script))),
      registry: jsonDecode(utf8.decode(response.bodyBytes)),
      fetched: DateTime.now().toUtc().toIso8601String().substring(0, 10),
      latest: latestStable(client),
    );
  } finally {
    client.close();
  }
  exit(code);
}

/// The version an agent's package is pinned at, given the agent as the
/// registry lists it.
typedef Latest = Future<String> Function(Frozen agent);

/// Asks [npm] or [pypi] through [client] for an agent's latest stable
/// release: npm's `latest` tag when it is no prerelease, or PyPI's newest
/// final release with a file not yanked. Throws [FormatException] when the
/// index fails or has none.
Latest latestStable(http.Client client, {Uri? npm, Uri? pypi}) =>
    (agent) async {
      final url = agent.runner == 'npx'
          ? (npm ?? npmRegistry).resolve('${agent.package}/latest')
          : (pypi ?? pypiApi).resolve('${agent.package}/json');
      final http.Response response;
      try {
        response = await client.get(url);
      } on Exception catch (error) {
        throw FormatException('${agent.id}: $url: $error');
      }
      if (response.statusCode != 200) {
        throw FormatException('${agent.id}: $url: ${response.statusCode}');
      }
      final Object? json;
      try {
        json = jsonDecode(utf8.decode(response.bodyBytes));
      } on FormatException {
        throw FormatException('${agent.id}: $url is not JSON.');
      }
      return (agent.runner == 'npx' ? _npmLatest(json) : _pypiLatest(json)) ??
          (throw FormatException('${agent.id}: $url has no stable release.'));
    };

String? _npmLatest(Object? json) => switch (json) {
  {'version': final String version}
      when semver.valid(version) == version &&
          semver.prerelease(version) == null =>
    version,
  _ => null,
};

/// A final PEP 440 release in its normal form, a post release included:
/// no epoch, no pre, dev or local part.
final _pythonFinal = RegExp(r'^(\d+(?:\.\d+)*)(?:\.post(\d+))?$');

String? _pypiLatest(Object? json) {
  if (json case {'releases': final Map<String, Object?> releases}) {
    String? best;
    for (final MapEntry(key: version, value: files) in releases.entries) {
      final available =
          files is List &&
          files.any((file) => file is Map && file['yanked'] != true);
      if (!available || !_pythonFinal.hasMatch(version)) continue;
      if (best == null || _pythonCompare(version, best) > 0) best = version;
    }
    return best;
  }
  return null;
}

/// Orders two [_pythonFinal] versions as PEP 440 does: release numbers
/// padded with zeros, then a post release after the release it follows.
int _pythonCompare(String a, String b) {
  final (x, y) = (_pythonFinal.firstMatch(a)!, _pythonFinal.firstMatch(b)!);
  final (xs, ys) = (x[1]!.split('.'), y[1]!.split('.'));
  for (var i = 0; i < xs.length || i < ys.length; i++) {
    final order = BigInt.parse(
      i < xs.length ? xs[i] : '0',
    ).compareTo(BigInt.parse(i < ys.length ? ys[i] : '0'));
    if (order != 0) return order;
  }
  return BigInt.parse(x[2] ?? '-1').compareTo(BigInt.parse(y[2] ?? '-1'));
}

/// Writes lib/registry.dart under the repository [port] from [registry],
/// fetched on [fetched], each package at the version [latest] answers, and
/// says what moved; answers the exit code,
/// saying on stderr why it is not 0. The file is laid out by [dart]'s
/// formatter in a scratch directory, which parses it, and replaces the old
/// one only once that has passed, so a refusal or a failure leaves it as
/// it was.
Future<int> writeRegistry({
  required String port,
  required Object? registry,
  required String fetched,
  required Latest latest,
  String? dart,
}) async {
  final List<Frozen> listed;
  final List<Frozen> agents;
  final List<String> left;
  try {
    listed = frozenAgents(registry);
    left = binaryOnly(registry);
    agents = [for (final agent in listed) _at(agent, await latest(agent))];
  } on FormatException catch (error) {
    stderr.writeln(error.message);
    return 1;
  }
  final scratch = Directory.systemTemp.createTempSync('registry-');
  try {
    final staged = File(p.join(scratch.path, 'registry.dart'))
      ..writeAsStringSync(registrySource(agents, fetched));
    final format = await Process.run(dart ?? Platform.resolvedExecutable, [
      'format',
      staged.path,
    ]);
    if (format.exitCode != 0) {
      stderr
        ..write(format.stdout)
        ..write(format.stderr);
      return 1;
    }
    final file = File(p.join(port, 'lib', 'registry.dart'));
    final old = file.existsSync() ? _pinsIn(file.readAsStringSync()) : {};
    staged.copySync(file.path);
    for (final id in left) {
      stdout.writeln('$id: left out, binary only.');
    }
    for (final (i, agent) in agents.indexed) {
      if (listed[i].version != agent.version) {
        stdout.writeln(
          '${agent.id}: the registry lists ${listed[i].version}, '
          'its latest stable is ${agent.version}.',
        );
      }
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
  } finally {
    scratch.deleteSync(recursive: true);
  }
}

final _pinned = RegExp(
  r"id: '([^']+)',[^)]*?package: '([^']+)',\s*version: '([^']+)'",
);

/// Each agent's `package@version` as the file written before has it, read
/// from its text, not imported: a broken file must not stop the next run.
Map<String, String> _pinsIn(String source) => {
  for (final found in _pinned.allMatches(source))
    found[1]!: '${found[2]}@${found[3]}',
};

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
    if (!distribution.containsKey(runner)) continue;
    if (distribution[runner] case final Map<String, Object?> found) {
      return (runner, found);
    }
    // A runner given wrongly is no reason to call the agent binary-only:
    // that would drop it from chord without a word.
    throw FormatException('${agent['id']}: $runner is not an object.');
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

Frozen _at(Frozen agent, String version) => (
  id: agent.id,
  name: agent.name,
  runner: agent.runner,
  package: agent.package,
  version: version,
  args: agent.args,
  env: agent.env,
  website: agent.website,
  repository: agent.repository,
);

String _text(Map<String, Object?> json, String key) => switch (json[key]) {
  final String text when text.isNotEmpty => text,
  _ => throw FormatException('${json['id'] ?? json}: no $key.'),
};

typedef _Exact = ({String package, String version});

/// A name npm takes for a new package: lowercase and URL-safe, scoped or
/// not, not starting with `.` or `_`, at most 214 characters, as npm's
/// validate-npm-package-name rules it.
final _npmName = RegExp(
  r'^(?:@[a-z0-9~-][a-z0-9._~-]*/)?[a-z0-9~-][a-z0-9._~-]*$',
);

/// `name@version` or `@scope/name@version`: a registry package at a
/// version exact as npm's semver reads it. A URL, a git or file path, an
/// alias (`name@npm:other`) or a tag is none.
_Exact? _npmExact(String spec) {
  final at = spec.lastIndexOf('@');
  if (at <= 0) return null;
  final name = spec.substring(0, at);
  final version = spec.substring(at + 1);
  return name.length <= 214 &&
          _npmName.hasMatch(name) &&
          semver.valid(version) == version
      ? (package: name, version: version)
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

/// [value] as a single-quoted Dart string, every control character
/// escaped.
String _dart(String value) {
  final escaped = StringBuffer();
  for (final unit in value.runes) {
    escaped.write(switch (unit) {
      0x5c => r'\\',
      0x27 => r"\'",
      0x24 => r'\$',
      0x0a => r'\n',
      0x0d => r'\r',
      0x09 => r'\t',
      < 0x20 ||
      0x7f ||
      (>= 0x80 && < 0xa0) ||
      0x2028 ||
      0x2029 => '\\u{${unit.toRadixString(16)}}',
      _ => String.fromCharCode(unit),
    });
  }
  return "'$escaped'";
}
