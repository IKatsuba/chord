import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:path/path.dart' as p;
import 'package:test/test.dart';

import '../../tool/registry.dart';

void main() {
  group('tester: package index failure boundaries', () {
    for (final runner in ['npx', 'uvx']) {
      for (final body in ['not JSON', '[]', '{}', '{"version":42}']) {
        test('$runner refuses a successful response with body $body', () async {
          final client = MockClient((_) async => http.Response(body, 200));
          addTearDown(client.close);
          await expectLater(
            latestStable(client)(_agent(runner)),
            throwsA(
              isA<FormatException>().having(
                (error) => error.message,
                'agent diagnostic',
                startsWith('fixture: '),
              ),
            ),
          );
        });
      }
    }

    test(
      'a later transport failure preserves the entire existing file',
      () async {
        final port = Directory.systemTemp.createTempSync('registry-tester-');
        addTearDown(() => port.deleteSync(recursive: true));
        final file = File(p.join(port.path, 'lib', 'registry.dart'))
          ..createSync(recursive: true)
          ..writeAsStringSync('// existing complete registry\n');
        final asked = <String>[];
        final client = MockClient((request) async {
          asked.add(request.url.path);
          if (asked.length == 1) {
            return http.Response(jsonEncode({'version': '2.0.0'}), 200);
          }
          throw http.ClientException('connection closed', request.url);
        });
        addTearDown(client.close);
        final result = await writeRegistry(
          port: port.path,
          registry: {
            'agents': [
              for (final name in ['first', 'second'])
                {
                  'id': name,
                  'name': name,
                  'distribution': {
                    'npx': {'package': '$name@1.0.0'},
                  },
                },
            ],
          },
          fetched: '2026-12-22',
          latest: latestStable(client),
        );
        expect(result, 1);
        expect(asked, ['/first/latest', '/second/latest']);
        expect(file.readAsStringSync(), '// existing complete registry\n');
      },
    );
  });
}

Frozen _agent(String runner) => (
  id: 'fixture',
  name: 'Fixture',
  runner: runner,
  package: 'fixture',
  version: '1.0.0',
  args: const [],
  env: const {},
  website: null,
  repository: null,
);
