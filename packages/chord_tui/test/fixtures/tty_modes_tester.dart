import 'dart:ffi';
import 'dart:io';

import 'package:chord_tui/src/terminal/tty_modes_ffi.dart';

String _stty(String operands) {
  final result = Process.runSync('sh', ['-c', 'stty $operands < /dev/tty']);
  if (result.exitCode != 0) throw StateError('stty $operands failed');
  return '${result.stdout}'.trim();
}

void main(List<String> args) {
  final original = saveTtyModes()!;
  final result = <String>[];
  try {
    if (args.first == 'keys') {
      final before = _stty('-g');
      if (!makeTtyRaw(original)) throw StateError('raw failed');
      stdout.write('RAW_READY');
      final bytes = [for (var i = 0; i < 4; i++) stdin.readByteSync()];
      result.add('BYTES=${bytes.join(',')}');
      result.add('RESTORED=${restoreTtyModes(original)}');
      result.add('EXACT=${_stty('-g') == before}');
    } else {
      final fcntl = DynamicLibrary.process()
          .lookupFunction<
            Int32 Function(Int32, Int32, VarArgs<(Int32,)>),
            int Function(int, int, int)
          >('fcntl');
      int descriptors() => [
        for (var fd = 0; fd < 1024; fd++)
          if (fcntl(fd, 1, 0) != -1) fd,
      ].length;
      final beforeDescriptors = descriptors();
      for (final (index, seed) in [
        'sane',
        'raw -echo',
        'sane -icanon min 7 time 2 -echo',
        'sane -ixon ixoff inlcr igncr -icrnl',
        'sane intr ^A quit ^B erase ^H kill ^X eof ^E',
      ].indexed) {
        _stty(seed);
        final before = _stty('-g');
        final saved = saveTtyModes()!;
        if (!makeTtyRaw(saved)) throw StateError('raw $index failed');
        final ours = _stty('-g');
        _stty(before);
        _stty('raw -echo');
        result.add('PARITY$index=${_stty('-g') == ours}');
        result.add('RESTORED$index=${restoreTtyModes(saved)}');
        result.add('EXACT$index=${_stty('-g') == before}');
        for (var repeat = 0; repeat < 20; repeat++) {
          if (!makeTtyRaw(saved) || !restoreTtyModes(saved)) {
            throw StateError('repeat $repeat failed');
          }
        }
        result.add('REUSED$index=${_stty('-g') == before}');
        TtyModesFaults.missing = {'tcsetattr'};
        result.add(
          'FAILED$index=${!makeTtyRaw(saved) && !restoreTtyModes(saved)}',
        );
        TtyModesFaults.missing = {};
        result.add('UNCHANGED$index=${_stty('-g') == before}');
        result.add(
          'RETRY$index=${makeTtyRaw(saved) && restoreTtyModes(saved)}',
        );
      }
      result.add('DESCRIPTORS=${descriptors() - beforeDescriptors}');
    }
  } finally {
    TtyModesFaults.missing = {};
    if (!restoreTtyModes(original)) throw StateError('final restore failed');
  }
  File(args[1]).writeAsStringSync(result.join('\n'));
}
