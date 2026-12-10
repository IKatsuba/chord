// An exact-height list under an equal revision measures only the items a
// grown count adds, and draws what a fresh list of that count draws
// (CHD-657).
import 'package:chord_tui/chord_tui.dart';
import 'package:chord_tui/testing.dart';
import 'package:test/test.dart';

/// Heights with zero-height runs, so the links between rows are exercised.
int _height(int i) => i % 5 == 3 ? 0 : i % 3 + 1;

Widget _list(
  ScrollController scroll,
  int count,
  Object? revision,
  void Function() projected,
) => ListView.builder(
  controller: scroll,
  itemCount: count,
  itemExtentVersion: revision,
  itemExtentBuilder: (i, _) {
    projected();
    return _height(i);
  },
  itemBuilder: (_, i) => Column(
    children: [for (var r = 0; r < _height(i); r++) Text('item $i row $r')],
  ),
);

/// The screen a fresh list of [count] items draws, following the bottom.
Future<String> _fresh(int count, Size size) async {
  final t = WidgetTester();
  final scroll = ScrollController(follow: Follow.bottom);
  await t.pumpWidget(_list(scroll, count, 0, () {}), size: size);
  final text = t.screen.text;
  t.dispose();
  scroll.dispose();
  return text;
}

void main() {
  const size = Size(40, 12);

  testWidgets('a grown count under an equal revision measures only the new '
      'items', (t) async {
    final scroll = ScrollController(follow: Follow.bottom);
    var count = 10000, projections = 0;
    final rebuild = ValueNotifier(0);
    await t.pumpWidget(
      ListenableBuilder(
        listenable: rebuild,
        builder: (_) => _list(scroll, count, 'stable', () => projections++),
      ),
      size: size,
    );
    expect(projections, 10000);
    for (final added in [1, 1, 4, 3]) {
      projections = 0;
      count += added;
      rebuild.value++;
      await t.pump();
      expect(projections, added, reason: 'appending $added at $count');
      expect(t.screen.text, await _fresh(count, size));
      var rows = 0;
      for (var i = 0; i < count; i++) {
        rows += _height(i);
      }
      expect(scroll.contentRows, rows);
    }
    t.dispose();
    rebuild.dispose();
    scroll.dispose();
  });

  testWidgets('a smaller count, a new revision or a new width measures '
      'every item', (t) async {
    final scroll = ScrollController(follow: Follow.bottom);
    var count = 300, projections = 0;
    Object revision = 0;
    final rebuild = ValueNotifier(0);
    await t.pumpWidget(
      ListenableBuilder(
        listenable: rebuild,
        builder: (_) => _list(scroll, count, revision, () => projections++),
      ),
      size: size,
    );
    projections = 0;
    count = 290;
    rebuild.value++;
    await t.pump();
    expect(projections, 290);
    expect(t.screen.text, await _fresh(count, size));
    projections = 0;
    count = 295;
    revision = 1;
    rebuild.value++;
    await t.pump();
    expect(projections, 295);
    expect(t.screen.text, await _fresh(count, size));
    projections = 0;
    await t.resize(const Size(30, 12));
    expect(projections, 295);
    projections = 0;
    count = 297;
    rebuild.value++;
    await t.pump();
    expect(projections, 2);
    t.dispose();
    rebuild.dispose();
    scroll.dispose();
  });

  testWidgets('a null revision still measures every item on rebuild', (
    t,
  ) async {
    final scroll = ScrollController(follow: Follow.bottom);
    var count = 200, projections = 0;
    final rebuild = ValueNotifier(0);
    await t.pumpWidget(
      ListenableBuilder(
        listenable: rebuild,
        builder: (_) => _list(scroll, count, null, () => projections++),
      ),
      size: size,
    );
    projections = 0;
    count = 201;
    rebuild.value++;
    await t.pump();
    expect(projections, 201);
    t.dispose();
    rebuild.dispose();
    scroll.dispose();
  });
}
