// Runs each real spawn API after the same first-statement restoration as main.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:chord/platform/launcher.dart';
import 'package:chord/platform/process.dart';
import 'package:chord/session/monitors.dart';
import 'package:chord/shell.dart';
import 'package:chord_tui/chord_tui.dart';

// Only terminal ownership is substituted: the production runEditor and its
// default process launcher run unchanged, with inherited pipes and no real tty.
class _PipeTerminal extends StdioTerminal {
  _PipeTerminal() : super(input: const Stream.empty());

  @override
  Future<T> suspend<T>(Future<T> Function() action) => action();
}

String _quote(String text) => "'${text.replaceAll("'", "'\\''")}'";

Future<void> main(List<String> args) async {
  restoreLauncherEnvironment();
  final mode = args[0], script = args[1];
  switch (mode) {
    case 'shell':
      final run = runShell(
        _quote(script),
        ShellOptions(cwd: Directory.current.path),
      );
      try {
        final end = await run.ended;
        if (end.code != 0 || end.error != null) {
          throw StateError('shell: ${end.code} ${end.error}');
        }
      } finally {
        run.stop();
      }
    case 'monitor':
      final run = runMonitorCommand(
        _quote(script),
        Directory.current.path,
        (_) {},
      );
      try {
        final end = await run.ended;
        if (end.code != 0 || end.error != null) {
          throw StateError('monitor: ${end.code} ${end.error}');
        }
      } finally {
        run.stop();
      }
    case 'group':
      final run = await spawnGroup(script, [], cwd: Directory.current.path);
      final drained = Future.wait([
        run.stdout.drain<void>(),
        run.stderr.drain<void>(),
      ]);
      final end = await run.exit;
      await drained;
      if (end.code != 0) throw StateError('group: $end');
    case 'editor':
      final terminal = _PipeTerminal();
      try {
        final code = await terminal.runEditor(
          'unused-draft',
          command: _quote(script),
        );
        if (code != 0) throw StateError('editor: $code');
      } finally {
        await terminal.leave();
      }
    default:
      throw ArgumentError.value(mode);
  }
  final text = File(Platform.environment['CHORD_TEST_SEEN']!).readAsLinesSync();
  stdout.writeln(
    jsonEncode({
      for (final line in text)
        if (line.indexOf('=') case final at when at > 0)
          line.substring(0, at): line.substring(at + 1),
    }),
  );
}
