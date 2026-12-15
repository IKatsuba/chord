// The resume figures window_frames reports: present, in order, and taken
// from the frame that drew the resumed past (CHD-665).
@Tags(['fake_agent'])
library;

import 'package:test/test.dart';

import '../../benchmark/window_frames.dart';
import '../fixtures/fake_harness.dart';

void main() {
  test(
    'a resume reports its transcript frame, the time to it and the '
    'memory after it',
    () async {
      final result = await measure(3);
      expect(result['entries']! as int, greaterThan(0));
      final toTranscript = result['toTranscriptFrameMs']! as double;
      final frame = result['transcriptFrameMs']! as double;
      // The frame is part of the time to it, and loading goes on after it.
      expect(frame, greaterThan(0));
      expect(toTranscript, greaterThanOrEqualTo(frame));
      expect(result['loadedMs']! as int, greaterThanOrEqualTo(toTranscript));
      expect(result['rssAtTranscriptMb'], isA<int>());
      expect(result['rssLoadedMb'], isA<int>());
      expect(result['rssAtTranscriptMb']! as int, greaterThan(0));
    },
    skip: fakeAgentSkip,
    timeout: const Timeout(Duration(minutes: 3)),
  );

  test(
    'a long resume reports keys after it, idle, Home, End and scrolling '
    'through unmeasured history (CHD-666)',
    () async {
      final result = await measure(12);
      expect(result['entries']! as int, greaterThan(100));
      final keys = result['startupKeyToFrame']! as Map<String, double>;
      expect(keys.keys, ['p50', 'p95', 'max']);
      expect(keys['p50']!, greaterThan(0));
      // Nothing is measured while nothing moves.
      expect(result['idleMeasured'], 0);
      expect(result['homeKeyToFrameMs']! as double, greaterThan(0));
      expect(result['endKeyToFrameMs']! as double, greaterThan(0));
      expect(result['homeMeasured']! as int, greaterThan(0));
      final scroll = result['unmeasuredScroll']! as Map<String, double>;
      expect(scroll['max']!, greaterThanOrEqualTo(scroll['p50']!));
      expect(result['unmeasuredScrollCapacityFps']! as double, greaterThan(0));
      expect(result['unmeasuredScrollMeasured']! as int, greaterThan(0));
      // Most of the history is never measured.
      expect(result['stillUnmeasured']! as int, greaterThan(0));
    },
    skip: fakeAgentSkip,
    timeout: const Timeout(Duration(minutes: 3)),
  );
}
