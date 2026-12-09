import 'dart:async';
import 'dart:io';

import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/src/terminal/terminal.dart' show terminalHungUp;
import 'package:chord_tui/src/terminal/tty_modes.dart';

class _Output implements IOSink {
  _Output(this.timeout);

  final bool timeout;

  @override
  void add(List<int> data) {}

  @override
  Future<void> flush() =>
      timeout ? Completer<void>().future : Future<void>.value();

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<void> main(List<String> args) async {
  final signal = ProcessSignal.sighup.watch().listen((_) {});
  var restores = 0;
  ttyModesBinding = TtyModesBinding(
    restore: (_) {
      restores++;
      return false;
    },
  );
  final terminal = StdioTerminal(
    output: _Output(args.first == 'timeout'),
    flushDeadline: const Duration(milliseconds: 20),
    mouse: false,
  );
  terminal.enter();
  final ended = Completer<void>();
  final input = terminal.input.listen((_) {}, onDone: ended.complete);
  stdout.writeln('RESTORE_READY');
  await stdout.flush();
  await ended.future;
  Object? failure;
  try {
    await terminal.leave();
  } catch (error) {
    failure = error;
  }
  final hungUp = terminalHungUp(terminal);
  await input.cancel();
  await terminal.close();
  await signal.cancel();
  final output = File(args[1]);
  File('${output.path}.part')
    ..writeAsStringSync(
      'RESTORES=$restores\nHUNG_UP=$hungUp\n'
      'ERROR=${failure is StateError ? failure.message : failure}\n',
    )
    ..renameSync(output.path);
}
