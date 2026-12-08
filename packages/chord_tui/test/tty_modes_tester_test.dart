import 'dart:io';

import 'package:test/test.dart';

import 'fixtures/expect_driver.dart';

Future<Map<String, String>> _inPty(String mode) async {
  final dir = await Directory.systemTemp.createTemp('tty-modes-tester-');
  addTearDown(() => dir.delete(recursive: true));
  final output = '${dir.path}/seen';
  final result = await runExpect([
    '-c',
    '''
set timeout 30
spawn -noecho ${Platform.resolvedExecutable} run test/fixtures/tty_modes_tester.dart $mode $output
${mode == 'keys' ? 'expect RAW_READY\nsend -- "\\003\\023\\021\\r"' : ''}
expect eof
catch wait result
exit [lindex \$result 3]
''',
  ]);
  expect(result.exitCode, 0, reason: '${result.stdout}${result.stderr}');
  return {
    for (final line in File(output).readAsLinesSync())
      line.split('=').first: line.split('=').last,
  };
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
  group('tester: termios snapshots and byte delivery', () {
    test(
      'nondefault snapshots match stty, survive reuse and failed calls',
      () async {
        final seen = await _inPty('snapshots');
        for (var index = 0; index < 5; index++) {
          for (final check in [
            'PARITY',
            'RESTORED',
            'EXACT',
            'REUSED',
            'FAILED',
            'UNCHANGED',
            'RETRY',
          ]) {
            expect(seen['$check$index'], 'true', reason: '$check seed $index');
          }
        }
        expect(seen['DESCRIPTORS'], '0');
      },
    );

    test('raw delivers Ctrl+C, Ctrl+S, Ctrl+Q and CR unchanged', () async {
      final seen = await _inPty('keys');
      expect(seen['BYTES'], '3,19,17,13');
      expect(seen['RESTORED'], 'true');
      expect(seen['EXACT'], 'true');
    });
  }, skip: skip);
}
