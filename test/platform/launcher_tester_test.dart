@TestOn('posix')
library;

import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:chord/platform/launcher.dart';
import 'package:test/test.dart';

import '../fixtures/fake.dart';

void main() {
  group('tester CHD-658: restored process environment', () {
    late List<String> fixture;
    late Directory dir;
    late File script;
    setUpAll(() {
      fixture = fixtureCommand(
        'test/fixtures/launcher_environment_tester.dart',
      );
    });
    setUp(() {
      dir = Directory.systemTemp.createTempSync('chord-launcher-boundary-');
      script = File('${dir.path}/record env')
        ..writeAsStringSync(
          '#!/bin/sh\n'
          r'/usr/bin/env > "$CHORD_TEST_SEEN"'
          '\n',
        );
      expect(Process.runSync('chmod', ['755', script.path]).exitCode, 0);
    });
    tearDown(() => dir.deleteSync(recursive: true));

    for (final mode in ['shell', 'monitor', 'editor', 'group']) {
      for (final (label, marker, flags, expected)
          in <(String, String, String?, String?)>[
            (
              'user commas and equals',
              'set:--a=x=y,--b="two words"',
              launcherVmOptions,
              '--a=x=y,--b="two words"',
            ),
            ('empty user value', 'set:', launcherVmOptions, ''),
            ('unset user value', 'unset', launcherVmOptions, null),
            (
              'malformed marker',
              'set=not-a-valid-marker',
              launcherVmOptions,
              null,
            ),
            (
              'saved value without launch flags',
              'set:--a=x=y,--b=2',
              null,
              '--a=x=y,--b=2',
            ),
          ]) {
        test('$mode: $label', () async {
          final seenPath = '${dir.path}/seen';
          final child = await Process.start(
            fixture.first,
            [...fixture.skip(1), mode, script.path],
            workingDirectory: dir.path,
            includeParentEnvironment: false,
            environment: {
              'PATH': '/usr/bin:/bin',
              'HOME': dir.path,
              'SHELL': '/bin/sh',
              'CHORD_TEST_SEEN': seenPath,
              launcherMarker: marker,
              dartVmOptions: ?flags,
            },
          );
          final out = utf8.decoder.bind(child.stdout).join();
          final err = utf8.decoder.bind(child.stderr).join();
          await child.stdin.close();
          try {
            final code = await child.exitCode.timeout(
              const Duration(seconds: 30),
            );
            expect(code, 0, reason: await err);
            final seen = jsonDecode(await out) as Map;
            expect(seen[dartVmOptions], expected);
            expect(seen.containsKey(dartVmOptions), expected != null);
            expect(seen, isNot(contains(launcherMarker)));
            expect(seen['HOME'], dir.path);
            expect(seen['CHORD_TEST_SEEN'], seenPath);
          } on TimeoutException {
            child.kill(ProcessSignal.sigkill);
            await child.exitCode;
            rethrow;
          }
        }, timeout: const Timeout(Duration(seconds: 40)));
      }
    }
  });
}
