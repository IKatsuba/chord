import 'dart:convert';
import 'dart:io';

import 'package:chord/session/record.dart';
import 'package:chord/session/replay.dart';
import 'package:chord/session/transcript/types.dart';
import 'package:path/path.dart' as p;
import 'package:test/test.dart';

import 'record_children_test.dart' show header, prompt, served, result;

List<Object?> _lead(
  String session,
  Object? opening,
  int members, {
  bool hasOpening = true,
}) {
  final first = header(session, {
    'parent': 'parent',
    'team': 'crew',
    'id': 'lead',
    'at': opening,
  });
  if (!hasOpening) first.remove('at');
  return [
    first,
    prompt('t', 'job'),
    for (var index = 0; index < members; index++)
      served(
        't',
        ChordCall(
          tool: ChordTool.openAgent,
          input: {'member': 'member$index', 'prompt': 'work'},
          answer: {
            'id': '$session-$index',
            'name': 'member$index',
            'agent': 'fake',
          },
        ),
      ),
    result('t'),
  ];
}

int? _replayedCount(List<List<Object?>> children) {
  final parent = [
    header('parent'),
    prompt('p', 'run'),
    served(
      'p',
      const ChordCall(
        tool: ChordTool.runTeam,
        input: {'team': 'crew', 'job': 'work'},
        answer: {'id': 'lead', 'name': 'crew', 'team': 'crew', 'agent': 'fake'},
      ),
    ),
    result('p'),
  ];
  final history = recordActions(parent, runs: runPasts(children));
  return history.actions.whereType<LeftOpenAction>().last.agents.single.agents;
}

void main() {
  group('tester CHD-652: duplicate child selection and replay', () {
    late Directory directory;
    setUp(() async {
      directory = await Directory.systemTemp.createTemp(
        'chord-child-order-tester-',
      );
      addTearDown(() => directory.delete(recursive: true));
    });

    Future<void> write(String name, List<Object?> entries) => File(
      p.join(directory.path, '$name.jsonl'),
    ).writeAsString(entries.map(jsonEncode).join('\n'));

    Future<List<List<Object?>>> read(bool reverse) => childPasts(
      directory.path,
      'parent',
      list: (path) {
        final files = Directory(path).listSync()
          ..sort((a, b) => a.path.compareTo(b.path));
        return Stream.fromIterable(reverse ? files.reversed : files);
      },
    );

    for (final reverse in [false, true]) {
      test(
        'missing/nonnumeric opening times are zero, reverse=$reverse',
        () async {
          await write(
            'a-missing',
            _lead('missing', null, 1, hasOpening: false),
          );
          await write('b-string', _lead('string', 'later', 3));
          await write('c-null', _lead('null', null, 2));
          await write('d-boolean', _lead('boolean', true, 4));
          await write('e-list', _lead('list', [99], 5));
          await write('z-negative', _lead('negative', -1, 6));
          final children = await read(reverse);
          expect(
            (runPasts(children)['lead']!.first as Map)['sessionId'],
            'missing',
          );
          expect(_replayedCount(children), 2);
        },
      );

      test(
        'newer fractional opening beats earlier filename and replay count, reverse=$reverse',
        () async {
          await write('a-old', _lead('old', 1, 4));
          await write('z-new', _lead('new', 1.5, 1));
          final children = await read(reverse);
          expect(
            (runPasts(children)['lead']!.first as Map)['sessionId'],
            'new',
          );
          expect(_replayedCount(children), 2);
          // At one opening time the earlier filename wins instead.
          await write('a-old', _lead('old', 1.5, 4));
          final tied = await read(reverse);
          expect((runPasts(tied)['lead']!.first as Map)['sessionId'], 'old');
          expect(_replayedCount(tied), 5);
        },
      );

      test(
        'task duplicates also keep newest opening then earliest filename, reverse=$reverse',
        () async {
          List<Object?> task(String session, num opening) => [
            header(session, {
              'parent': 'parent',
              'task': 'task',
              'at': opening,
            }),
            prompt('t', session),
            result('t'),
          ];
          await write('a-task', task('old', 2));
          await write('z-task', task('new', 3));
          expect(
            (taskPasts(await read(reverse))['task']!.first as Map)['sessionId'],
            'new',
          );
          await write('a-task', task('old', 3));
          expect(
            (taskPasts(await read(reverse))['task']!.first as Map)['sessionId'],
            'old',
          );
        },
      );
    }
  });
}
