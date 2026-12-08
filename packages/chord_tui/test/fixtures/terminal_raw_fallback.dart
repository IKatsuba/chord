import 'dart:io';

import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/src/terminal/tty_modes.dart';

/// Takes this process's tty raw with a StdioTerminal, lends it once and
/// gives it back, writing to `args[1]` the tty's `stty -g` at each step.
/// `args[0]` picks which libc steps fail: `none`, `raw` (saving works,
/// setting raw does not), `all` (nothing can be saved) or `restore`
/// (only giving the attributes back fails). Only `/bin/sh`
/// is used here, so a logging `sh` on PATH sees the terminal's own spawns.
Future<void> main(List<String> args) async {
  switch (args[0]) {
    case 'raw':
      ttyModesBinding = TtyModesBinding(makeRaw: (_) => false);
    case 'all':
      ttyModesBinding = TtyModesBinding(save: () => null);
    case 'restore':
      ttyModesBinding = TtyModesBinding(restore: (_) => false);
  }
  String stty(String operands) {
    final result = Process.runSync('/bin/sh', [
      '-c',
      'stty $operands < /dev/tty',
    ]);
    if (result.exitCode != 0) throw StateError('stty $operands failed');
    return (result.stdout as String).trim();
  }

  final before = stty('-g');

  final terminal = StdioTerminal(mouse: false);
  terminal.enter();
  final entered = stty('-g');
  final lent = await terminal.suspend(() async => stty('-g'));
  final resumed = stty('-g');
  final linefeed = terminal.linefeedIsEnter;
  await terminal.leave();
  final after = stty('-g');
  final flags = stty('-a').replaceAll('\n', ' ');
  // Last: `stty` back to ICANON leaves macOS's PENDIN set (CTUI-40).
  stty('raw -echo');
  final raw = stty('-g');
  stty(before);
  await terminal.close();
  File(args[1]).writeAsStringSync(
    [
      'BEFORE=$before',
      'RAW=$raw',
      'ENTERED=$entered',
      'LENT=$lent',
      'RESUMED=$resumed',
      'AFTER=$after',
      'LINEFEED=$linefeed',
      'FLAGS=$flags',
    ].join('\n'),
  );
}
