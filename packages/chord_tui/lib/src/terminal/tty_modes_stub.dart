/// The controlling terminal's attributes; never made where there is no tty,
/// on the web.
final class TtyModes {
  TtyModes._();
}

/// No terminal attributes to read on the web: always null.
TtyModes? saveTtyModes() => null;

/// No terminal to set raw on the web: always false.
bool makeTtyRaw(TtyModes from) => false;

/// No terminal to restore on the web: always false.
bool restoreTtyModes(TtyModes saved) => false;
