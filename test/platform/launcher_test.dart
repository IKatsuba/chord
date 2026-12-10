import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:chord/platform/launcher.dart';
import 'package:path/path.dart' as p;
import 'package:test/test.dart';

import '../fixtures/fake.dart';

void main() {
  group('the launcher marker', () {
    Map<String, String?>? restore(Map<String, String> env) =>
        launcherRestore((name) => env[name]);

    test('is ignored when no launcher started chord', () {
      expect(restore({dartVmOptions: '--mine'}), isNull);
    });

    test("gives back the user's value, unset, empty or with spaces", () {
      for (final (marker, value) in [
        (markerUnset, null),
        (markerSet, ''),
        (
          '$markerSet--old_gen_heap_size=512 --x="a b"',
          '--old_gen_heap_size=512 --x="a b"',
        ),
        ('${markerSet}set:twice', 'set:twice'),
        // A marker of no known form leaves children without chord's flags.
        ('garbled', null),
      ]) {
        expect(
          restore({launcherMarker: marker, dartVmOptions: launcherVmOptions}),
          {dartVmOptions: value, launcherMarker: null},
          reason: marker,
        );
      }
    });
  });

  group('a child of a launched chord', () {
    late Directory dir;
    late List<String> chord;

    // The runner gives setUpAll its fixed 12-minute limit; the snapshot is
    // built there, out of each case's budget.
    setUpAll(() => chord = fixtureCommand('bin/chord.dart'));
    setUp(() => dir = Directory.systemTemp.createTempSync('chord-launcher-'));
    tearDown(() => dir.deleteSync(recursive: true));

    /// The environment of an agent chord starts, with chord started in
    /// [env] as a launcher leaves it.
    Future<Map<String, String>> childSees(Map<String, String> env) async {
      final seen = p.join(dir.path, 'seen');
      final agent = File(p.join(dir.path, 'agent'))
        ..writeAsStringSync('#!/bin/sh\nenv > "$seen"\n');
      Process.runSync('chmod', ['755', agent.path]);
      final process = await Process.start(
        chord.first,
        [
          ...chord.skip(1),
          'probe',
          '--agent-command',
          agent.path,
          '--no-mcp-servers',
          '-p',
          'hi',
        ],
        workingDirectory: dir.path,
        includeParentEnvironment: false,
        environment: {
          'PATH': '/usr/bin:/bin',
          'HOME': dir.path,
          'XDG_STATE_HOME': p.join(dir.path, 'state'),
          'XDG_CONFIG_HOME': p.join(dir.path, 'config'),
          ...env,
        },
      );
      unawaited(process.stdin.close());
      unawaited(process.stdout.drain<void>());
      unawaited(process.stderr.drain<void>());
      try {
        await process.exitCode.timeout(const Duration(seconds: 20));
      } on TimeoutException {
        process.kill(ProcessSignal.sigkill);
        await process.exitCode;
        rethrow;
      }
      final lines = const LineSplitter().convert(File(seen).readAsStringSync());
      return {
        for (final line in lines)
          if (line.indexOf('=') case final at when at > 0)
            line.substring(0, at): line.substring(at + 1),
      };
    }

    test('sees no DART_VM_OPTIONS when the user had none', () async {
      final seen = await childSees({
        dartVmOptions: launcherVmOptions,
        launcherMarker: markerUnset,
      });
      expect(seen, isNot(contains(dartVmOptions)));
      expect(seen, isNot(contains(launcherMarker)));
      expect(seen['HOME'], dir.path);
    }, timeout: const Timeout(Duration(seconds: 40)));

    test("sees the user's own DART_VM_OPTIONS, not chord's flags", () async {
      const mine = '--old_gen_heap_size=2048 --verbose_gc';
      final seen = await childSees({
        dartVmOptions: launcherVmOptions,
        launcherMarker: '$markerSet$mine',
      });
      expect(seen[dartVmOptions], mine);
      expect(seen, isNot(contains(launcherMarker)));
    }, timeout: const Timeout(Duration(seconds: 40)));

    test(
      'run without a launcher, passes DART_VM_OPTIONS on as it was',
      () async {
        final seen = await childSees({dartVmOptions: '--verbose_gc'});
        expect(seen[dartVmOptions], '--verbose_gc');
      },
      timeout: const Timeout(Duration(seconds: 40)),
    );
  });
}
