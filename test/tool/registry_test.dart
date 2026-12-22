// tool/registry.dart from a fixture registry, never the network.
import 'dart:convert';
import 'dart:io';

import 'package:chord/registry.dart';
import 'package:http/http.dart' as http;
import 'package:path/path.dart' as p;
import 'package:test/test.dart';

import '../../tool/registry.dart';

Object? _fixture() =>
    jsonDecode(File('test/fixtures/registry/registry.json').readAsStringSync());

/// Each package at the version the registry lists.
Future<String> _listed(Frozen agent) async => agent.version;

/// A loopback package index answering [bodies] by request path, 404
/// elsewhere, and the paths asked.
Future<(Uri, List<String>)> _index(Map<String, Object?> bodies) async {
  final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
  addTearDown(() => server.close(force: true));
  final asked = <String>[];
  server.listen((request) {
    asked.add(request.uri.path);
    final body = bodies[request.uri.path];
    request.response
      ..statusCode = body == null ? 404 : 200
      ..write(body == null ? '' : jsonEncode(body))
      ..close();
  });
  return (Uri.parse('http://127.0.0.1:${server.port}/'), asked);
}

/// One PyPI release's files, yanked or not.
List<Object?> _files({bool yanked = false}) => [
  {'filename': 'x.whl', 'yanked': yanked},
];

void main() {
  test('npx and uvx agents in the registry order, npx where both are', () {
    final agents = frozenAgents(_fixture());
    expect(
      [for (final a in agents) '${a.id} ${a.runner} ${a.package}@${a.version}'],
      [
        'scoped npx @scope/scoped-acp@1.2.3',
        'both npx both@0.1.0',
        'py-eq uvx py-eq@0.10.66',
        'py-at uvx py-at@0.1.44rc1',
      ],
    );
    expect(agents[1].args, ['acp', '--quiet']);
    expect(agents[1].website, 'https://example.com/both');
    expect(agents[0].args, isEmpty);
    expect(agents[0].env, isEmpty);
    expect(agents[2].env, {'PY_MODEL': r"it's $5"});
    expect(binaryOnly(_fixture()), ['binary-only']);
  });

  for (final spec in [
    'moving@latest',
    'ranged@^1.2.3',
    'bare',
    '@scope/bare',
    'pre@1.2',
    'leading@01.2.3',
    'https://example.com/agent@1.2.3',
    'git+https://github.com/owner/agent.git@1.2.3',
    'github:owner/agent@1.2.3',
    'file:../agent@1.2.3',
    './agent@1.2.3',
    'alias@npm:agent@1.2.3',
    '@scope@1.2.3',
    '@Scope/agent@1.2.3',
    'Agent@1.2.3',
    '.agent@1.2.3',
    '_agent@1.2.3',
    'two words@1.2.3',
  ]) {
    test('an npx package at no exact version is refused: $spec', () {
      expect(
        () => frozenAgents({
          'agents': [
            {
              'id': 'x',
              'name': 'X',
              'distribution': {
                'npx': {'package': spec},
              },
            },
          ],
        }),
        throwsA(
          isA<FormatException>().having(
            (e) => e.message,
            'message',
            'x: "$spec" is not a package at an exact version.',
          ),
        ),
      );
    });
  }

  for (final spec in [
    'ranged>=1.0',
    'two==1.0,<2',
    'extra[cli]==1.0',
    'local==1.0+abc',
    'bare',
  ]) {
    test('a uvx package at no exact version is refused: $spec', () {
      expect(
        () => frozenAgents({
          'agents': [
            {
              'id': 'x',
              'name': 'X',
              'distribution': {
                'uvx': {'package': spec},
              },
            },
          ],
        }),
        throwsA(isA<FormatException>()),
      );
    });
  }

  for (final given in <Object?>['bad', null, 1, <Object?>[]]) {
    test('an npx or uvx given as ${given.runtimeType} is refused, not left '
        'out as binary only', () {
      for (final runner in ['npx', 'uvx']) {
        expect(
          () => frozenAgents({
            'agents': [
              {
                'id': 'x',
                'name': 'X',
                'distribution': {runner: given},
              },
            ],
          }),
          throwsA(
            isA<FormatException>().having(
              (e) => e.message,
              'message',
              'x: $runner is not an object.',
            ),
          ),
        );
      }
    });
  }

  /// A port whose lib/registry.dart holds [before].
  String portWith(String before) {
    final port = Directory.systemTemp.createTempSync('registry_test');
    addTearDown(() => port.deleteSync(recursive: true));
    File(p.join(port.path, 'lib/registry.dart'))
      ..createSync(recursive: true)
      ..writeAsStringSync(before);
    return port.path;
  }

  test('a wrongly given runner leaves the file as it was', () async {
    final port = portWith('// before\n');
    final code = await writeRegistry(
      port: port,
      registry: {
        'agents': [
          {
            'id': 'x',
            'name': 'X',
            'distribution': {'npx': 'x@1.0.0'},
          },
        ],
      },
      fetched: '2026-12-02',
      latest: _listed,
    );
    expect(code, 1);
    expect(
      File(p.join(port, 'lib/registry.dart')).readAsStringSync(),
      '// before\n',
    );
  });

  test('a formatter that fails leaves the file as it was', () async {
    final port = portWith('// before\n');
    final failing = File(p.join(port, 'dart'))
      ..writeAsStringSync('#!/bin/sh\necho refused >&2\nexit 65\n');
    Process.runSync('chmod', ['+x', failing.path]);
    final code = await writeRegistry(
      port: port,
      registry: _fixture(),
      fetched: '2026-12-02',
      latest: _listed,
      dart: failing.path,
    );
    expect(code, 1);
    expect(
      File(p.join(port, 'lib/registry.dart')).readAsStringSync(),
      '// before\n',
    );
  }, testOn: 'posix');

  test('every control character in a name, an arg or an env value is '
      'escaped, CR and CRLF included', () async {
    final port = portWith('// before\n');
    final code = await writeRegistry(
      port: port,
      registry: {
        'agents': [
          {
            'id': 'x',
            'name': 'a\rb\r\nc\u0001d\u007fe\u2028f',
            'distribution': {
              'npx': {
                'package': 'x@1.0.0',
                'args': ['tab\there', "quote ' and \$HOME"],
                'env': {'K': 'back\\slash\u0000'},
              },
            },
          },
        ],
      },
      fetched: '2026-12-02',
      latest: _listed,
    );
    expect(code, 0);
    final text = File(p.join(port, 'lib/registry.dart')).readAsStringSync();
    expect(text, contains(r"name: 'a\rb\r\nc\u{1}d\u{7f}e\u{2028}f',"));
    expect(text, contains(r"args: ['tab\there', 'quote \' and \$HOME'],"));
    expect(text, contains(r"env: {'K': 'back\\slash\u{0}'},"));
    expect(
      text.runes.where((unit) => unit < 0x20 && unit != 0x0a),
      isEmpty,
      reason: 'no raw control character but the line breaks',
    );
  });

  test('the tool reads the file it replaces as text, never imports it', () {
    expect(
      File('tool/registry.dart').readAsStringSync(),
      isNot(contains('package:chord/registry.dart')),
    );
  });

  test('writes lib/registry.dart, laid out, and says what moved', () async {
    final port = Directory.systemTemp.createTempSync('registry_test');
    addTearDown(() => port.deleteSync(recursive: true));
    Directory(p.join(port.path, 'lib')).createSync();
    final code = await writeRegistry(
      port: port.path,
      registry: _fixture(),
      fetched: '2026-12-02',
      latest: _listed,
    );
    expect(code, 0);
    final written = File(p.join(port.path, 'lib/registry.dart'));
    final text = written.readAsStringSync();
    expect(text, startsWith('// Generated by tool/registry.dart'));
    expect(text, contains("const fetched = '2026-12-02';"));
    expect(text, contains(r"env: {'PY_MODEL': 'it\'s \$5'},"));
    final check = await Process.run(Platform.resolvedExecutable, [
      'format',
      '--output=none',
      '--set-exit-if-changed',
      written.path,
    ]);
    expect(check.exitCode, 0);
  });

  test('a registry that is not one writes nothing', () async {
    final port = Directory.systemTemp.createTempSync('registry_test');
    addTearDown(() => port.deleteSync(recursive: true));
    Directory(p.join(port.path, 'lib')).createSync();
    final code = await writeRegistry(
      port: port.path,
      registry: {'agents': 'none'},
      fetched: '2026-12-02',
      latest: _listed,
    );
    expect(code, 1);
    expect(File(p.join(port.path, 'lib/registry.dart')).existsSync(), isFalse);
  });

  test('lib/registry.dart is what the tool writes for its own entries, '
      'not edited by hand', () async {
    final port = Directory.systemTemp.createTempSync('registry_test');
    addTearDown(() => port.deleteSync(recursive: true));
    Directory(p.join(port.path, 'lib')).createSync();
    final registry = {
      'agents': [
        for (final agent in registryAgents)
          {
            'id': agent.id,
            'name': agent.name,
            'website': ?agent.website,
            'repository': ?agent.repository,
            'distribution': {
              agent.runner.name: {
                'package': agent.runner == Runner.npx
                    ? '${agent.package}@${agent.version}'
                    : '${agent.package}==${agent.version}',
                'args': agent.args,
                'env': agent.env,
              },
            },
          },
      ],
    };
    expect(
      await writeRegistry(
        port: port.path,
        registry: registry,
        fetched: fetched,
        latest: _listed,
      ),
      0,
    );
    expect(
      File(p.join(port.path, 'lib/registry.dart')).readAsStringSync(),
      File('lib/registry.dart').readAsStringSync(),
    );
  });

  group('latest stable release', () {
    Frozen agent(String runner, String package, String version) => (
      id: 'x',
      name: 'X',
      runner: runner,
      package: package,
      version: version,
      args: const [],
      env: const {},
      website: null,
      repository: null,
    );

    test("npm's latest tag is pinned past a registry that lags, a scoped "
        'package asked by its whole name', () async {
      final (url, asked) = await _index({
        '/@scope/agent/latest': {'version': '2.0.0'},
      });
      final client = http.Client();
      addTearDown(client.close);
      expect(
        await latestStable(client, npm: url)(
          agent('npx', '@scope/agent', '1.2.3'),
        ),
        '2.0.0',
      );
      expect(asked, ['/@scope/agent/latest']);
    });

    test(
      "npm's latest tag is pinned under a registry ahead on a prerelease",
      () async {
        final (url, _) = await _index({
          '/agent/latest': {'version': '1.0.116'},
        });
        final client = http.Client();
        addTearDown(client.close);
        expect(
          await latestStable(client, npm: url)(
            agent('npx', 'agent', '1.0.118'),
          ),
          '1.0.116',
        );
      },
    );

    for (final body in <Object?>[
      {'version': '1.1.0-alpha.1'},
      {'version': 'latest'},
      {'name': 'agent'},
      null,
    ]) {
      test("npm's answer $body is refused, not pinned", () async {
        final (url, _) = await _index({'/agent/latest': ?body});
        final client = http.Client();
        addTearDown(client.close);
        await expectLater(
          latestStable(client, npm: url)(agent('npx', 'agent', '1.0.0')),
          throwsA(isA<FormatException>()),
        );
      });
    }

    test("PyPI's newest final release with a file not yanked is pinned, a "
        'post release after its release', () async {
      final (url, asked) = await _index({
        '/py-agent/json': {
          'info': {'version': '0.12.0'},
          'releases': {
            '0.9': _files(),
            '0.10.66': _files(),
            '0.11.2': _files(),
            '0.11.2.post1': _files(),
            '0.11.3rc1': _files(),
            '0.11.4.dev2': _files(),
            '0.12.0': _files(yanked: true),
            '0.13': <Object?>[],
          },
        },
      });
      final client = http.Client();
      addTearDown(client.close);
      expect(
        await latestStable(client, pypi: url)(
          agent('uvx', 'py-agent', '0.10.66'),
        ),
        '0.11.2.post1',
      );
      expect(asked, ['/py-agent/json']);
    });

    test('a release number orders as numbers, padded with zeros', () async {
      final (url, _) = await _index({
        '/py-agent/json': {
          'releases': {
            '0.9.10': _files(),
            '0.10': _files(),
            '0.10.0.1': _files(),
          },
        },
      });
      final client = http.Client();
      addTearDown(client.close);
      expect(
        await latestStable(client, pypi: url)(agent('uvx', 'py-agent', '0.9')),
        '0.10.0.1',
      );
    });

    test('a PyPI package with only prereleases and yanked releases is '
        'refused', () async {
      final (url, _) = await _index({
        '/py-agent/json': {
          'releases': {'1.0rc1': _files(), '0.9': _files(yanked: true)},
        },
      });
      final client = http.Client();
      addTearDown(client.close);
      await expectLater(
        latestStable(client, pypi: url)(agent('uvx', 'py-agent', '1.0rc1')),
        throwsA(isA<FormatException>()),
      );
    });

    test('the file holds each latest stable release, and an index that '
        'fails leaves it as it was', () async {
      final (npm, _) = await _index({
        '/@scope/scoped-acp/latest': {'version': '1.3.0'},
        '/both/latest': {'version': '0.1.0'},
      });
      final (pypi, _) = await _index({
        '/py-eq/json': {
          'releases': {'0.10.66': _files(), '0.11.2': _files()},
        },
        '/py-at/json': {
          'releases': {'0.1.43': _files(), '0.1.44rc1': _files()},
        },
      });
      final client = http.Client();
      addTearDown(client.close);
      final port = portWith('// before\n');
      final file = File(p.join(port, 'lib/registry.dart'));
      final failing = await writeRegistry(
        port: port,
        registry: _fixture(),
        fetched: '2026-12-22',
        latest: latestStable(client, npm: npm, pypi: npm),
      );
      expect(failing, 1);
      expect(file.readAsStringSync(), '// before\n');
      final code = await writeRegistry(
        port: port,
        registry: _fixture(),
        fetched: '2026-12-22',
        latest: latestStable(client, npm: npm, pypi: pypi),
      );
      expect(code, 0);
      final pins = [
        for (final found in RegExp(
          r"package: '([^']+)',\s*version: '([^']+)'",
        ).allMatches(file.readAsStringSync()))
          '${found[1]}@${found[2]}',
      ];
      expect(pins, [
        '@scope/scoped-acp@1.3.0',
        'both@0.1.0',
        'py-eq@0.11.2',
        'py-at@0.1.43',
      ]);
    });
  });
}
