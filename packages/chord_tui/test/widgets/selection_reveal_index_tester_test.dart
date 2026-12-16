import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

const _count = 180;
const _target = 83;
const _prefix = 3;
const _payload = '界👩‍💻e\u0301\u001b[31m needle \u001b[0m界👩‍💻e\u0301';

List<SelectionSource> _sources(String owner) => [
  for (var i = 0; i < _count; i++)
    SelectionSource.group(
      id: (owner, i),
      revision: 0,
      children: [
        SelectionSourceChild(
          source: SelectionSource.markdown(
            id: (owner, i, 'leaf'),
            revision: 0,
            text: i == _target
                ? 'before\n\n```text\n$_payload\n```'
                : '```text\n$owner item $i\n```',
          ),
        ),
      ],
    ),
];

Widget _list(
  List<SelectionSource> sources,
  ScrollController scroll, {
  required int? Function(CodeBlockId)? hint,
  required void Function(int) resolve,
}) => ListView.builder(
  controller: scroll,
  itemCount: sources.length + _prefix,
  selectionDelegate: SelectionChildDelegate(
    itemCount: sources.length + _prefix,
    idAt: (i) =>
        i < _prefix ? ('prefix', sources.first.id, i) : sources[i - _prefix].id,
    indexOfId: (id) {
      for (var i = 0; i < _prefix; i++) {
        if (id == ('prefix', sources.first.id, i)) return i;
      }
      final index = sources.indexWhere((source) => source.id == id);
      return index < 0 ? null : index + _prefix;
    },
    sourceAt: (i) {
      resolve(i);
      return i < _prefix
          ? SelectionSource.text(
              id: ('prefix', sources.first.id, i),
              revision: 0,
              text: TextSpan('prefix $i'),
            )
          : sources[i - _prefix];
    },
    indexOfCodeBlock: hint,
  ),
  itemVersion: (_) => 0,
  itemBuilder: (_, i) => i < _prefix
      ? Text('prefix $i')
      : Markdown.fromSelectionSource(sources[i - _prefix].children.single),
);

void main() {
  group('tester CHD-667: indexed reveal boundaries', () {
    for (final size in const [Size(120, 40), Size(80, 24)]) {
      for (final answer in ['exact', 'entry index', 'null', 'negative']) {
        testWidgets(
          '$answer hint uses logical prefix index and matches fallback placement at $size',
          (t) async {
            final sources = _sources('one');
            final selection = SelectionController();
            final scroll = ScrollController(follow: Follow.bottom);
            addTearDown(selection.dispose);
            addTearDown(scroll.dispose);
            final resolved = <int>[];
            int? hint(CodeBlockId _) => switch (answer) {
              'exact' => _target + _prefix,
              'entry index' => _target,
              'negative' => -1,
              _ => null,
            };
            await t.pumpWidget(
              SelectionArea(
                controller: selection,
                selectionStyle: Style.inverse,
                child: _list(
                  sources,
                  scroll,
                  hint: hint,
                  resolve: resolved.add,
                ),
              ),
              size: size,
            );
            final id = sources[_target].codeBlocks.single.id;
            resolved.clear();
            final passes = t.inputLayoutPasses;
            expect(selection.revealCodeBlock(id), isTrue);
            expect(t.inputLayoutPasses - passes, lessThanOrEqualTo(2));
            if (answer == 'exact') {
              expect(resolved, isNot(contains(_prefix + 10)));
            } else {
              expect(resolved, contains(_prefix + 10));
            }
            await t.pump();
            expect(selection.codeBlockGeometry(id)!.bounds.top, 0);
            expect(selection.codeBlockGeometry(id)!.visibleRects, isNotEmpty);
            expect(t.screen, shows('needle'));
            await t.resize(
              size.width == 120 ? const Size(80, 24) : const Size(120, 40),
            );
            expect(selection.revealCodeBlock(id), isTrue);
            await t.pump();
            expect(selection.codeBlockGeometry(id)!.visibleRects, isNotEmpty);
            expect(t.screen, shows('needle'));
            for (final tiny in const [Size(0, 0), Size(1, 1)]) {
              await t.resize(tiny);
              selection.revealCodeBlock(id);
              await t.pump();
            }
            await t.resize(size);
            expect(selection.revealCodeBlock(id), isTrue);
            await t.pump();
            expect(selection.codeBlockGeometry(id)!.visibleRects, isNotEmpty);
            await t.pumpWidget(Text('removed'));
            expect(selection.revealCodeBlock(id), isFalse);
          },
        );
      }

      testWidgets(
        'a wrong hint in one viewport cannot hide the target in another at $size',
        (t) async {
          final first = _sources('first');
          final second = _sources('second');
          final selection = SelectionController();
          final left = ScrollController(follow: Follow.bottom);
          final right = ScrollController(follow: Follow.bottom);
          addTearDown(selection.dispose);
          addTearDown(left.dispose);
          addTearDown(right.dispose);
          var firstCalls = 0;
          var secondCalls = 0;
          await t.pumpWidget(
            SelectionArea(
              controller: selection,
              selectionStyle: Style.inverse,
              child: Row(
                children: [
                  Expanded(
                    child: _list(
                      first,
                      left,
                      hint: (_) {
                        firstCalls++;
                        return _target + _prefix;
                      },
                      resolve: (_) {},
                    ),
                  ),
                  Expanded(
                    child: _list(
                      second,
                      right,
                      hint: (_) {
                        secondCalls++;
                        return _target + _prefix;
                      },
                      resolve: (_) {},
                    ),
                  ),
                ],
              ),
            ),
            size: size,
          );
          final id = second[_target].codeBlocks.single.id;
          final leftBefore = left.offset;
          expect(selection.revealCodeBlock(id), isTrue);
          await t.pump();
          expect(firstCalls, 1);
          expect(secondCalls, 1);
          expect(left.offset, leftBefore);
          expect(selection.codeBlockGeometry(id)!.visibleRects, isNotEmpty);
          expect(selection.codeBlockGeometry(id)!.bounds.left, greaterThan(0));
        },
      );
    }
  });
}
