// Sources made for items the list only measures out of sight are not kept;
// those of drawn items are, so their ids hold across scrolling (CHD-665).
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

const sizes = [Size(120, 40), Size(80, 24)];
const count = 200;

List<model.Entry> replies() => [
  for (var i = 0; i < count; i++)
    model.AssistantEntry(
      't$i',
      TextRun.empty.plus('Reply $i words.\n\n```\ncode $i\n```'),
    ),
];

void main() {
  for (final size in sizes) {
    group('at ${size.width}x${size.height}', () {
      late model.Transcript transcript;
      late TranscriptSources sources;
      late ScrollController controller;

      Future<void> pump(WidgetTester t) async {
        transcript = model.Transcript(entries: appended([], replies()));
        sources = TranscriptSources(Object())..retain(transcript.entries);
        controller = ScrollController();
        addTearDown(controller.dispose);
        await t.pumpWidget(
          Transcript(
            transcript: transcript,
            controller: controller,
            bindKeys: false,
            selectionSources: sources,
            selectionNamespace: sources.namespace,
          ),
          size: size,
        );
      }

      testWidgets('the first layout keeps sources of drawn items only', (
        t,
      ) async {
        await pump(t);
        expect(t.screen.text, contains('Reply 0 words.'));
        // Every item was measured; only those in sight keep a source.
        expect(sources.cachedEntryCount, greaterThan(0));
        expect(sources.cachedEntryCount, lessThanOrEqualTo(size.height));
      });

      testWidgets('a drawn item scrolled away and back keeps its code ids', (
        t,
      ) async {
        await pump(t);
        final drawn = sources.drawnEntryAt(transcript, 0, width: size.width);
        final id = drawn.codeBlocks.single.id;
        controller.jumpTo(count * 4);
        await t.pump();
        expect(t.screen.text, isNot(contains('Reply 0 words.')));
        controller.jumpTo(0);
        await t.pump();
        expect(t.screen.text, contains('Reply 0 words.'));
        final again = sources.drawnEntryAt(transcript, 0, width: size.width);
        expect(again, same(drawn));
        expect(again.codeBlocks.single.id, id);
        expect(sources.ownsCodeBlock(id, transcript.entries[0]), isTrue);
      });

      testWidgets('a held selection copies after scrolling away and back', (
        t,
      ) async {
        final connection = selectionConnection(replies());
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
        final last = count - 1;
        await select(t, 'Reply $last words.');
        for (var i = 0; i < 6; i++) {
          await t.press('pageup');
        }
        expect(t.screen.text, isNot(contains('Reply $last words.')));
        for (var i = 0; i < 6; i++) {
          await t.press('pagedown');
        }
        expect(t.screen.text, contains('Reply $last words.'));
        await t.press('ctrl+shift+c');
        expect(writes, ['Reply $last words.']);
      });
    });
  }
}
