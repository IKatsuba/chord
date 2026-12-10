@Tags(['compile'])
@TestOn('posix')
library;

import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:chord/platform/launcher.dart';
import 'package:chord/version.dart';
import 'package:test/test.dart';

void main() {
  group('tester CHD-658: real compiled chord', () {
    late Directory dir;
    late String binary;
    setUpAll(() async {
      dir = Directory.systemTemp.createTempSync('chord-launcher-real-aot-');
      addTearDown(() => dir.deleteSync(recursive: true));
      binary = '${dir.path}/chord';
      final build = await Process.run('nice', [
        '-n',
        '19',
        Platform.resolvedExecutable,
        'compile',
        'exe',
        'bin/chord.dart',
        '-o',
        binary,
      ]);
      expect(build.exitCode, 0, reason: '${build.stdout}${build.stderr}');
    });

    Future<ProcessResult> run(List<String> args, String marker) async {
      final child = await Process.start(
        binary,
        args,
        workingDirectory: dir.path,
        includeParentEnvironment: false,
        environment: {
          'PATH': '/usr/bin:/bin',
          'HOME': dir.path,
          'XDG_CONFIG_HOME': '${dir.path}/config',
          'XDG_STATE_HOME': '${dir.path}/state',
          dartVmOptions: launcherVmOptions,
          launcherMarker: marker,
        },
      );
      final out = utf8.decoder.bind(child.stdout).join();
      final err = utf8.decoder.bind(child.stderr).join();
      await child.stdin.close();
      try {
        final code = await child.exitCode.timeout(const Duration(seconds: 20));
        return ProcessResult(child.pid, code, await out, await err);
      } on TimeoutException {
        child.kill(ProcessSignal.sigkill);
        await child.exitCode;
        rethrow;
      }
    }

    test('launcher flags and marker do not prevent real startup', () async {
      final result = await run(['--version'], 'set:--user=value,with=equals');
      expect(result.exitCode, 0, reason: '${result.stdout}${result.stderr}');
      expect(result.stdout, contains(version));
      expect(result.stderr, isEmpty);
    });

    for (final (marker, expected) in <(String, String?)>[
      ('set:--a=x=y,--b="two words"', '--a=x=y,--b="two words"'),
      ('set:', ''),
      ('unset', null),
      ('not-a-marker', null),
    ]) {
      test('real group exec restores $marker before exec', () async {
        final result = await run([
          '--chord-group-exec',
          'abc123',
          '/usr/bin/env',
          '--',
          'env',
        ], marker);
        expect(result.exitCode, 0, reason: '${result.stdout}${result.stderr}');
        expect(result.stderr, 'chord-exec abc123 ok\n');
        final env = {
          for (final line in const LineSplitter().convert(
            result.stdout as String,
          ))
            if (line.indexOf('=') case final at when at > 0)
              line.substring(0, at): line.substring(at + 1),
        };
        expect(env[dartVmOptions], expected);
        expect(env.containsKey(dartVmOptions), expected != null);
        expect(env, isNot(contains(launcherMarker)));
      });
    }
  });
}
