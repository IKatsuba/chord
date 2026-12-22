import 'package:chord/session/prices.dart';
import 'package:clock/clock.dart';
import 'package:test/test.dart';

void main() {
  group('tester: Sonnet 5.6 full-window pricing', () {
    for (final (input, expected) in [
      (200000, 0.41),
      (200001, 0.410002),
      (1000000, 2.01),
    ]) {
      test('input and output rates stay flat at $input input tokens', () {
        withClock(Clock.fixed(DateTime.utc(2026, 12, 22)), () {
          expect(
            turnCost('claude-sonnet-5-6', {
              'inputTokens': input,
              'outputTokens': 1000,
            }),
            closeTo(expected, 1e-12),
          );
        });
      });
    }

    test('aliases retain context and separate cache rates', () {
      withClock(Clock.fixed(DateTime.utc(2026, 12, 22)), () {
        for (final model in [
          'claude-sonnet-5-6',
          'claude-sonnet-5-6[1m]',
          'claude-sonnet-5-6-20261222',
        ]) {
          for (final tokens in [
            {
              'inputTokens': 100000,
              'outputTokens': 1000,
              'cachedReadTokens': 10000,
              'cachedWriteTokens': 2000,
              'totalTokens': 101000,
            },
            {
              'inputTokens': 88000,
              'outputTokens': 1000,
              'cachedReadTokens': 10000,
              'cachedWriteTokens': 2000,
            },
          ]) {
            // $2 input, $10 output, $0.10 cache read and $2.50 cache write.
            expect(
              turnCost(model, tokens),
              closeTo(0.192, 1e-12),
              reason: model,
            );
          }
          expect(contextWindow(model), 1000000, reason: model);
          expect(turnCost(model, const {}), 0, reason: model);
        }
      });
    });
  });

  group('tester: refreshed model pricing boundaries', () {
    for (final (input, expected) in [(272000, 2.144), (272001, 4.268016)]) {
      test('Astra cache and output rates at $input input tokens', () {
        withClock(Clock.fixed(DateTime.utc(2026, 12, 22)), () {
          final inclusive = {
            'inputTokens': input,
            'outputTokens': 1000,
            'cachedReadTokens': 10000,
            'cachedWriteTokens': 2000,
            'totalTokens': input + 1000,
          };
          final separate = {
            'inputTokens': input - 12000,
            'outputTokens': 1000,
            'cachedReadTokens': 10000,
            'cachedWriteTokens': 2000,
          };
          for (final tokens in [inclusive, separate]) {
            expect(turnCost('gpt-6.3-astra', tokens), closeTo(expected, 1e-12));
          }
        });
      });
    }

    test('new model aliases retain costs and context windows', () {
      withClock(Clock.fixed(DateTime.utc(2026, 12, 22)), () {
        const tokens = {'inputTokens': 100000, 'outputTokens': 10000};
        for (final name in [
          'gpt-6.3-astra/persistent',
          'gpt-6.3-astra-20261222',
          'gpt-6.3-astra-2026-12-22',
          'openai/gpt-6.3-astra',
        ]) {
          expect(turnCost(name, tokens), closeTo(1.2, 1e-12), reason: name);
          expect(contextWindow(name), 1050000, reason: name);
        }
        for (final name in [
          'claude-opus-5-6[1m]',
          'claude-opus-5-6-20261222',
        ]) {
          expect(turnCost(name, tokens), closeTo(0.6, 1e-12), reason: name);
          expect(contextWindow(name), 1000000, reason: name);
        }
      });
    });

    test('Opus cache reads and writes have their own rates', () {
      withClock(Clock.fixed(DateTime.utc(2026, 12, 22)), () {
        expect(
          turnCost('claude-opus-5-6', {
            'inputTokens': 100000,
            'outputTokens': 1000,
            'cachedReadTokens': 10000,
            'cachedWriteTokens': 2000,
            'totalTokens': 101000,
          }),
          closeTo(0.384, 1e-12),
        );
        for (final model in ['gpt-6.3-astra', 'claude-opus-5-6']) {
          expect(turnCost(model, const {}), 0);
        }
      });
    });
  });
}
