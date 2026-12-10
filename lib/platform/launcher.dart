/// The VM flags chord's launchers start the binary with, and the user's own
/// `DART_VM_OPTIONS` given back before chord starts anything (CHD-658, the
/// owner's Q461).
///
/// The npm shim and the Homebrew launcher save what the user had in
/// [launcherMarker] and set [dartVmOptions] to [launcherVmOptions]; the
/// binary reads its flags at startup, then [restoreLauncherEnvironment]
/// puts the user's value back and drops the marker, so agents, shells,
/// monitors, MCP servers and the editor see the environment the user had.
library;

import 'dart:io';

import 'process_libc_ffi.dart'
    if (dart.library.js_interop) 'process_libc_web.dart';

/// The variable the Dart VM reads its flags from, an AOT binary included.
const dartVmOptions = 'DART_VM_OPTIONS';

/// Where a launcher saves the user's [dartVmOptions]: [markerUnset] when
/// there was none, else [markerSet] and the value as it was.
const launcherMarker = 'CHORD_LAUNCHER_DART_VM_OPTIONS';

/// [launcherMarker]'s value when the user had no [dartVmOptions].
const markerUnset = 'unset';

/// [launcherMarker]'s prefix before the user's own [dartVmOptions].
const markerSet = 'set:';

/// The VM flags of a launched chord: a young heap of at most 16 MB per
/// semispace rather than 32, and the idle GC one second after chord goes
/// idle rather than 61 s (CHD-658; the values are the team's, measured in
/// docs/decisions.md).
const launcherVmFlags = [
  '--new_gen_semi_max_size=16',
  '--idle_timeout_micros=1000000',
];

/// [launcherVmFlags] as [dartVmOptions] holds them: separated by commas,
/// as the VM splits them; with spaces, it reads everything after the first
/// `=` as that flag's value and ignores it.
final launcherVmOptions = launcherVmFlags.join(',');

/// The changes that give back the environment a launcher saved, read
/// through [read]: each name to its value, or to null to unset it. Null
/// when no launcher started this process. A marker of no known form
/// unsets [dartVmOptions], as children must never carry chord's flags.
Map<String, String?>? launcherRestore(String? Function(String name) read) {
  final saved = read(launcherMarker);
  if (saved == null) return null;
  return {
    dartVmOptions: saved.startsWith(markerSet)
        ? saved.substring(markerSet.length)
        : null,
    launcherMarker: null,
  };
}

/// Gives back the user's [dartVmOptions] in this process's own environment,
/// which every child inherits. Called first in main, before anything reads
/// `Platform.environment`: Dart keeps the first copy it reads, and spawns
/// given an environment build on it. Throws if that copy was taken already.
void restoreLauncherEnvironment() {
  final changes = launcherRestore(libcGetenv);
  if (changes == null) return;
  for (final MapEntry(:key, :value) in changes.entries) {
    final errno = libcSetenv(key, value);
    if (errno != 0) {
      throw StateError('chord could not restore $key: ${strerror(errno)}');
    }
  }
  final seen = Platform.environment;
  for (final MapEntry(:key, :value) in changes.entries) {
    if (seen[key] != value) {
      throw StateError(
        'Platform.environment was read before the launcher environment '
        'was restored; $key would reach children as the launcher set it',
      );
    }
  }
}
