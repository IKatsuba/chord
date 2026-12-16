import 'package:chord/session/transcript/entries.dart';
import 'package:chord/session/transcript/text_run.dart';
import 'package:chord/session/transcript/types.dart' as model;
import 'package:chord/ui/transcript/selection.dart';
import 'package:chord/ui/transcript/transcript.dart';
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

import 'code_reveal_index_test.dart' show CountingSources;

model.AssistantEntry _reply(String turn, String text) =>
    model.AssistantEntry(turn, TextRun.empty.plus('```text\n$text\n```'));

void main() {
  group('tester CHD-667: code reveal identity and list offsets', () {
    test(
      'nested source identities resolve without shaping or accepting a foreign namespace',
      () {
        final entry = _reply('turn', '界👩‍💻e\u0301');
        final own = TranscriptSources(Object())..retain([entry]);
        final foreign = TranscriptSources(Object())..retain([entry]);
        final root = own.id(entry);
        final block = SelectionSource.markdown(
          id: (((root, 'outer'), 'inner'), 'body'),
          revision: 0,
          text: '```\nneedle\n```',
        ).codeBlocks.single;
        expect(own.idOfCodeBlock(block.id), root);
        expect(own.indexOfCodeBlock(block.id), 0);
        expect(foreign.idOfCodeBlock(block.id), isNull);
        expect(foreign.indexOfCodeBlock(block.id), isNull);
        expect(own.cachedEntryCount, 0);
        expect(foreign.cachedEntryCount, 0);
        final unrelated = SelectionSource.markdown(
          id: ('other', 'body'),
          revision: 0,
          text: '```\nother\n```',
        ).codeBlocks.single;
        expect(own.idOfCodeBlock(unrelated.id), isNull);
      },
    );

    test(
      'entry root identity survives reorder and changes of same-slot revision',
      () {
        final entries = appended([], [
          _reply('first', 'old'),
          _reply('second', 'second'),
        ]);
        final first = entries[0];
        final second = entries[1];
        final store = TranscriptSources(Object())..retain(entries);
        final block = store
            .drawnEntryAt(model.Transcript(entries: entries), 0, width: 80)
            .codeBlocks
            .single;
        final root = store.id(first);
        store.retain([second, first]);
        expect(store.idOfCodeBlock(block.id), root);
        expect(store.indexOfCodeBlock(block.id), 1);
        final replaced = replacedAt([second, first], 1, _reply('first', 'new'));
        store.retain(replaced);
        expect(store.idOfCodeBlock(block.id), store.id(replaced[1]));
        expect(store.indexOfCodeBlock(block.id), 1);
        store.retain([second]);
        expect(store.indexOfCodeBlock(block.id), isNull);
        expect(store.cachedEntryCount, 0);
      },
    );

    for (final size in const [Size(120, 40), Size(80, 24)]) {
      testWidgets(
        'header and intro changes, reorder and removal retain correct reveal at $size',
        (t) async {
          final originals = appended([], [
            for (var i = 0; i < 300; i++)
              _reply('t$i', 'code $i 界👩‍💻e\u0301'),
          ]);
          var entries = originals;
          var header = false;
          var intro = false;
          final changed = ValueNotifier(0);
          final store = CountingSources(Object())..retain(entries);
          final selection = SelectionController();
          final scroll = ScrollController(follow: Follow.bottom);
          final headerSource = SelectionSource.text(
            id: 'header',
            revision: 0,
            text: const TextSpan('header row'),
          );
          addTearDown(changed.dispose);
          addTearDown(selection.dispose);
          addTearDown(scroll.dispose);
          await t.pumpWidget(
            ListenableBuilder(
              listenable: changed,
              builder: (_) => SelectionArea(
                controller: selection,
                selectionStyle: Style.inverse,
                child: Transcript(
                  transcript: model.Transcript(entries: entries),
                  controller: scroll,
                  bindKeys: false,
                  header: header
                      ? Text.fromSelectionSource(headerSource)
                      : null,
                  headerSelectionSource: header ? headerSource : null,
                  intro: intro ? Text('intro row') : null,
                  selectionSources: store,
                  selectionNamespace: store.namespace,
                ),
              ),
            ),
            size: size,
          );
          final block = store
              .drawnEntryAt(
                model.Transcript(entries: entries),
                150,
                width: size.width,
              )
              .codeBlocks
              .single;
          for (final prefix in [
            (false, false),
            (true, false),
            (false, true),
            (true, true),
          ]) {
            (header, intro) = prefix;
            changed.value++;
            scroll.toBottom();
            await t.pump();
            store.asked = 0;
            final passes = t.inputLayoutPasses;
            expect(selection.revealCodeBlock(block.id), isTrue);
            expect(t.inputLayoutPasses - passes, lessThanOrEqualTo(2));
            expect(store.asked, lessThanOrEqualTo(size.height * 2));
            await t.pump();
            expect(
              selection.codeBlockGeometry(block.id)!.visibleRects,
              isNotEmpty,
            );
            expect(t.screen, shows('code 150'));
          }
          entries = [
            ...originals.take(30),
            originals[150],
            ...originals.skip(30).take(120),
            ...originals.skip(151),
          ];
          changed.value++;
          scroll.toBottom();
          await t.pump();
          expect(store.indexOfCodeBlock(block.id), 30);
          expect(selection.revealCodeBlock(block.id), isTrue);
          await t.pump();
          expect(t.screen, shows('code 150'));
          await t.resize(const Size(19, 12));
          expect(selection.revealCodeBlock(block.id), isTrue);
          await t.pump();
          expect(
            selection.codeBlockGeometry(block.id)!.visibleRects,
            isNotEmpty,
          );
          entries = [
            for (final entry in entries)
              if (entry.identity != originals[150].identity) entry,
          ];
          changed.value++;
          await t.pump();
          expect(store.indexOfCodeBlock(block.id), isNull);
          expect(selection.revealCodeBlock(block.id), isFalse);
        },
      );
    }
  });
}
