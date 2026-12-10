/// libc's kill, errno and strerror through dart:ffi, for the native build;
/// process_libc_web.dart stands in under Wasm.
library;

import 'dart:convert';
import 'dart:ffi';
import 'dart:io';

final _libc = DynamicLibrary.process();

final _killFn = _libc
    .lookupFunction<Int32 Function(Int32, Int32), int Function(int, int)>(
      'kill',
    );

final _errnoLocation = _libc
    .lookupFunction<Pointer<Int32> Function(), Pointer<Int32> Function()>(
      Platform.isMacOS ? '__error' : '__errno_location',
    );

final _strerror = _libc
    .lookupFunction<
      Pointer<Uint8> Function(Int32),
      Pointer<Uint8> Function(int)
    >('strerror');

/// `kill(2)`: 0, or the errno it failed with. A failure is never 0,
/// whatever errno reads by then.
int libcKill(int pid, int signal) {
  if (_killFn(pid, signal) == 0) return 0;
  final errno = _errnoLocation().value;
  return errno == 0 ? -1 : errno;
}

/// libc's words for [errno], as `No such file or directory`.
String strerror(int errno) {
  final text = _strerror(errno);
  var length = 0;
  while (text[length] != 0) {
    length++;
  }
  return utf8.decode(text.asTypedList(length));
}

final _setenv = _libc
    .lookupFunction<
      Int32 Function(Pointer<Uint8>, Pointer<Uint8>, Int32),
      int Function(Pointer<Uint8>, Pointer<Uint8>, int)
    >('setenv');

final _unsetenv = _libc
    .lookupFunction<
      Int32 Function(Pointer<Uint8>),
      int Function(Pointer<Uint8>)
    >('unsetenv');

final _malloc = _libc
    .lookupFunction<Pointer<Void> Function(Size), Pointer<Void> Function(int)>(
      'malloc',
    );

final _free = _libc
    .lookupFunction<Void Function(Pointer<Void>), void Function(Pointer<Void>)>(
      'free',
    );

/// `setenv(3)` of [name] to [value], or `unsetenv(3)` for a null [value]:
/// the process's own environment, which children inherit. 0, or the errno.
int libcSetenv(String name, String? value) {
  final cName = _cString(name);
  Pointer<Uint8>? cValue;
  try {
    // Inside the try: a failed second allocation still frees the first.
    if (value != null) cValue = _cString(value);
    final failed = cValue == null
        ? _unsetenv(cName) != 0
        : _setenv(cName, cValue, 1) != 0;
    if (!failed) return 0;
    final errno = _errnoLocation().value;
    return errno == 0 ? -1 : errno;
  } finally {
    _free(cName.cast());
    if (cValue != null) _free(cValue.cast());
  }
}

Pointer<Uint8> _cString(String text) {
  final bytes = utf8.encode(text);
  final buffer = _malloc(bytes.length + 1).cast<Uint8>();
  if (buffer == nullptr) throw StateError('malloc failed');
  buffer.asTypedList(bytes.length + 1)
    ..setAll(0, bytes)
    ..[bytes.length] = 0;
  return buffer;
}

final _getenv = _libc
    .lookupFunction<
      Pointer<Uint8> Function(Pointer<Uint8>),
      Pointer<Uint8> Function(Pointer<Uint8>)
    >('getenv');

/// `getenv(3)`: [name] in the process's own environment, read past
/// `Platform.environment`, which keeps the first copy it was asked for.
String? libcGetenv(String name) {
  final cName = _cString(name);
  try {
    final value = _getenv(cName);
    if (value == nullptr) return null;
    var length = 0;
    while (value[length] != 0) {
      length++;
    }
    return utf8.decode(value.asTypedList(length), allowMalformed: true);
  } finally {
    _free(cName.cast());
  }
}
