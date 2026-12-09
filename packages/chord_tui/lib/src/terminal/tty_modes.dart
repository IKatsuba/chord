import 'tty_modes_stub.dart' if (dart.library.ffi) 'tty_modes_ffi.dart' as libc;

export 'tty_modes_stub.dart'
    if (dart.library.ffi) 'tty_modes_ffi.dart'
    show TtyModes;

/// The libc steps [StdioTerminal] takes raw mode with, before its `stty`
/// and Dart fallbacks; a test puts failing steps in their place to reach
/// those fallbacks.
final class TtyModesBinding {
  /// Steps that are libc's, or the ones given.
  const TtyModesBinding({
    this.save = libc.saveTtyModes,
    this.makeRaw = libc.makeTtyRaw,
    this.restore = libc.restoreTtyModes,
  });

  /// Reads the controlling terminal's attributes, or null.
  final libc.TtyModes? Function() save;

  /// Sets the terminal raw from saved attributes; false when it did not.
  final bool Function(libc.TtyModes) makeRaw;

  /// Gives the terminal saved attributes back; false when it did not.
  final bool Function(libc.TtyModes) restore;
}

/// The steps every [StdioTerminal] uses; not exported, for tests only to
/// replace.
TtyModesBinding ttyModesBinding = const TtyModesBinding();
