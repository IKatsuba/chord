import 'package:chord_tui/chord_tui.dart';
import 'package:test/test.dart';

import '../../benchmark/list_view.dart';

void main() {
  for (final size in [const Size(120, 40), const Size(80, 24)]) {
    test('the lazy run measures only near the view at $size', () {
      final view = size.height.toInt();
      // The view and a page on each side, in entries of at least two rows.
      final bound = (view + 2 * (view - 2)) ~/ 2 + 2;
      final run = lazyFrames(entries: 5000, size: size, scrollFrames: 40);
      expect(run.entries, 5000);
      expect(run.estimated, isTrue);
      for (final f in [run.first, run.home, run.end]) {
        expect(f.measured, inInclusiveRange(1, bound));
      }
      expect(run.scrollUp, hasLength(40));
      // Three rows a frame stay inside the margin most frames; what the
      // margin uncovers is measured as it goes.
      expect(
        run.scrollUp.map((f) => f.measured).reduce((a, b) => a + b),
        greaterThan(0),
      );
      for (final f in run.scrollUp) {
        expect(f.measured, lessThanOrEqualTo(bound));
      }
    });
  }
}
