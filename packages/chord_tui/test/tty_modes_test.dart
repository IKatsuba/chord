import 'dart:io';

import 'package:test/test.dart';
import 'fixtures/expect_driver.dart';

/// What the fixture saw, run in a pty `expect` owns so the terminal it sets
/// raw and restores is that pty, never the one the tests run from.
Future<Map<String, String>> _inPty(String mode) async {
  final dir = await Directory.systemTemp.createTemp('tty-modes-');
  addTearDown(() => dir.delete(recursive: true));
  final out = '${dir.path}/seen';
  final result = await runExpect([
    '-c',
    '''
set timeout 30
spawn -noecho ${Platform.resolvedExecutable} run test/fixtures/tty_modes.dart $mode $out
expect eof
catch wait result
exit [lindex \$result 3]
''',
  ]);
  expect(result.exitCode, 0, reason: '${result.stdout}${result.stderr}');
  return {
    for (final line in File(out).readAsLinesSync())
      line.substring(0, line.indexOf('=')): line.substring(
        line.indexOf('=') + 1,
      ),
  };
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

  for (final mode in ['clear', if (Platform.isMacOS) 'pending']) {
    test('raw is what stty raw -echo makes, and restore is exact '
        '(PENDIN ${mode == 'pending'})', () async {
      final seen = await _inPty(mode);
      expect(seen['MADE'], 'true');
      expect(seen['RESTORED'], 'true');
      expect(seen['OURS'], seen['THEIRS'], reason: 'stty -g after raw');
      expect(seen['OURS'], isNot(seen['BEFORE']));
      expect(seen['AFTER'], seen['BEFORE'], reason: 'stty -g round trip');
    }, skip: skip);
  }

  test(
    'raw turns off signals, flow control, CR translation and echo',
    () async {
      final flags = (await _inPty('clear'))['FLAGS']!.split(RegExp(r'[\s;]+'));
      for (final off in ['-isig', '-ixon', '-ixoff', '-icrnl', '-inlcr']) {
        expect(flags, contains(off));
      }
      for (final off in ['-icanon', '-echo', '-opost']) {
        expect(flags, contains(off));
      }
    },
    skip: skip,
  );

  test('a failed libc lookup fails every step and leaves no descriptor '
      'open', () async {
    final seen = await _inPty('lookup');
    expect(seen['SUCCEEDED'], isEmpty);
    expect(seen['LEAKED'], '0');
    // The tty itself was there to open all along.
    expect(seen['SAVED'], 'true');
  }, skip: skip);

  test(
    'a refused PENDIN settle fails the restore; a retry restores exactly',
    () async {
      final seen = await _inPty('settle');
      expect(seen['REFUSED'], 'false');
      expect(seen['RETRIED'], 'true');
      expect(seen['EXACT'], 'true');
    },
    skip: Platform.isMacOS ? skip : 'The PENDIN settle is macOS-only',
  );

  test('without a controlling terminal nothing is saved', () async {
    final dir = await Directory.systemTemp.createTemp('tty-modes-');
    addTearDown(() => dir.delete(recursive: true));
    final out = '${dir.path}/seen';
    // A new session has no controlling terminal, so /dev/tty cannot open.
    final result = await Process.run('perl', [
      '-MPOSIX',
      '-e',
      'POSIX::setsid(); exec @ARGV or die',
      Platform.resolvedExecutable,
      'run',
      'test/fixtures/tty_modes.dart',
      'none',
      out,
    ]);
    expect(result.exitCode, 0, reason: '${result.stdout}${result.stderr}');
    expect(File(out).readAsStringSync().trim(), 'SAVED=false');
  }, skip: Platform.isWindows ? 'No POSIX sessions' : false);
}
