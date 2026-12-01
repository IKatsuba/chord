// CHD-652: records are read in name order whatever order the filesystem
// lists them in, so a tie in time picks the same record on every machine.
import 'dart:io';

import 'package:chord/session/record.dart';
import 'package:chord/session/sessions.dart';
import 'package:path/path.dart' as p;
import 'package:test/test.dart';

String _line(Map<String, Object?> json) => encodeRecord(json).trimRight();

String _record(String id, num at) => [
  _line({
    'type': 'session',
    'version': 1,
    'sessionId': id,
    'agent': 'claude',
    'cwd': '/t',
    'at': 1,
  }),
  _line({
    'type': 'prompt',
    'turnId': 't',
    'prompt': 'hello $id',
    'at': at,
    'images': 0,
  }),
].join('\n');

void main() {
  late Directory state;
  setUpAll(() async {
    state = await Directory.systemTemp.createTemp('chord-order-');
    final records = await Directory(recordsDir(state.path)).create();
    // Written last-named first, and all at one time.
    for (final name in ['c', 'b', 'a']) {
      await File(
        p.join(records.path, '$name.jsonl'),
      ).writeAsString(_record('tie-$name', 50));
    }
  });
  tearDownAll(() => state.delete(recursive: true));

  for (final (order, arrange) in [
    ('by name', (List<FileSystemEntity> listed) => listed),
    ('reversed', (List<FileSystemEntity> listed) => listed.reversed.toList()),
  ]) {
    test('listed $order, a tie in time goes to the first name', () async {
      final read = await scanRecords(
        state.path,
        list: (directory) {
          final listed = Directory(directory).listSync()
            ..sort((a, b) => a.path.compareTo(b.path));
          return Stream.fromIterable(arrange(listed));
        },
      );
      expect(read.map((r) => r.sessionId), ['tie-a', 'tie-b', 'tie-c']);
      expect(
        latestSession(read, agent: 'claude', cwd: '/t').sessionId,
        'tie-a',
      );
      expect(
        earlierSessions(
          read,
          agent: 'claude',
          cwd: '/t',
        ).map((s) => s.resume.sessionId),
        ['tie-a', 'tie-b', 'tie-c'],
      );
    });
  }

  test('the workers read the same order', () async {
    final full = await readRecords(state.path);
    expect(full.map((r) => r.sessionId), ['tie-a', 'tie-b', 'tie-c']);
    final latest = await readLatestRecord(
      state.path,
      agent: 'claude',
      cwd: '/t',
    );
    expect(latest.single.sessionId, 'tie-a');
  });
}
