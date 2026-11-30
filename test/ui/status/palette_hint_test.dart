import 'package:chord/session/transcript/types.dart';
import 'package:chord/ui/status/status.dart';
import 'package:test/test.dart';

String text(StatusFacts facts, int width) {
  final view = statusLine(facts, width);
  return [
    view.left.map((p) => p.text).join(' '),
    view.right.map((p) => p.text).join(statusSeparator),
  ].where((s) => s.isNotEmpty).join('  ');
}

void main() {
  const both = 'ctrl+p for commands · ? for shortcuts';
  const short = 'ctrl+p for commands';
  const facts = StatusFacts(
    model: 'Fake Large with a 1M context window',
    effort: 'medium',
    usage: Usage(10000, 1000000),
    hint: both,
    shortHint: short,
  );

  test('both hints beside the whole facts where they fit', () {
    expect(
      text(facts, 120),
      '$both  Fake Large with a 1M context window · medium effort · '
      '1% context used',
    );
  });

  test('at 80 columns the palette hint alone, the facts shortened', () {
    expect(
      text(facts, 80),
      '$short  Fake Large with a 1M context window · medium · 1% used',
    );
  });

  test('without a short hint the hint is cut as before', () {
    const plain = StatusFacts(
      model: 'Fake Large with a 1M context window',
      effort: 'medium',
      usage: Usage(10000, 1000000),
      hint: '? for shortcuts',
    );
    expect(text(plain, 80), startsWith('? for shortcuts  '));
  });

  test('a wait keeps its whole words before both hints do', () {
    final waiting = StatusFacts(
      hint: both,
      shortHint: short,
      waits: betweenNotice('permission', 'ctrl+x a'),
    );
    final line = text(waiting, 80);
    expect(line, contains('permission asked between turns'));
    expect(line, endsWith(short));
    expect(text(waiting, 120), endsWith(both));
  });
}
