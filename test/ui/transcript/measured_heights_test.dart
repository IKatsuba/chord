// Items the transcript's list measures out of sight are built without a
// selection source, and are as tall as when drawn with one (CHD-665).
import 'dart:io';

import 'package:chord/session/record.dart';
import 'package:chord/session/replay.dart';
import 'package:chord/session/transcript/entries.dart';
import 'package:chord/session/transcript/types.dart' as model;
import 'package:chord/ui/transcript/selection.dart';
import 'package:chord/ui/transcript/transcript.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:path/path.dart' as p;
import 'package:test/test.dart';

import '../../../benchmark/window_frames.dart' show writeRecord;

const sizes = [Size(120, 40), Size(80, 24)];

/// Counts the entry sources the transcript makes for its items.
class _Counting extends TranscriptSources {
  _Counting() : super(Object());
  var made = 0;

  @override
  SelectionSource drawnEntryAt(
    model.Transcript transcript,
    int index, {
    required int width,
    bool expanded = false,
  }) {
    made++;
    return super.drawnEntryAt(
      transcript,
      index,
      width: width,
      expanded: expanded,
    );
  }
}

/// A generated resumed session: shell output, edits with diffs and Markdown
/// replies with lists and code, as the window_frames benchmark resumes.
model.Transcript _session(int turns) {
  final dir = Directory.systemTemp.createTempSync('chord-heights-');
  addTearDown(() => dir.deleteSync(recursive: true));
  final record = p.join(dir.path, 'record.jsonl');
  writeRecord(record, turns, dir.path);
  final raw = parseRecord(File(record).readAsStringSync());
  return replayTranscript(recordActions(raw).actions);
}

void main() {
  for (final size in sizes) {
    for (final expanded in [false, true]) {
      testWidgets('a generated session measures out of sight without sources, '
          'at the heights it draws, at ${size.width}x${size.height}'
          '${expanded ? ', expanded' : ''}', (t) async {
        final transcript = _session(12);
        final sources = _Counting()..retain(transcript.entries);
        final controller = ScrollController();
        addTearDown(controller.dispose);
        await t.pumpWidget(
          Transcript(
            transcript: transcript,
            controller: controller,
            bindKeys: false,
            expanded: expanded,
            selectionSources: sources,
            selectionNamespace: sources.namespace,
          ),
          size: size,
        );
        expect(transcript.entries.length, greaterThan(100));
        // Only the items drawn got a source; every item was measured.
        expect(sources.made, greaterThan(0));
        expect(sources.made, lessThanOrEqualTo(size.height));
        // Each drawn item records its height again, with its source; a
        // measured height that differed would change the total.
        List<int> heights() => [
          for (var i = 0; i < transcript.entries.length; i++)
            controller.itemRows(i),
        ];
        final measured = controller.contentRows;
        final each = heights();
        expect(measured, greaterThan(size.height));
        for (var row = 0; row < measured; row += size.height ~/ 2) {
          controller.jumpTo(row);
          await t.pump();
        }
        // Item by item, so opposite differences cannot cancel out.
        expect(heights(), each);
        expect(controller.contentRows, measured);
        expect(sources.made, greaterThan(size.height));
      });
    }
  }
}
