import 'dart:async';
import 'dart:io';

import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/src/terminal/tty_modes.dart';

String _stty(String operands) {
  final result = Process.runSync('/bin/sh', [
    '-c',
    'stty $operands < /dev/tty',
  ]);
  if (result.exitCode != 0) throw StateError('stty $operands failed');
  return '${result.stdout}'.trim();
}

Future<void> main(List<String> args) async {
  _stty('sane -ixon ixoff intr ^A erase ^H');
  final before = _stty('-g');
  final seen = <String>[];
  final terminal = StdioTerminal(mouse: false);
  if (args.first == 'lifetime') {
    const libc = TtyModesBinding();
    final snapshots = <TtyModes>[];
    var saves = 0;
    var raws = 0;
    var restores = 0;
    var actions = 0;
    var errors = 0;
    ttyModesBinding = TtyModesBinding(
      save: () {
        saves++;
        return libc.save();
      },
      makeRaw: (modes) {
        snapshots.add(modes);
        return ++raws != 2 && libc.makeRaw(modes);
      },
      restore: (modes) {
        snapshots.add(modes);
        return ++restores > 2 && libc.restore(modes);
      },
    );
    terminal.enter();
    for (var i = 0; i < 2; i++) {
      try {
        await terminal.suspend(() async => actions++);
      } on StateError catch (error) {
        if (error.message != 'The terminal attributes could not be restored.') {
          rethrow;
        }
        errors++;
      }
    }
    await terminal.leave();
    seen.addAll([
      'SAVES=$saves',
      'SAME=${snapshots.every((s) => identical(s, snapshots.first))}',
      'RESTORES=$restores',
      'ACTIONS=$actions',
      'ERRORS=$errors',
      'EXACT=${_stty('-g') == before}',
    ]);
    await terminal.close();
  } else {
    await runApp(
      Builder(
        builder: (context) => Actions(
          bindings: [
            for (final key in ['ctrl+c', 'ctrl+s', 'ctrl+q'])
              Binding(key, 'Record $key', () => seen.add('KEY=$key')),
            Binding('enter', 'Finish', () => exitApp(context)),
            Binding('x', 'Fail', () => throw StateError('tester crash')),
            Binding('e', 'Fail editor handoff', () {
              unawaited(() async {
                try {
                  await terminal.suspend<void>(() async {
                    seen.add('LENT=${_stty('-g') == before}');
                    throw StateError('tester editor failure');
                  });
                } on StateError {
                  stdout.write('EDITOR_RETURNED');
                }
              }());
            }),
          ],
          child: Focus(autofocus: true, child: Text('KEY_READY')),
        ),
      ),
      terminal: terminal,
      exitProcess: false,
      beforeExit: () async {
        seen.add('EXACT=${_stty('-g') == before}');
        File(args[1]).writeAsStringSync(seen.join('\n'));
      },
    );
    await terminal.close();
    return;
  }
  File(args[1]).writeAsStringSync(seen.join('\n'));
}
