// CHD-652: a team lead cleared keeps its id in the record it opens next;
// replay counts the team from that newer record, however the directory
// lists the two and whatever their random names.
import 'dart:convert';
import 'dart:io';

import 'package:chord/session/record.dart';
import 'package:chord/session/replay.dart';
import 'package:chord/session/transcript/types.dart';
import 'package:path/path.dart' as p;
import 'package:test/test.dart';

import 'record_children_test.dart' show header, prompt, result, served;

String _lines(List<Object?> entries) =>
    entries.map((entry) => '${jsonEncode(entry)}\n').join();

ChordCall _member(String id, String name) => ChordCall(
  tool: ChordTool.openAgent,
  input: {'member': name, 'prompt': 'x'},
  answer: {'id': id, 'name': name, 'agent': 'fake'},
);

/// The lead's record opened at [at] with [members] left open.
List<Object?> _lead(String sessionId, num at, List<String> members) => [
  header(sessionId, {
    'parent': 'main-1',
    'id': 'l1',
    'team': 'bugfix',
    'at': at,
  }),
  prompt('u1', 'job'),
  for (final (i, name) in members.indexed)
    served('u1', _member('$sessionId-m$i', name)),
  result('u1'),
];

final _parent = [
  header('main-1'),
  prompt('t1', 'run them'),
  served(
    't1',
    const ChordCall(
      tool: ChordTool.runTeam,
      input: {'team': 'bugfix', 'job': 'x'},
      answer: {'id': 'l1', 'name': 'bugfix', 'team': 'bugfix', 'agent': 'fake'},
    ),
  ),
  result('t1'),
];

/// The team's agents replay counts as left open, from [children].
int? _counted(List<List<Object?>> children) {
  final history = recordActions(_parent, runs: runPasts(children));
  final left = history.actions.last as LeftOpenAction;
  return left.agents.single.agents;
}

void main() {
  late String dir;
  setUp(() async {
    final home = await Directory.systemTemp.createTemp('chord-order-');
    addTearDown(() => home.delete(recursive: true));
    dir = recordsDir(home.path);
    await Directory(dir).create(recursive: true);
    // Named against their age: a name order alone would keep the older.
    await File(
      p.join(dir, 'b.jsonl'),
    ).writeAsString(_lines(_lead('before', 10, ['tester', 'coder', 'ops'])));
    await File(
      p.join(dir, 'a.jsonl'),
    ).writeAsString(_lines(_lead('after', 20, ['tester'])));
  });

  for (final (order, arrange) in [
    ('by name', (List<FileSystemEntity> listed) => listed),
    ('reversed', (List<FileSystemEntity> listed) => listed.reversed.toList()),
  ]) {
    test('listed $order, the record opened after the clear counts', () async {
      final found = await childPasts(
        dir,
        'main-1',
        list: (dir) {
          final listed = Directory(dir).listSync()
            ..sort((a, b) => a.path.compareTo(b.path));
          return Stream.fromIterable(arrange(listed));
        },
      );
      // The lead and the one member its newer record had open.
      expect(_counted(found), 2);
    });
  }

  test('read as the directory lists them, too', () async {
    expect(_counted(await childPasts(dir, 'main-1')), 2);
  });

  test('opened at one time, the earlier name counts', () async {
    await File(
      p.join(dir, 'b.jsonl'),
    ).writeAsString(_lines(_lead('before', 20, ['tester', 'coder', 'ops'])));
    for (final reversed in [false, true]) {
      final found = await childPasts(
        dir,
        'main-1',
        list: (dir) {
          final listed = Directory(dir).listSync()
            ..sort((a, b) => a.path.compareTo(b.path));
          return Stream.fromIterable(
            reversed ? listed.reversed.toList() : listed,
          );
        },
      );
      expect(_counted(found), 2, reason: 'reversed: $reversed');
    }
  });
}
