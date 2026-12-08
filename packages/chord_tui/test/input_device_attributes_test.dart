import 'package:chord_tui/chord_tui.dart';
import 'package:test/test.dart';

List<String> _parse(InputParser parser, String wire) => [
  for (final event in parser.feed(wire)) '$event',
];

void main() {
  test('a whole DA1 reply is its attributes, never a key', () {
    final event = InputParser().feed('\x1b[?1;2c').single;
    expect(event, isA<DeviceAttributesEvent>());
    expect((event as DeviceAttributesEvent).attributes, [1, 2]);
    expect(_parse(InputParser(), '\x1b[?62;4;22c'), [
      'DeviceAttributesEvent(62;4;22)',
    ]);
    expect(_parse(InputParser(), '\x1b[?6c'), ['DeviceAttributesEvent(6)']);
  });

  test('a DA1 reply split across reads, between keys, at every split', () {
    const wire = 'a\x1b]11;rgb:1e1e/1e1e/1e1e\x07\x1b[?0u\x1b[?1;2cb';
    const expected = [
      'KeyEvent(a)',
      'OscEvent(11, rgb:1e1e/1e1e/1e1e)',
      'KeyboardProtocolEvent(0)',
      'DeviceAttributesEvent(1;2)',
      'KeyEvent(b)',
    ];
    for (var split = 0; split <= wire.length; split++) {
      final parser = InputParser();
      expect(
        [
          ..._parse(parser, wire.substring(0, split)),
          ..._parse(parser, wire.substring(split)),
        ],
        expected,
        reason: 'split at $split',
      );
    }
  });

  test('a DA1 reply inside a paste stays pasted text', () {
    final pasted = InputParser().feed('\x1b[200~\x1b[?1;2c\x1b[201~').single;
    expect((pasted as PasteEvent).text, '\x1b[?1;2c');
  });

  test('lone and malformed c sequences are dropped, as before DA1', () {
    for (final control in [
      '\x1b[c',
      '\x1b[0c',
      '\x1b[?c',
      '\x1b[?;c',
      '\x1b[?1;c',
      '\x1b[?;1c',
      '\x1b[?1;;2c',
      '\x1b[?1:2c',
      '\x1b[?1234567890c',
      '\x1b[>1;2c',
      '\x1b[=1c',
    ]) {
      final parser = InputParser();
      expect(_parse(parser, 'a${control}b'), [
        'KeyEvent(a)',
        'KeyEvent(b)',
      ], reason: control.replaceAll('\x1b', 'ESC'));
    }
  });
}
