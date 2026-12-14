@Tags(['fake_agent'])
library;

import 'dart:collection';

import 'package:chord/session/transcript/types.dart' as model;
import 'package:chord/ui/app/state.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import '../../fixtures/fake_harness.dart';
import 'window_fake_test.dart' as fixture;

/// Entries that count how often something walks all of them.
final class _CountedEntries extends ListBase<model.Entry> {
  _CountedEntries(this._entries);
  final List<model.Entry> _entries;
  var walks = 0;

  @override
  int get length => _entries.length;
  @override
  set length(int value) => throw UnsupportedError('read only');
  @override
  model.Entry operator [](int index) => _entries[index];
  @override
  void operator []=(int index, model.Entry value) =>
      throw UnsupportedError('read only');
  @override
  Iterator<model.Entry> get iterator {
    walks++;
    return _entries.iterator;
  }
}

// CHD-664: the window's background items and key context were worked out
// again for each of its key bindings, every pass walking main's whole
// transcript, so a frame of a long session cost its length about 185 times
// over. A frame now walks it a small fixed number of times, however many
// keys the window binds.
void main() {
  group('transcript walks per frame', skip: fakeAgentSkip, () {
    for (final size in const [Size(120, 40), Size(80, 24)]) {
      for (final (name, input) in [
        (
          'a wheel report',
          (WidgetTester t) => t.mouse(
            MouseEvent(
              MouseEventKind.wheel,
              position: const Offset(2, 2),
              scrollDelta: const Offset(0, -1),
            ),
          ),
        ),
        ('a typed letter', (WidgetTester t) => t.press('a')),
      ]) {
        testWidgets('the frame after $name walks main\'s transcript a few '
            'times, not once per key, at $size', (t) async {
          final c = await fixture.connected(t, size);
          final entries = _CountedEntries([
            for (var i = 0; i < 100; i++)
              model.UserEntry('row$i', 'Named transcript row $i'),
          ]);
          final connected = c.app.value;
          c.app.value = AppState(
            start: connected.start,
            since: connected.since,
            transcript: model.Transcript(entries: entries),
          );
          await t.pump();
          expect(t.screen, shows('Named transcript row 99'));
          final before = c.app.value;
          entries.walks = 0;
          await input(t);
          expect(c.app.value, isNot(same(before)));
          expect(c.app.value.transcript.entries, same(entries));
          expect(entries.walks, lessThanOrEqualTo(12));
        });
      }
    }
  });
}
