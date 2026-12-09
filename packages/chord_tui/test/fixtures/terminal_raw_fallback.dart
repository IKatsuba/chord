import 'dart:io';

import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/src/terminal/tty_modes.dart';

/// Takes this process's tty raw with a StdioTerminal, lends it once and
/// gives it back, writing to `args[1]` the tty's `stty -g` at each step.
/// `args[0]` picks which libc steps fail: `none`, `raw` (saving works,
/// setting raw does not), `all` (nothing can be saved), `restore` (giving
/// the attributes back always fails) or `restore-once` (only the first
/// time, at the handoff) or `mixed` (the first two restores and the
/// second raw fail, so the resume falls back to `stty`; with it the
/// terminal is entered and left once more). A failed lend or leave is
/// recorded, not thrown.
/// Only `/bin/sh`
/// is used here, so a logging `sh` on PATH sees the terminal's own spawns.
Future<void> main(List<String> args) async {
  switch (args[0]) {
    case 'raw':
      ttyModesBinding = TtyModesBinding(makeRaw: (_) => false);
    case 'all':
      ttyModesBinding = TtyModesBinding(save: () => null);
    case 'restore':
      ttyModesBinding = TtyModesBinding(restore: (_) => false);
    case 'restore-once':
      var failed = false;
      const libc = TtyModesBinding();
      ttyModesBinding = TtyModesBinding(
        restore: (modes) {
          if (failed) return libc.restore(modes);
          failed = true;
          return false;
        },
      );
    case 'mixed':
      var restores = 0;
      var raws = 0;
      const libc = TtyModesBinding();
      ttyModesBinding = TtyModesBinding(
        makeRaw: (modes) => ++raws != 2 && libc.makeRaw(modes),
        restore: (modes) => ++restores > 2 && libc.restore(modes),
      );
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
  final errors = <String>[];
  String? lent;
  try {
    lent = await terminal.suspend(() async => stty('-g'));
  } on StateError catch (error) {
    errors.add('lend: ${error.message}');
  }
  final resumed = stty('-g');
  final linefeed = terminal.linefeedIsEnter;
  try {
    await terminal.leave();
  } on StateError catch (error) {
    errors.add('leave: ${error.message}');
  }
  final after = stty('-g');
  var again = after;
  if (args[0] == 'mixed') {
    terminal.enter();
    try {
      await terminal.leave();
    } on StateError catch (error) {
      errors.add('again: ${error.message}');
    }
    again = stty('-g');
  }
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
      'AGAIN=$again',
      'LINEFEED=$linefeed',
      'ERRORS=${errors.join('|')}',
      'FLAGS=$flags',
    ].join('\n'),
  );
}
