import 'dart:io';

import 'package:test/test.dart';

import 'fixtures/expect_driver.dart';

Future<List<String>> _run(
  String mode,
  int columns,
  int rows, {
  bool shFails = false,
}) async {
  final dir = await Directory.systemTemp.createTemp('terminal-raw-tester-');
  addTearDown(() => dir.delete(recursive: true));
  final output = '${dir.path}/seen';
  final bin = Directory('${dir.path}/bin')..createSync();
  final sh = File('${bin.path}/sh')
    ..writeAsStringSync(
      '#!/bin/sh\n${shFails ? 'exit 1' : 'exec /bin/sh "\$@"'}\n',
    );
  expect(Process.runSync('chmod', ['+x', sh.path]).exitCode, 0);
  final drive = switch (mode) {
    'lifetime' => '',
    'keys' => 'expect KEY_READY\nsend -- "\\003\\023\\021\\r"',
    'crash' => 'expect KEY_READY\nsend -- "x"',
    'editor' =>
      'expect KEY_READY\nsend -- "e"\nexpect EDITOR_RETURNED\nsend -- "\\r"',
    _ => 'expect KEY_READY\nexec kill -$mode [exp_pid]',
  };
  final result = await runExpect([
    '-c',
    '''
set timeout 30
spawn -noecho env {PATH=${bin.path}:${Platform.environment['PATH']}} ${Platform.resolvedExecutable} run test/fixtures/terminal_raw_tester.dart $mode $output
stty rows $rows columns $columns < \$spawn_out(slave,name)
$drive
expect eof
catch wait result
puts "CHILD_STATUS=\$result"
exit 0
''',
  ]);
  expect(result.exitCode, 0, reason: '${result.stdout}${result.stderr}');
  if (['HUP', 'INT', 'TERM'].contains(mode)) {
    expect('${result.stdout}', contains('SIG$mode'));
  }
  expect(
    File(output).existsSync(),
    isTrue,
    reason: '${result.stdout}${result.stderr}',
  );
  return File(output).readAsLinesSync();
}

void main() {
  final hasPty =
      (Platform.isMacOS || Platform.isLinux) &&
      Process.runSync('sh', ['-c', 'command -v expect']).exitCode == 0 &&
      Process.runSync('expect', [
            '-c',
            'spawn -noecho sh -c exit; expect eof; wait',
          ]).exitCode ==
          0;
  final skip = hasPty ? false : 'A usable POSIX pty and expect are required';
  group('tester: raw terminal restoration and fallback lifetime', () {
    for (final (columns, rows) in [(120, 40), (80, 24)]) {
      for (final mode in ['keys', 'crash', 'editor', 'HUP', 'INT', 'TERM']) {
        test('$mode restores seeded termios at ${columns}x$rows', () async {
          final seen = await _run(mode, columns, rows);
          expect(seen, contains('EXACT=true'));
          if (mode == 'keys') {
            expect(seen, [
              'KEY=ctrl+c',
              'KEY=ctrl+s',
              'KEY=ctrl+q',
              'EXACT=true',
            ]);
          } else if (mode == 'editor') {
            expect(seen, ['LENT=true', 'EXACT=true']);
          }
        });
      }
    }
    for (final shFails in [false, true]) {
      test(
        'two failed handoffs preserve first snapshot, sh fails: $shFails',
        () async {
          final seen = await _run('lifetime', 80, 24, shFails: shFails);
          expect(seen, [
            'SAVES=1',
            'SAME=true',
            'RESTORES=3',
            'ACTIONS=0',
            'ERRORS=2',
            'EXACT=true',
          ]);
        },
      );
    }
  }, skip: skip);
}
