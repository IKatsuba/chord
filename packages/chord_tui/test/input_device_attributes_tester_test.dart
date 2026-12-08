import 'package:chord_tui/chord_tui.dart';
import 'package:test/test.dart';

void main() {
  group('tester: DA1 stream boundaries', () {
    test('bytewise replies retain zero and the largest numeric fields', () {
      final parser = InputParser();
      final events = <InputEvent>[];
      for (final byte in '\x1b[?0;000000001;999999999c'.codeUnits) {
        events.addAll(parser.feed(String.fromCharCode(byte)));
      }
      expect((events.single as DeviceAttributesEvent).attributes, [
        0,
        1,
        999999999,
      ]);
      expect(parser.hasPending, isFalse);
      expect(parser.flush(), isEmpty);
    });

    test('expired reply tails never turn into typed keys', () {
      for (final prefix in ['\x1b[?', '\x1b[?62;', '\x1b[?62;4']) {
        final parser = InputParser();
        expect(parser.feed(prefix), isEmpty);
        expect(parser.hasPendingCsi, isTrue);
        expect(parser.flush(), isEmpty);
        expect(parser.hasPending, isFalse);
        expect(parser.feed('22c\x1b[A').map((e) => '$e'), ['KeyEvent(up)']);
      }
    });

    test('reset abandons a fragment before the next owner receives input', () {
      final parser = InputParser();
      parser.feed('\x1b[?62;');
      parser.reset();
      expect(parser.hasPending, isFalse);
      final events = parser.feed('x\x1b[?6c');
      expect((events.first as KeyEvent).char, 'x');
      expect((events.last as DeviceAttributesEvent).attributes, [6]);
    });

    test('oversized replies recover at their terminator or a fresh escape', () {
      final oversized = '\x1b[?${List.filled(2000, '1;').join()}';
      for (final suffix in ['2c\x1b[?6c', '\x1b[?6c']) {
        final parser = InputParser();
        expect(parser.feed(oversized), isEmpty);
        final events = parser.feed(suffix);
        expect((events.single as DeviceAttributesEvent).attributes, [6]);
        expect(parser.hasPending, isFalse);
      }
    });

    test(
      'a thousand replies preserve adjacent Unicode, controls and paste',
      () {
        final parser = InputParser();
        final replies = List.filled(1000, '\x1b[?1;2c').join();
        final events = parser.feed(
          '界👩‍💻e\u0301$replies\x1b[200~\x1b[?6c界👩‍💻e\u0301'
          '\x1b[201~\x1b[A\r\x03',
        );
        expect(events.whereType<DeviceAttributesEvent>(), hasLength(1000));
        expect(events.whereType<KeyEvent>().map((e) => e.key), [
          '界',
          '👩',
          '\u200d',
          '💻',
          'e',
          '\u0301',
          'up',
          'enter',
          'c',
        ]);
        expect((events.last as KeyEvent).ctrl, isTrue);
        expect(
          events.whereType<PasteEvent>().single.text,
          '\x1b[?6c界👩‍💻e\u0301',
        );
        expect(parser.hasPending, isFalse);
      },
    );
  });
}
