/// Times chord's window over generated resumed sessions of 20, 150 and 300
/// turns: the resume to its first frame with the transcript, that frame and
/// the memory after it, then whole frames, the wheel and key handlers (each settling a dirty
/// tree first) and key-to-frame, at 120x40 and 80x24. No terminal: the
/// window is an AppHost; the session is the Dart fake loading a generated
/// record, with its state in a temporary XDG_STATE_HOME removed at exit.
///
/// The transcript measures only near its view (CHD-666), so it also
/// reports keys typed in the first seconds after the past is drawn, Home
/// and End from the tail, the entries measured over a second of idle
/// frames (none), and frames scrolling up from the end through history not
/// yet measured, each with the entries it measured.
///
///     dart run benchmark/window_frames.dart [--turns=20,150,300] [--json]
///     dart compile exe benchmark/window_frames.dart -o build/window_frames
library;

import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;

import 'package:chord/cli.dart';
import 'package:chord/platform/group_exec.dart';
import 'package:chord/session/leaving.dart';
import 'package:chord/session/sessions.dart';
import 'package:chord/session/start_connection.dart';
import 'package:chord/ui/app/window.dart';
import 'package:chord/ui/start_state.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:path/path.dart' as p;

import '../test/fixtures/fake.dart';
import '../tool/dev.dart' show shellWord;

const _launch = Launch(
  name: 'fake',
  agent: null,
  agentCommand: 'fake',
  version: '0.0.1',
  directory: 'project',
);
const _sessionId = '6640a000-0000-4000-8000-000000000664';
const _sizes = [Size(120, 40), Size(80, 24)];
const _steps = 120;

Future<void> main(List<String> args) async {
  // A binary from `dart compile exe` starts the fake through a copy of
  // itself, as chord's own binary does.
  if (args.isNotEmpty && args.first == groupExecFlag) groupExec(args);
  for (final arg in args) {
    if (arg != '--json' && !arg.startsWith('--turns=')) {
      stderr.writeln('Usage: window_frames [--turns=20,150,300] [--json]');
      exit(64);
    }
  }
  final turns = [
    for (final word
        in (args
                .firstWhere(
                  (a) => a.startsWith('--turns='),
                  orElse: () => '--turns=20,150,300',
                )
                .substring(8))
            .split(','))
      int.parse(word),
  ];
  final json = args.contains('--json');
  final results = <Map<String, Object?>>[];
  for (final count in turns) {
    results.add(await measure(count));
    if (!json) _print(results.last);
  }
  if (json) {
    stdout.writeln(
      const JsonEncoder.withIndent('  ').convert({
        'runtime': _runtime,
        'dart': Platform.version.split(' ').first,
        'results': results,
      }),
    );
  }
}

String get _runtime =>
    Platform.executable.endsWith('dart') ||
        Platform.script.path.endsWith('.dart')
    ? 'jit'
    : 'aot';

/// Resumes a generated session of [turns] turns through the Dart fake and
/// times it; the map is one entry of the JSON output.
Future<Map<String, Object?>> measure(int turns) async {
  final allocated = await Directory.systemTemp.createTemp('chord-frames-');
  final root = await allocated.resolveSymbolicLinks();
  final owner = Owned();
  StartConnection? connection;
  AppHost? host;
  try {
    final record = p.join(root, 'record.jsonl');
    final entriesWritten = writeRecord(record, turns, root);
    connection = StartConnection(
      command: fakeAgentCommand().map(shellWord).join(' '),
      env: {'XDG_STATE_HOME': p.join(root, 'state')},
      cwd: root,
      agent: 'fake',
      owner: owner,
      resume: Resume(sessionId: _sessionId, cwd: root, record: record),
    )..start();
    final c = connection;
    final loading = Stopwatch()..start();
    host = AppHost(TranscriptWindow(launch: _launch, connection: c));
    final h = host;
    final first = Stopwatch()..start();
    h.drawFrame(_sizes.first);
    first.stop();
    // Loaded once connected and the transcript has stopped growing.
    var shown = -1, steady = 0;
    int? toTranscript, transcriptFrame, rssAtTranscript;
    // A letter typed each 50 ms for the first two seconds after the past
    // is drawn, and its frame; each is taken back after.
    final startupKeys = <int>[];
    final typing = Stopwatch();
    while (steady < 10 ||
        (typing.isRunning && typing.elapsed < const Duration(seconds: 2))) {
      await Future<void>.delayed(const Duration(milliseconds: 16));
      final had = c.app.value.transcript.entries.isNotEmpty;
      final frame = _time(() => h.drawFrame(_sizes.first));
      if (had && toTranscript == null) {
        // The first frame to draw the resumed past, measuring it.
        toTranscript = loading.elapsedMicroseconds;
        transcriptFrame = frame;
        rssAtTranscript = ProcessInfo.currentRss;
        typing.start();
      }
      if (typing.isRunning &&
          typing.elapsed < const Duration(seconds: 2) &&
          startupKeys.length * 50 <= typing.elapsedMilliseconds) {
        startupKeys.add(_key(h, 'a', _sizes.first));
        h.handleKey(KeyCombo.parse('backspace').toEvent());
        h.drawFrame(_sizes.first);
      }
      final now = c.app.value.transcript.entries.length;
      final connected = c.app.value.start.phase == StartPhase.connected;
      steady = connected && now == shown && now > 0 ? steady + 1 : 0;
      shown = now;
      if (loading.elapsed > const Duration(minutes: 3)) {
        throw StateError('the session did not load within three minutes');
      }
    }
    loading.stop();
    final rssLoaded = ProcessInfo.currentRss;
    final lazy = await _lazy(h, _sizes.first);
    final sizes = <String, Object?>{};
    for (final size in _sizes) {
      sizes['${size.width}x${size.height}'] = await _phases(h, size);
    }
    return {
      'turns': turns,
      'recordLines': entriesWritten,
      'entries': c.app.value.transcript.entries.length,
      'firstFrameMs': _ms(first.elapsedMicroseconds),
      'toTranscriptFrameMs': _ms(toTranscript!),
      'transcriptFrameMs': _ms(transcriptFrame!),
      'rssAtTranscriptMb': rssAtTranscript! ~/ (1 << 20),
      'loadedMs': loading.elapsedMilliseconds,
      'rssLoadedMb': rssLoaded ~/ (1 << 20),
      'rssMb': ProcessInfo.currentRss ~/ (1 << 20),
      'startupKeyToFrame': _stats(startupKeys),
      ...lazy,
      'sizes': sizes,
    };
  } finally {
    host?.dispose();
    await connection?.close();
    await leave(from: owner);
    await allocated.delete(recursive: true);
  }
}

/// The transcript's list: the window's longest.
RenderListViewport? _transcript(AppHost host) {
  RenderListViewport? found;
  void visit(Element e) {
    if (e is RenderObjectElement) {
      final box = e.renderObject;
      if (box is RenderListViewport &&
          (found == null || box.extents.length > found!.extents.length)) {
        found = box;
      }
    }
    e.visitChildren(visit);
  }

  visit(host.rootElement);
  return found;
}

/// How many of the transcript's entries are not measured.
int _unknown(AppHost host) => _transcript(host)?.extents.unknownCount ?? 0;

/// Key [key] and its frame, in microseconds.
int _key(AppHost host, String key, Size size) => _time(() {
  host.handleKey(KeyCombo.parse(key).toEvent());
  host.drawFrame(size);
});

/// Idle frames, Home and End, and scrolling up from the end through
/// entries not yet measured, at [size], each with the entries it measured.
Future<Map<String, Object?>> _lazy(AppHost host, Size size) async {
  host.drawFrame(size);
  var before = _unknown(host);
  for (var i = 0; i < 60; i++) {
    await Future<void>.delayed(const Duration(milliseconds: 16));
    host.drawFrame(size);
  }
  final idleMeasured = before - _unknown(host);
  int measuredBy(int Function() step, List<int> into) {
    before = _unknown(host);
    into.add(step());
    return before - _unknown(host);
  }

  final home = <int>[], end = <int>[];
  final homeMeasured = measuredBy(() => _key(host, 'home', size), home);
  final endMeasured = measuredBy(() => _key(host, 'end', size), end);
  // Wheel reports of three rows, each with its frame, back to back: the
  // frames a second the work allows, not a paced trackpad's.
  final up = <int>[];
  var scrollMeasured = 0;
  for (var i = 0; i < 2 * _steps; i++) {
    scrollMeasured += measuredBy(
      () => _time(() {
        host.handleMouse(_wheel(size, -3));
        host.drawFrame(size);
      }),
      up,
    );
    await Future<void>.delayed(Duration.zero);
  }
  final mean = up.reduce((a, b) => a + b) / up.length;
  _key(host, 'end', size);
  return {
    'idleMeasured': idleMeasured,
    'homeKeyToFrameMs': _ms(home.single),
    'homeMeasured': homeMeasured,
    'endKeyToFrameMs': _ms(end.single),
    'endMeasured': endMeasured,
    'unmeasuredScroll': _stats(up),
    'unmeasuredScrollCapacityFps': (1e6 / mean).roundToDouble(),
    'unmeasuredScrollMeasured': scrollMeasured,
    'stillUnmeasured': _unknown(host),
  };
}

MouseEvent _wheel(Size size, int rows) => MouseEvent(
  MouseEventKind.wheel,
  position: Offset(size.width ~/ 2, size.height ~/ 3),
  scrollDelta: Offset(0, rows),
);

int _time(void Function() body) {
  final clock = Stopwatch()..start();
  body();
  return clock.elapsedMicroseconds;
}

Future<Map<String, Object?>> _phases(AppHost host, Size size) async {
  host.drawFrame(size);
  await Future<void>.delayed(Duration.zero);
  // One report, then its frame: a wheel at the frame rate.
  final handler = <int>[], frame = <int>[];
  for (var i = 0; i < 2 * _steps; i++) {
    final rows = i < _steps ? -1 : 1;
    handler.add(_time(() => host.handleMouse(_wheel(size, rows))));
    frame.add(_time(() => host.drawFrame(size)));
    await Future<void>.delayed(Duration.zero);
  }
  // Two reports before a frame, as separate reads faster than frames come:
  // the second settles the tree the first left dirty.
  final dirty = <int>[];
  for (var i = 0; i < _steps; i++) {
    final rows = i.isEven ? -1 : 1;
    host.handleMouse(_wheel(size, rows));
    dirty.add(_time(() => host.handleMouse(_wheel(size, rows))));
    host.drawFrame(size);
    await Future<void>.delayed(Duration.zero);
  }
  // A typed letter and its frame, then the same right after a wheel report
  // that left the tree dirty; each letter is taken back after.
  final idle = <int>[], scrolling = <int>[];
  for (var i = 0; i < _steps ~/ 2; i++) {
    for (final (after, into) in [(false, idle), (true, scrolling)]) {
      if (after) host.handleMouse(_wheel(size, i.isEven ? -1 : 1));
      into.add(
        _time(() {
          host.handleKey(KeyCombo.parse('a').toEvent());
          host.drawFrame(size);
        }),
      );
      host.handleKey(KeyCombo.parse('backspace').toEvent());
      host.drawFrame(size);
      await Future<void>.delayed(Duration.zero);
    }
  }
  return {
    'wheelHandler': _stats(handler),
    'frame': _stats(frame),
    'dirtyWheelHandler': _stats(dirty),
    'keyToFrameIdle': _stats(idle),
    'keyToFrameAfterWheel': _stats(scrolling),
  };
}

double _ms(int micros) => micros / 1000;

Map<String, double> _stats(List<int> micros) {
  final sorted = [...micros]..sort();
  double at(double q) => _ms(
    sorted[math.min(sorted.length - 1, ((sorted.length - 1) * q).round())],
  );
  return {'p50': at(.5), 'p95': at(.95), 'max': at(1)};
}

void _print(Map<String, Object?> result) {
  stdout.writeln(
    '${result['turns']} turns, ${result['entries']} entries ($_runtime): '
    'first frame ${result['firstFrameMs']} ms; transcript frame '
    '${result['transcriptFrameMs']} ms, ${result['toTranscriptFrameMs']} ms '
    'from start, rss ${result['rssAtTranscriptMb']} MB; loaded in '
    '${result['loadedMs']} ms, rss ${result['rssLoadedMb']} MB; '
    'after the phases rss ${result['rssMb']} MB',
  );
  String row(Map<String, double> s) =>
      'p50 ${s['p50']!.toStringAsFixed(2)}  p95 '
      '${s['p95']!.toStringAsFixed(2)}  max ${s['max']!.toStringAsFixed(2)} ms';
  stdout.writeln(
    '  keys in the first 2 s: ${row(result['startupKeyToFrame']! as Map<String, double>)}',
  );
  stdout.writeln(
    '  idle measured ${result['idleMeasured']}; Home '
    '${result['homeKeyToFrameMs']} ms (${result['homeMeasured']} measured), '
    'End ${result['endKeyToFrameMs']} ms (${result['endMeasured']} measured)',
  );
  stdout.writeln(
    '  scrolling up unmeasured: ${row(result['unmeasuredScroll']! as Map<String, double>)}, '
    '${result['unmeasuredScrollCapacityFps']} frames/s of capacity, '
    '${result['unmeasuredScrollMeasured']} measured, '
    '${result['stillUnmeasured']} still unmeasured',
  );
  for (final MapEntry(:key, :value) in (result['sizes'] as Map).entries) {
    stdout.writeln('  $key');
    for (final MapEntry(key: name, value: stats)
        in (value as Map<String, Object?>).entries) {
      stdout.writeln(
        '    ${name.padRight(22)}${row(stats! as Map<String, double>)}',
      );
    }
  }
}

/// Writes a record of [turns] turns, each a prompt, 4-13 shell or edit tool
/// calls with their output or diff, and a Markdown reply with a list and a
/// code block; returns its line count. Seeded: the same content every run,
/// with only [cwd] differing.
int writeRecord(String path, int turns, String cwd) {
  final random = math.Random(664);
  const words = [
    'the', 'list', 'layout', 'frame', 'scroll', 'wheel', 'render', 'buffer', //
    'widget', 'state', 'reducer', 'session', 'transcript', 'measure', 'paint',
    'terminal', 'cursor', 'selection', 'markdown', 'cache',
  ];
  String word() => words[random.nextInt(words.length)];
  String sentence(int n) => [for (var i = 0; i < n; i++) word()].join(' ');
  String code(int n) => [
    for (var i = 0; i < n; i++)
      "  final v$i = compute('${word()}', '${word()}'); // ${sentence(4)}",
  ].join('\n');
  final lines = <Object?>[
    {
      'type': 'session',
      'version': 1,
      'sessionId': _sessionId,
      'agent': 'fake',
      'cwd': cwd,
      'at': 1765000000000,
    },
    {'type': 'opened', 'at': 1765000000000},
  ];
  for (var t = 0; t < turns; t++) {
    final turnId = 't$t';
    Map<String, Object?> update(Map<String, Object?> update) => {
      'type': 'update',
      'turnId': turnId,
      'update': update,
    };
    Map<String, Object?> chunk(String text) => update({
      'sessionUpdate': 'agent_message_chunk',
      'content': {'type': 'text', 'text': text},
    });
    lines
      ..add({
        'type': 'prompt',
        'turnId': turnId,
        'prompt': 'Turn $t: ${sentence(12 + random.nextInt(30))}',
        'images': 0,
        'at': 1765000000 + t * 60,
      })
      ..add(chunk("I'll look at ${sentence(10)}.\n\n"));
    for (var k = 0, tools = 4 + random.nextInt(10); k < tools; k++) {
      final id = 'call-$t-$k';
      if (random.nextInt(3) == 0) {
        final file = '$cwd/lib/src/${word()}/${word()}.dart';
        final old = code(10 + random.nextInt(30));
        final changed = [
          for (final line in old.split('\n'))
            random.nextInt(4) == 0 ? '$line // changed' : line,
        ].join('\n');
        lines
          ..add(
            update({
              'sessionUpdate': 'tool_call',
              'toolCallId': id,
              'title': 'Edit $file',
              'kind': 'edit',
              'status': 'pending',
              'locations': [
                {'path': file},
              ],
            }),
          )
          ..add(
            update({
              'sessionUpdate': 'tool_call_update',
              'toolCallId': id,
              'status': 'completed',
              'content': [
                {
                  'type': 'diff',
                  'path': file,
                  'oldText': old,
                  'newText': changed,
                },
              ],
            }),
          );
      } else {
        final command =
            'rg -n ${word()} lib/ | head -${20 + random.nextInt(200)}';
        final out = [
          for (var i = 0, n = 5 + random.nextInt(120); i < n; i++)
            'lib/src/${word()}.dart:${i * 7}: ${sentence(6 + random.nextInt(10))}',
        ].join('\n');
        lines
          ..add(
            update({
              'sessionUpdate': 'tool_call',
              'toolCallId': id,
              'title': command,
              'kind': 'execute',
              'status': 'pending',
              'rawInput': {'command': command},
            }),
          )
          ..add(
            update({
              'sessionUpdate': 'tool_call_update',
              'toolCallId': id,
              'status': 'completed',
              'rawOutput': {'output': out},
              'content': [
                {
                  'type': 'content',
                  'content': {'type': 'text', 'text': out},
                },
              ],
            }),
          );
      }
      if (random.nextBool()) {
        lines.add(chunk('Next, ${sentence(8 + random.nextInt(20))}.\n\n'));
      }
    }
    final reply = [
      '## Result $t',
      '',
      sentence(40 + random.nextInt(80)),
      '',
      for (var i = 0, n = 3 + random.nextInt(6); i < n; i++)
        '- **${word()}**: ${sentence(10 + random.nextInt(15))}',
      '',
      '```dart',
      code(5 + random.nextInt(20)),
      '```',
      '',
      sentence(30 + random.nextInt(60)),
      '',
    ].join('\n');
    for (var i = 0; i < reply.length; i += 400) {
      lines.add(chunk(reply.substring(i, math.min(reply.length, i + 400))));
    }
    lines.add({
      'type': 'result',
      'turnId': turnId,
      'result': {'status': 'completed', 'stopReason': 'end_turn'},
    });
  }
  File(path).writeAsStringSync('${lines.map(jsonEncode).join('\n')}\n');
  return lines.length;
}
