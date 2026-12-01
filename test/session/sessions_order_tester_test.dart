import 'dart:convert';
import 'dart:io';

import 'package:chord/session/record.dart' show recordsDir;
import 'package:chord/session/sessions.dart';
import 'package:path/path.dart' as p;
import 'package:test/test.dart';

String _record(String id, num used, {String agent = 'fake'}) => [
  {
    'type': 'session',
    'version': 1,
    'sessionId': id,
    'agent': agent,
    'cwd': 'fixture-project',
    'at': 1,
  },
  {'type': 'prompt', 'turnId': 't', 'prompt': id, 'at': used, 'images': 0},
].map(jsonEncode).join('\n');

void main() {
  group('tester CHD-652: timestamps before filename ties', () {
    late Directory state;
    late List<File> files;
    setUp(() async {
      state = await Directory.systemTemp.createTemp('chord-order-tester-');
      addTearDown(() => state.delete(recursive: true));
      final directory = await Directory(recordsDir(state.path)).create();
      files = [];
      for (final (name, id, used, agent) in [
        ('z-new', 'duplicate', 90, 'fake'),
        ('a-old', 'duplicate', 10, 'fake'),
        ('c-tie', 'tie-c', 50, 'fake'),
        ('b-tie', 'tie-b', 50, 'fake'),
        ('y-latest', 'latest', 100, 'fake'),
        ('x-foreign', 'duplicate', 500, 'other'),
      ]) {
        final file = File(p.join(directory.path, '$name.jsonl'));
        await file.writeAsString(_record(id, used, agent: agent));
        // Filesystem times deliberately disagree with the record times.
        await file.setLastModified(DateTime.utc(name == 'a-old' ? 2040 : 2000));
        files.add(file);
      }
    });

    for (final order in ['written', 'reverse', 'alternating']) {
      test(
        'injected $order listing keeps time primary and names break only ties',
        () async {
          final arranged = switch (order) {
            'reverse' => files.reversed.toList(),
            'alternating' => [
              files[3],
              files[0],
              files[5],
              files[2],
              files[4],
              files[1],
            ],
            _ => files,
          };
          final read = await scanRecords(
            state.path,
            list: (_) => Stream.fromIterable(arranged),
          );
          expect(read.map((record) => p.basename(record.path)), [
            'a-old.jsonl',
            'b-tie.jsonl',
            'c-tie.jsonl',
            'x-foreign.jsonl',
            'y-latest.jsonl',
            'z-new.jsonl',
          ]);
          expect(
            latestSession(
              read,
              agent: 'fake',
              cwd: 'fixture-project',
            ).sessionId,
            'latest',
          );
          final duplicate = sessionById(
            read,
            'duplicate',
            agent: 'fake',
            cwd: '.',
          );
          expect(p.basename(duplicate.record!), 'z-new.jsonl');
          expect(duplicate.lastUsedAt, 90);
          expect(
            earlierSessions(
              read,
              agent: 'fake',
              cwd: 'fixture-project',
            ).map((row) => row.resume.sessionId),
            ['latest', 'duplicate', 'tie-b', 'tie-c'],
          );
        },
      );
    }

    test('real full/by-id/latest workers preserve the same choices', () async {
      final full = await readRecords(state.path);
      final byId = await readRecordsWithId(state.path, 'duplicate');
      expect(byId.map((record) => p.basename(record.path)), [
        'a-old.jsonl',
        'x-foreign.jsonl',
        'z-new.jsonl',
      ]);
      expect(
        sessionById(byId, 'duplicate', agent: 'fake', cwd: '.').record,
        sessionById(full, 'duplicate', agent: 'fake', cwd: '.').record,
      );
      final latest = await readLatestRecord(
        state.path,
        agent: 'fake',
        cwd: 'fixture-project',
      );
      expect(latest.single.sessionId, 'latest');
      expect(latest.single.lastUsedAt, 100);
    });
  });
}
