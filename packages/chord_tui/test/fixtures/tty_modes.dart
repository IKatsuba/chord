import 'dart:ffi';
import 'dart:io';

import 'package:chord_tui/src/terminal/tty_modes_ffi.dart';

/// Writes to `args[1]` what the termios binding did to this process's
/// controlling terminal, beside what `stty raw -echo` does to it. With
/// `args[0]` `none`, only whether attributes could be read at all; with
/// `lookup`, the descriptors left open by calls whose libc lookup fails;
/// with `settle`, a restore whose PENDIN settle the tty refuses.
void main(List<String> args) {
  final out = File(args[1]);
  if (args[0] == 'none') {
    out.writeAsStringSync('SAVED=${saveTtyModes() != null}\n');
    return;
  }
  final fcntl = DynamicLibrary.process()
      .lookupFunction<
        Int32 Function(Int32, Int32, VarArgs<(Int32,)>),
        int Function(int, int, int)
      >('fcntl');
  // The descriptors open now: each one F_GETFD accepts.
  int open() => [
    for (var fd = 0; fd < 1024; fd++)
      if (fcntl(fd, 1, 0) != -1) fd,
  ].length;
  if (args[0] == 'lookup') {
    final saved = saveTtyModes()!;
    final before = open();
    final failed = <String>[];
    for (final name in ['open', 'close', 'tcgetattr', 'tcsetattr', 'ioctl']) {
      TtyModesFaults.missing = {name};
      for (var i = 0; i < 20; i++) {
        if (saveTtyModes() != null) failed.add('save $name');
        if (makeTtyRaw(saved)) failed.add('raw $name');
        if (restoreTtyModes(saved)) failed.add('restore $name');
      }
    }
    TtyModesFaults.missing = {};
    out.writeAsStringSync(
      'LEAKED=${open() - before}\nSUCCEEDED=${failed.join(',')}\n'
      'SAVED=${saveTtyModes() != null}\n',
    );
    return;
  }
  String stty(String operands) {
    final result = Process.runSync('sh', ['-c', 'stty $operands < /dev/tty']);
    if (result.exitCode != 0) throw StateError('stty $operands failed');
    return (result.stdout as String).trim();
  }

  if (args[0] == 'pending') stty('pendin');
  if (args[0] == 'settle') {
    final before = stty('-g');
    final saved = saveTtyModes()!;
    makeTtyRaw(saved);
    // An ioctl no tty knows: the settle fails after tcsetattr succeeded.
    TtyModesFaults.settleRequest = 0x400478ff;
    final refused = restoreTtyModes(saved);
    TtyModesFaults.settleRequest = 0x4004667f;
    final retried = restoreTtyModes(saved);
    out.writeAsStringSync(
      'REFUSED=$refused\nRETRIED=$retried\n'
      'EXACT=${stty('-g') == before}\n',
    );
    return;
  }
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
