import 'dart:ffi';
import 'dart:io';
import 'dart:typed_data';

import 'package:ffi/ffi.dart';
import 'package:meta/meta.dart';

/// The controlling terminal's attributes as `tcgetattr` gave them, kept as
/// bytes so only [restoreTtyModes] reads them back.
final class TtyModes {
  TtyModes._(this._bytes);

  final Uint8List _bytes;
}

// Larger than either libc's `struct termios` (72 bytes on macOS, 60 with
// glibc and musl), so a layout we did not count still fits.
const _termiosBytes = 256;

/// Where the flags sit in `struct termios` and which bits `stty raw -echo`
/// changes, for the libc this process runs on.
final class _Layout {
  const _Layout({
    required this.flagBytes,
    required this.ccOffset,
    required this.vmin,
    required this.vtime,
    required this.openFlags,
    required this.setWhen,
    required this.raw,
    required this.pendin,
  });

  /// The width of `tcflag_t`: the four flag words start at 0 and follow
  /// each other.
  final int flagBytes;
  final int ccOffset;
  final int vmin;
  final int vtime;
  final int openFlags;

  /// `tcsetattr`'s `optional_actions`, as that platform's `stty` passes it.
  final int setWhen;

  /// The flags after raw, from the flags before.
  final void Function(_Flags) raw;

  /// The local flag XNU keeps set across `tcsetattr` (CTUI-40), or 0.
  final int pendin;
}

final class _Flags {
  _Flags(this.input, this.output, this.control, this.local);

  int input;
  int output;
  int control;
  int local;
}

// BSD `stty raw` is `cfmakeraw` with the character size forced to 8 bits;
// `-echo` adds nothing it has not cleared (Apple's file_cmds key.c, Libc
// termios.c).
final _darwin = _Layout(
  flagBytes: 8,
  ccOffset: 32,
  vmin: 16,
  vtime: 17,
  openFlags: 0x0002 | 0x1000000, // O_RDWR | O_CLOEXEC
  setWhen: 0, // TCSANOW
  raw: (f) {
    // IMAXBEL IXOFF INPCK BRKINT PARMRK ISTRIP INLCR IGNCR ICRNL IXON IGNPAR
    f.input &= ~0x27fe;
    f.input |= 0x1; // IGNBRK
    f.output &= ~0x1; // OPOST
    // ECHO ECHOE ECHOK ECHONL ICANON ISIG IEXTEN NOFLSH TOSTOP PENDIN
    f.local &= ~(0x59e | 0x400000 | 0x20000000 | 0x80000000);
    f.control &= ~(0x300 | 0x1000); // CSIZE PARENB
    f.control |= 0x300 | 0x800; // CS8 CREAD
  },
  pendin: 0x20000000,
);

// GNU coreutils `stty raw` clears every input flag, output processing,
// signals, canonical input and XCASE; `-echo` clears ECHO (stty.c).
final _linux = _Layout(
  flagBytes: 4,
  ccOffset: 17,
  vmin: 6,
  vtime: 5,
  openFlags: 0x2 | 0x80000, // O_RDWR | O_CLOEXEC
  setWhen: 1, // TCSADRAIN
  raw: (f) {
    f.input = 0;
    f.output &= ~0x1; // OPOST
    f.local &= ~(0x1 | 0x2 | 0x4 | 0x8); // ISIG ICANON XCASE ECHO
  },
  pendin: 0,
);

_Layout? get _layout => Platform.isMacOS
    ? _darwin
    : Platform.isLinux
    ? _linux
    : null;

typedef _OpenC = Int32 Function(Pointer<Utf8>, Int32);
typedef _Open = int Function(Pointer<Utf8>, int);
typedef _GetC = Int32 Function(Int32, Pointer<Uint8>);
typedef _Get = int Function(int, Pointer<Uint8>);
typedef _SetC = Int32 Function(Int32, Int32, Pointer<Uint8>);
typedef _Set = int Function(int, int, Pointer<Uint8>);

/// What tests change to reach the binding's failures; nothing else may.
@visibleForTesting
abstract final class TtyModesFaults {
  /// libc symbols looked up as if libc had none of that name.
  static Set<String> missing = {};

  /// The ioctl request the macOS settle makes; FIONREAD unless a test
  /// gives one the tty refuses.
  static int settleRequest = 0x4004667f;
}

DynamicLibrary _lookup(DynamicLibrary lib, String name) {
  if (TtyModesFaults.missing.contains(name)) {
    throw ArgumentError.value(name, 'name', 'is missing');
  }
  return lib;
}

// Every symbol is resolved when this is made, before any descriptor is
// opened, so a failed lookup can leave none open.
final class _Libc {
  _Libc() : this._(DynamicLibrary.process());

  _Libc._(DynamicLibrary lib)
    : open = _lookup(lib, 'open').lookupFunction<_OpenC, _Open>('open'),
      close = _lookup(
        lib,
        'close',
      ).lookupFunction<Int32 Function(Int32), int Function(int)>('close'),
      tcgetattr = _lookup(
        lib,
        'tcgetattr',
      ).lookupFunction<_GetC, _Get>('tcgetattr'),
      tcsetattr = _lookup(
        lib,
        'tcsetattr',
      ).lookupFunction<_SetC, _Set>('tcsetattr'),
      ioctl = _lookup(lib, 'ioctl')
          .lookupFunction<
            Int32 Function(Int32, Uint64, VarArgs<(Pointer<Int32>,)>),
            int Function(int, int, Pointer<Int32>)
          >('ioctl');

  final _Open open;
  final int Function(int) close;
  final _Get tcgetattr;
  final _Set tcsetattr;
  final int Function(int, int, Pointer<Int32>) ioctl;
}

_Libc? _libc;

/// Runs [body] on `/dev/tty` with a termios buffer, or gives null when there
/// is no layout for this platform, no controlling terminal, or libc fails.
T? _withTty<T extends Object>(
  T? Function(_Libc libc, _Layout layout, int fd, Pointer<Uint8> buffer) body,
) {
  final layout = _layout;
  if (layout == null) return null;
  try {
    final libc = TtyModesFaults.missing.isEmpty ? _libc ??= _Libc() : _Libc();
    return using((arena) {
      final fd = libc.open(
        '/dev/tty'.toNativeUtf8(allocator: arena),
        layout.openFlags,
      );
      if (fd < 0) return null;
      try {
        return body(libc, layout, fd, arena<Uint8>(_termiosBytes));
      } finally {
        libc.close(fd);
      }
    });
  } on Object {
    // A missing symbol or a failed lookup: the caller falls back.
    return null;
  }
}

int _flag(ByteData data, _Layout layout, int index) => layout.flagBytes == 8
    ? data.getUint64(index * 8, Endian.host)
    : data.getUint32(index * 4, Endian.host);

void _setFlag(ByteData data, _Layout layout, int index, int value) =>
    layout.flagBytes == 8
    ? data.setUint64(index * 8, value, Endian.host)
    : data.setUint32(index * 4, value & 0xffffffff, Endian.host);

/// The controlling terminal's attributes, to give to [restoreTtyModes]
/// later, or null when they cannot be read: no `/dev/tty`, or neither
/// macOS nor Linux.
TtyModes? saveTtyModes() => _withTty((libc, layout, fd, buffer) {
  if (libc.tcgetattr(fd, buffer) != 0) return null;
  return TtyModes._(Uint8List.fromList(buffer.asTypedList(_termiosBytes)));
});

/// Sets the controlling terminal raw as `stty raw -echo` does on this
/// platform, starting from [from]; false when that failed and nothing was
/// changed.
bool makeTtyRaw(TtyModes from) =>
    _withTty((libc, layout, fd, buffer) {
      final bytes = buffer.asTypedList(_termiosBytes)..setAll(0, from._bytes);
      final data = ByteData.sublistView(bytes);
      final flags = _Flags(
        _flag(data, layout, 0),
        _flag(data, layout, 1),
        _flag(data, layout, 2),
        _flag(data, layout, 3),
      );
      layout.raw(flags);
      _setFlag(data, layout, 0, flags.input);
      _setFlag(data, layout, 1, flags.output);
      _setFlag(data, layout, 2, flags.control);
      _setFlag(data, layout, 3, flags.local);
      bytes[layout.ccOffset + layout.vmin] = 1;
      bytes[layout.ccOffset + layout.vtime] = 0;
      return libc.tcsetattr(fd, layout.setWhen, buffer) == 0;
    }) ??
    false;

/// Gives the controlling terminal back the attributes [saved] held; false
/// when that failed, the attributes then not exactly as saved.
///
/// On macOS, when [saved] had PENDIN clear, it then asks the tty how much
/// input waits (`FIONREAD`): XNU sets PENDIN on the way back to canonical
/// input and keeps it through `tcsetattr`, and that ioctl clears it without
/// taking a byte (CTUI-40). That ioctl failing leaves PENDIN set: false.
bool restoreTtyModes(TtyModes saved) =>
    _withTty((libc, layout, fd, buffer) {
      buffer.asTypedList(_termiosBytes).setAll(0, saved._bytes);
      if (libc.tcsetattr(fd, layout.setWhen, buffer) != 0) return false;
      final local = _flag(ByteData.sublistView(saved._bytes), layout, 3);
      if (layout.pendin != 0 && local & layout.pendin == 0) {
        final settled = using(
          (arena) =>
              libc.ioctl(fd, TtyModesFaults.settleRequest, arena<Int32>()),
        );
        if (settled != 0) return false;
      }
      return true;
    }) ??
    false;
