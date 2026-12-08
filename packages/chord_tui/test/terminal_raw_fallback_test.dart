import 'dart:io';

import 'package:test/test.dart';
import 'fixtures/expect_driver.dart';

/// What the fixture saw and every `sh` it spawned, with libc's steps
/// failing as [failing] says and `sh` itself failing when [shFails]. It runs
/// in a pty `expect` owns, never on the tests' own terminal.
Future<(Map<String, String>, List<String>)> _run(
  String failing, {
  bool shFails = false,
}) async {
  final dir = await Directory.systemTemp.createTemp('terminal-raw-');
  addTearDown(() => dir.delete(recursive: true));
  final out = '${dir.path}/seen';
  final log = File('${dir.path}/spawned')..writeAsStringSync('');
  final bin = Directory('${dir.path}/bin')..createSync();
  final sh = File('${bin.path}/sh')
    ..writeAsStringSync('''#!/bin/sh
printf '%s\\n' "\$2" >> ${log.path}
${shFails ? 'exit 1' : 'exec /bin/sh "\$@"'}
''');
  Process.runSync('chmod', ['+x', sh.path]);
  final result = await runExpect([
    '-c',
    '''
set timeout 30
spawn -noecho env {PATH=${bin.path}:${Platform.environment['PATH']}} ${Platform.resolvedExecutable} run test/fixtures/terminal_raw_fallback.dart $failing $out
expect eof
catch wait result
exit [lindex \$result 3]
''',
  ]);
  expect(result.exitCode, 0, reason: '${result.stdout}${result.stderr}');
  final seen = {
    for (final line in File(out).readAsLinesSync())
      line.substring(0, line.indexOf('=')): line.substring(
        line.indexOf('=') + 1,
      ),
  };
  return (seen, log.readAsLinesSync());
}

void main() {
  final hasPty =
      !Platform.isWindows &&
      Process.runSync('sh', ['-c', 'command -v expect']).exitCode == 0 &&
      Process.runSync('expect', [
            '-c',
            'spawn -noecho sh -c exit; expect eof; wait',
          ]).exitCode ==
          0;
  final skip = hasPty ? false : 'A usable POSIX pty and expect are required';

  test(
    'libc takes the tty raw, lends and restores it, with no spawn',
    () async {
      final (seen, spawned) = await _run('none');
      expect(spawned, isEmpty);
      expect(seen['ENTERED'], seen['RAW']);
      expect(seen['LENT'], seen['BEFORE']);
      expect(seen['RESUMED'], seen['RAW']);
      expect(seen['AFTER'], seen['BEFORE']);
      expect(seen['LINEFEED'], 'false');
    },
    skip: skip,
  );

  for (final failing in ['raw', 'all']) {
    test('libc failing ($failing) falls back to stty', () async {
      final (seen, spawned) = await _run(failing);
      final before = seen['BEFORE']!;
      expect(spawned, [
        for (var i = 0; i < 2; i++) ...[
          'stty -g < /dev/tty',
          'stty raw -echo < /dev/tty',
          'stty $before < /dev/tty',
        ],
      ]);
      expect(seen['ENTERED'], seen['RAW']);
      expect(seen['LENT'], before);
      expect(seen['RESUMED'], seen['RAW']);
      expect(seen['AFTER'], before);
      expect(seen['LINEFEED'], 'false');
    }, skip: skip);
  }

  test('a failed libc restore at the handoff is reported, and the final '
      'leave gives back the attributes from before the start', () async {
    final (seen, spawned) = await _run('restore-once');
    expect(spawned, isEmpty);
    const failed = 'The terminal attributes could not be restored.';
    expect(seen['ERRORS'], 'lend: $failed');
    // The resume made raw from the first enter's attributes, not from what
    // the failed restore left.
    expect(seen['RESUMED'], seen['RAW']);
    expect(seen['AFTER'], seen['BEFORE']);
  }, skip: skip);

  test('an owed restore that fails after a stty resume is reported, and a '
      'later one gives back the attributes from before the start', () async {
    final (seen, spawned) = await _run('mixed');
    const failed = 'The terminal attributes could not be restored.';
    // Only the resume, whose libc raw failed, went through stty.
    expect(spawned, [
      'stty -g < /dev/tty',
      'stty raw -echo < /dev/tty',
      startsWith('stty '),
    ]);
    expect(seen['RESUMED'], seen['RAW']);
    expect(seen['ERRORS'], 'lend: $failed|leave: $failed');
    expect(seen['AFTER'], isNot(seen['BEFORE']));
    expect(seen['AGAIN'], seen['BEFORE']);
  }, skip: skip);

  test('a libc restore that keeps failing is reported each time and falls '
      'back to Dart\'s own modes', () async {
    final (seen, spawned) = await _run('restore');
    expect(spawned, isEmpty);
    const failed = 'The terminal attributes could not be restored.';
    expect(seen['ERRORS'], 'lend: $failed|leave: $failed');
    expect(seen['ENTERED'], seen['RAW']);
    expect(seen['LINEFEED'], 'false');
    final flags = seen['FLAGS']!.split(RegExp(r'[\s;]+'));
    expect(flags, containsAll(['icanon', 'echo']));
  }, skip: skip);

  test('libc and stty failing fall back to Dart\'s own modes', () async {
    final (seen, spawned) = await _run('all', shFails: true);
    expect(spawned, ['stty -g < /dev/tty', 'stty -g < /dev/tty']);
    expect(seen['ENTERED'], isNot(seen['BEFORE']));
    expect(seen['LINEFEED'], 'true');
    final flags = seen['FLAGS']!.split(RegExp(r'[\s;]+'));
    expect(flags, containsAll(['icanon', 'echo']));
  }, skip: skip);
}
