import 'dart:io';

import 'package:chord_tui/src/terminal/tty_modes_ffi.dart';

/// Writes to `args[1]` what the termios binding did to this process's
/// controlling terminal, beside what `stty raw -echo` does to it; with
/// `args[0]` `none`, only whether attributes could be read at all.
void main(List<String> args) {
  final out = File(args[1]);
  if (args[0] == 'none') {
    out.writeAsStringSync('SAVED=${saveTtyModes() != null}\n');
    return;
  }
  String stty(String operands) {
    final result = Process.runSync('sh', ['-c', 'stty $operands < /dev/tty']);
    if (result.exitCode != 0) throw StateError('stty $operands failed');
    return (result.stdout as String).trim();
  }

  if (args[0] == 'pending') stty('pendin');
  final before = stty('-g');
  final saved = saveTtyModes()!;
  final made = makeTtyRaw(saved);
  final ours = stty('-g');
  final ourFlags = stty('-a');
  final restored = restoreTtyModes(saved);
  final after = stty('-g');
  stty('raw -echo');
  final theirs = stty('-g');
  stty(before);
  out.writeAsStringSync(
    [
      'MADE=$made',
      'RESTORED=$restored',
      'BEFORE=$before',
      'AFTER=$after',
      'OURS=$ours',
      'THEIRS=$theirs',
      'FLAGS=${ourFlags.replaceAll('\n', ' ')}',
    ].join('\n'),
  );
}
