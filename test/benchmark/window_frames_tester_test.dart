@Tags(['fake_agent'])
library;

import 'package:test/test.dart';

import '../../benchmark/window_frames.dart';
import '../fixtures/fake_harness.dart';

void main() {
  group('tester CHD-665 A2: resume metric completeness', () {
    test(
      'new resume figures coexist with both sizes and phase metrics',
      () async {
        final result = await measure(1);
        expect(result['turns'], 1);
        expect(result['recordLines'] as int, greaterThan(0));
        for (final name in [
          'firstFrameMs',
          'transcriptFrameMs',
          'toTranscriptFrameMs',
          'loadedMs',
          'rssAtTranscriptMb',
          'rssLoadedMb',
          'rssMb',
        ]) {
          final value = result[name]! as num;
          expect(value.isFinite, isTrue, reason: name);
          expect(value, greaterThan(0), reason: name);
        }
        final sizes = result['sizes']! as Map;
        expect(sizes.keys, unorderedEquals(['120x40', '80x24']));
        for (final phases in sizes.values.cast<Map>()) {
          expect(
            phases.keys,
            unorderedEquals([
              'wheelHandler',
              'frame',
              'dirtyWheelHandler',
              'keyToFrameIdle',
              'keyToFrameAfterWheel',
            ]),
          );
          for (final stats in phases.values.cast<Map>()) {
            final p50 = stats['p50']! as double;
            final p95 = stats['p95']! as double;
            final max = stats['max']! as double;
            expect(p50, greaterThanOrEqualTo(0));
            expect(p95, greaterThanOrEqualTo(p50));
            expect(max, greaterThanOrEqualTo(p95));
            expect(max.isFinite, isTrue);
          }
        }
      },
      skip: fakeAgentSkip,
      timeout: const Timeout(Duration(minutes: 3)),
    );
  });
}
