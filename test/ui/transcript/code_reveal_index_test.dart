// A code block's reveal names its item to the list, so a long transcript
// shapes the item holding it, not every item before it (CHD-667).
import 'package:chord/session/transcript/entries.dart';
import 'package:chord/session/transcript/text_run.dart';
import 'package:chord/session/transcript/types.dart' as model;
import 'package:chord/ui/app/selection.dart' as copy;
import 'package:chord/ui/app/window.dart';
import 'package:chord/ui/transcript/selection.dart';
import 'package:chord/ui/transcript/transcript.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import '../app/selection_window_test.dart';

const count = 3000;
const target = 1500;

/// Counts the entries the list resolves, as each slot a reveal shapes asks
/// for its entry's source.
class CountingSources extends TranscriptSources {
  CountingSources(super.namespace);
  int asked = 0;

  @override
  SelectionSource drawnEntryAt(
    model.Transcript transcript,
    int index, {
    required int width,
    bool expanded = false,
  }) {
    asked++;
    return super.drawnEntryAt(
      transcript,
      index,
      width: width,
      expanded: expanded,
    );
  }
}

void main() {
  for (final size in [const Size(120, 40), const Size(80, 24)]) {
    testWidgets('revealing a block far above the view asks for the entries '
        'near it, not every entry before it, '
        'at ${size.width}x${size.height}', (t) async {
      final transcript = model.Transcript(
        entries: appended([], [
          for (var i = 0; i < count; i++)
            model.AssistantEntry(
              't$i',
              TextRun.empty.plus(
                i == target
                    ? 'Reply $i.\n\n```\nneedle\n```'
                    : 'Reply $i.\n\n```\ncode $i\n```',
              ),
            ),
        ]),
      );
      final sources = CountingSources(Object())..retain(transcript.entries);
      final selection = SelectionController();
      final scroll = ScrollController(follow: Follow.bottom);
      addTearDown(selection.dispose);
      addTearDown(scroll.dispose);
      await t.pumpWidget(
        SelectionArea(
          controller: selection,
          selectionStyle: const Style(inverse: true),
          child: Transcript(
            transcript: transcript,
            controller: scroll,
            bindKeys: false,
            // A row before the entries: the list's index is not the entry's.
            intro: Text('intro row'),
            selectionSources: sources,
            selectionNamespace: sources.namespace,
          ),
        ),
        size: size,
      );
      expect(t.screen.text, isNot(contains('needle')));
      final block = sources
          .drawnEntryAt(transcript, target, width: size.width)
          .codeBlocks
          .single;
      expect(sources.indexOfCodeBlock(block.id), target);
      sources.asked = 0;
      expect(selection.revealCodeBlock(block.id), isTrue);
      expect(sources.asked, lessThanOrEqualTo(size.height * 2));
      await t.pump();
      expect(t.screen.text, contains('needle'));
      expect(selection.codeBlockGeometry(block.id)?.visibleRects, isNotEmpty);
    });

    testWidgets('the picker moves block by block through a long session and '
        'copies the block it shows at ${size.width}x${size.height}', (t) async {
      const replies = 600, ups = 40;
      final connection = selectionConnection([
        for (var i = 0; i < replies; i++)
          model.AssistantEntry(
            't$i',
            TextRun.empty.plus('Reply $i.\n\n```\ncode $i\n```'),
          ),
      ]);
      addTearDown(connection.close);
      final writes = <String>[];
      await t.pumpWidget(
        TranscriptWindow(
          launch: selectionLaunch,
          connection: connection,
          copyOnSelect: false,
          copy: (text, _) {
            writes.add(text);
            return const copy.CopyResult.sent();
          },
        ),
        size: size,
      );
      const picked = replies - 1 - ups;
      expect(t.screen.text, isNot(contains('code $picked\n')));
      await t.press('ctrl+x b');
      for (var i = 0; i < ups; i++) {
        await t.press('up');
      }
      expect(t.screen.text, contains('code $picked'));
      await t.press('down up');
      await t.press('c');
      expect(writes, ['code $picked']);
    });
  }
}
