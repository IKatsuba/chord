// CHD-658: the launchers' DART_VM_OPTIONS must take effect in a compiled
// binary. The VM ignores a value it cannot parse with only a warning, and
// the JIT `dart` command does not read the variable at all, so only a
// native build shows it.
@Tags(['compile'])
library;

import 'dart:io';

import 'package:chord/platform/launcher.dart';
import 'package:test/test.dart';

void main() {
  late Directory directory;
  late String binary;

  setUpAll(() async {
    directory = Directory.systemTemp.createTempSync('chord-vm-flags-');
    binary = '${directory.path}/vm_flags';
    final build = await Process.run('nice', [
      '-n',
      '19',
      Platform.resolvedExecutable,
      'compile',
      'exe',
      'test/fixtures/vm_flags.dart',
      '-o',
      binary,
    ]);
    expect(build.exitCode, 0, reason: '${build.stdout}${build.stderr}');
  });
  tearDownAll(() => directory.deleteSync(recursive: true));

  test("a binary started with the launchers' options has their flags", () {
    final ran = Process.runSync(
      binary,
      [],
      environment: {dartVmOptions: '$launcherVmOptions,--print_flags'},
    );
    final printed = '${ran.stdout}${ran.stderr}';
    expect(printed, isNot(contains('Ignoring flag')));
    for (final flag in launcherVmFlags) {
      final [name, value] = flag.substring(2).split('=');
      expect(
        printed,
        matches(RegExp('^$name: $value ', multiLine: true)),
        reason: flag,
      );
    }
  }, timeout: const Timeout(Duration(seconds: 30)));
}
