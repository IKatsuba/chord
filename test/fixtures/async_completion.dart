import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

/// Waits for the asserted phase, including a frame after observed IO completes.
Future<void> pumpUntil(
  bool Function() done, {
  required String description,
  WidgetTester? tester,
  Duration timeout = const Duration(seconds: 5),
}) async {
  final elapsed = Stopwatch()..start();
  while (!done()) {
    if (elapsed.elapsed >= timeout) {
      fail(
        'Timed out after $timeout waiting for $description.'
        '${tester == null ? '' : '\n${tester.screen.text}'}',
      );
    }
    if (tester == null) {
      await Future<void>.delayed(const Duration(milliseconds: 5));
    } else {
      await tester.pump(const Duration(milliseconds: 5));
    }
  }
  // An IO witness may finish before its consumer's await continuation. Drain
  // that continuation and paint before asserting a late result is absent.
  if (tester == null) {
    await Future<void>.delayed(Duration.zero);
  } else {
    await tester.pump();
  }
}

void delayedIoWidgets(
  String name,
  Future<void> Function(WidgetTester tester, DelayedIO io) body,
) => testWidgets(name, (tester) {
  final io = DelayedIO();
  addTearDown(io.drainEditors);
  return io.run(() => body(tester, io));
});

void delayedIoTest(String name, Future<void> Function(DelayedIO io) body) =>
    test(name, () {
      final io = DelayedIO();
      return io.run(() => body(io));
    });

/// Real IO with delays beyond the former 50/100 ms settle budgets. Overrides
/// are confined to this test's zone, and unrelated files retain their behavior.
class DelayedIO {
  static const delay = Duration(milliseconds: 300);
  bool delayReads = true;
  var readsStarted = 0, readsCompleted = 0, renamesCompleted = 0;
  var editorDeletesCompleted = 0;
  final _editors = <Completer<void>>[];

  /// Scratch-directory requests register before their first delayed await.
  int get editorStarts => _editors.length;

  Future<void> drainEditors() => Future.wait(
    _editors.map((editor) => editor.future),
  ).timeout(const Duration(seconds: 5));

  Future<T> run<T>(Future<T> Function() body) {
    final outside = Zone.current;
    return IOOverrides.runZoned(
      body,
      createFile: (path) {
        final file = outside.run(() => File(path));
        final read =
            path.endsWith('settings.json') ||
            path.endsWith('notices.json') ||
            (path.contains('/.chord/teams/') && path.endsWith('.md'));
        final publication =
            path.contains('settings.json.') || path.contains('notices.json.');
        return read || publication ? _File(file, this) : file;
      },
      getSystemTempDirectory: () =>
          _TempDirectory(outside.run(() => Directory.systemTemp), this),
    );
  }
}

/// A failed assertion must still let the fake editor finish and clean up.
Completer<void> releaseOnTearDown() {
  final release = Completer<void>();
  addTearDown(() {
    if (!release.isCompleted) release.complete();
  });
  return release;
}

Future<void> editorFinished(WidgetTester tester, DelayedIO io) async {
  await pumpUntil(
    () => io.editorDeletesCompleted == 1,
    tester: tester,
    description: 'the released editor to remove its scratch directory',
  );
  expect(
    io.editorDeletesCompleted,
    1,
    reason:
        'Observe the completed editor cleanup before checking no stale result',
  );
}

class _File implements File {
  _File(this.inner, this.io);
  final File inner;
  final DelayedIO io;
  @override
  String get path => inner.path;
  @override
  Directory get parent => inner.parent;
  @override
  Future<Uint8List> readAsBytes() async {
    io.readsStarted++;
    try {
      if (io.delayReads) await Future<void>.delayed(DelayedIO.delay);
      return await inner.readAsBytes();
    } finally {
      io.readsCompleted++;
    }
  }

  @override
  Future<File> rename(String newPath) async {
    final renamed = await inner.rename(newPath);
    // The final file is visible before the save Future publishes its note.
    await Future<void>.delayed(DelayedIO.delay);
    io.renamesCompleted++;
    return renamed;
  }

  @override
  Future<File> writeAsString(
    String contents, {
    FileMode mode = FileMode.write,
    Encoding encoding = utf8,
    bool flush = false,
  }) => inner.writeAsString(
    contents,
    mode: mode,
    encoding: encoding,
    flush: flush,
  );
  @override
  void writeAsStringSync(
    String contents, {
    FileMode mode = FileMode.write,
    Encoding encoding = utf8,
    bool flush = false,
  }) => inner.writeAsStringSync(
    contents,
    mode: mode,
    encoding: encoding,
    flush: flush,
  );
  @override
  Future<String> readAsString({Encoding encoding = utf8}) =>
      inner.readAsString(encoding: encoding);
  @override
  String readAsStringSync({Encoding encoding = utf8}) =>
      inner.readAsStringSync(encoding: encoding);
  @override
  Future<FileStat> stat() => inner.stat();
  @override
  bool existsSync() => inner.existsSync();
  @override
  Future<bool> exists() => inner.exists();
  @override
  Future<File> create({bool recursive = false, bool exclusive = false}) =>
      inner.create(recursive: recursive, exclusive: exclusive);
  @override
  void createSync({bool recursive = false, bool exclusive = false}) =>
      inner.createSync(recursive: recursive, exclusive: exclusive);
  @override
  dynamic noSuchMethod(Invocation invocation) => throw UnsupportedError(
    'Unexpected file operation ${invocation.memberName} on $path',
  );
}

class _TempDirectory implements Directory {
  _TempDirectory(this.inner, this.io, {this.editorDone});
  final Directory inner;
  final DelayedIO io;
  final Completer<void>? editorDone;
  @override
  String get path => inner.path;
  @override
  Future<Directory> createTemp([String? prefix]) async {
    if (prefix?.startsWith('chord-prompt-') ?? false) {
      final done = Completer<void>();
      io._editors.add(done);
      await Future<void>.delayed(DelayedIO.delay);
      return _TempDirectory(
        await inner.createTemp(prefix),
        io,
        editorDone: done,
      );
    }
    return inner.createTemp(prefix);
  }

  @override
  Directory createTempSync([String? prefix]) => inner.createTempSync(prefix);
  @override
  Future<FileSystemEntity> delete({bool recursive = false}) async {
    try {
      if (editorDone != null) await Future<void>.delayed(DelayedIO.delay);
      final result = await inner.delete(recursive: recursive);
      if (editorDone != null) io.editorDeletesCompleted++;
      return result;
    } finally {
      editorDone?.complete();
    }
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => throw UnsupportedError(
    'Unexpected temporary-directory operation ${invocation.memberName}',
  );
}
