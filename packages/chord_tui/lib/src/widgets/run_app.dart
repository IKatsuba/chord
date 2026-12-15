import 'dart:async';
import 'dart:io';

import '../input/keys.dart';
import '../input/parser.dart';
import '../input/wheel.dart';
import '../terminal/background.dart';
import '../terminal/buffer.dart';
import '../terminal/process_io.dart'
    if (dart.library.js_interop) '../terminal/process_web.dart';
import '../terminal/renderer.dart';
import '../terminal/terminal.dart';
import 'framework.dart';
import 'focus_manager.dart';
import 'host.dart';
import 'theme.dart';
import 'theme_data.dart';

const _frameInterval = Duration(milliseconds: 16);
const _escapeTimeout = Duration(milliseconds: 30);

/// How long a half-read OSC reply may wait for its rest: a slow link splits
/// replies further apart than a lone escape's pause.
const _oscTimeout = Duration(milliseconds: 100);

/// How long runApp waits for the terminal to say its background.
const _askTimeout = Duration(milliseconds: 100);

/// OSC 11 with `?`: asks the terminal for its background colour.
const _askBackground = '\x1b]11;?\x07';
const _askKeyboard = '\x1b[?u';
// Primary device attributes (DA1): every terminal answers it, and in order,
// so its reply first says the queries before it will not be answered.
const _askAttributes = '\x1b[c';
// Disambiguate escape codes and report alternate keys (1 | 4), as
// OpenTUI pushes: a press names its key on the US layout too.
const _pushKeyboard = '\x1b[>5u';
const _popKeyboard = '\x1b[<u';

/// Runs [app] in the terminal until it quits, then restores the terminal.
///
/// A supplied terminal is caller-owned: its per-run listeners are removed,
/// leaving reusable input paused. The caller closes a [StdioTerminal] after
/// its last app. A terminal created here is closed before returning or exiting.
///
/// Supported termination signals (HUP, INT and TERM) restore the terminal,
/// await [beforeExit], remove per-run signal listeners, then re-raise the
/// original signal even with [exitProcess] false. Set [handleSignals] false
/// when an embedding application owns signal cleanup and re-raising.
/// When the [StdioTerminal] hangs up under the app (its tty input ends and
/// its output cannot be flushed), the process ends by SIGHUP: re-raised
/// here when handling signals, else left for at most two seconds to the
/// embedder's handler before the usual exit.
///
/// Changes are drawn at most once per frame, so a stream that updates
/// state a thousand times a second still draws about sixty frames.
///
/// Wheel reports are not dispatched as they arrive: they are kept until the
/// next frame, then dispatched just before it is drawn, merged by
/// [coalesceWheel] across reads, so a trackpad's stream of reports pays at
/// most one build and layout per frame for its scrolling. A report that
/// comes with no frame due is dispatched at once. Each merged report is
/// hit-tested against the geometry current when it is dispatched. A key,
/// paste, button or any other input that arrives while reports are kept
/// dispatches them first, so input keeps its order. Suspend and exit drop
/// kept reports, as they drop half-read input.
///
/// At start it asks for the background (OSC 11), kitty keyboard support
/// (`CSI ? u`) and the device attributes (DA1, `CSI c`). The first frame
/// waits for the background only: until its answer, the DA1 reply (which
/// every terminal sends after the answers it has), or 100 ms. The DA1 reply
/// also ends the keyboard question as unsupported; a keyboard answer before
/// it or the 100 ms, even after the first frame, turns on disambiguated keys
/// until suspend/leave. On resume only the keyboard is asked, and nothing
/// waits for it. Background falls back to `COLORFGBG`, then dark; [app] gets
/// a [Theme] of [theme] if given, else the dark or light one for that
/// background, and under `NO_COLOR` always [ThemeData.plain]. What was found
/// is [Theme.backgroundOf] and [Theme.noColorOf]. [environment] is where
/// those variables are read, the process's own by default.
///
/// [beforeExit] is awaited once the app is unmounted and the terminal
/// restored, before the process exits, after a failure too: where an app
/// that owns child processes stops them. If it throws, that is printed and
/// the exit is 1.
Future<void> runApp(
  Widget app, {
  Terminal? terminal,
  bool exitProcess = true,
  bool handleSignals = true,
  ThemeData? theme,
  Map<String, String>? environment,
  Future<void> Function()? beforeExit,

  /// The wait for the next key of a pending chord, three seconds by default.
  Duration chordTimeout = defaultChordTimeout,

  /// The US keys a single typed character would have been, for presses
  /// that do nothing as typed; none by default.
  KeyLayoutFallback? layoutFallback,
}) async {
  final term = terminal ?? StdioTerminal();
  final env = environment ?? hostEnvironment;
  final noColor = (env['NO_COLOR'] ?? '').isNotEmpty;
  final answered = Completer<Brightness?>();
  Timer? keyboardTimer;
  bool keyboardAwaiting = false;
  bool keyboardPushed = false;
  // Whether startup's DA1 is still unanswered; only that reply ends waits.
  bool attributesAwaiting = false;
  bool inputStarted = false;
  // Keys that come while runApp waits for the answer, delivered once the
  // app is mounted; null from then on.
  List<InputEvent>? held = [];
  final done = Completer<void>();
  var parser = InputParser();
  var suspended = false;
  Buffer? previous;
  Timer? frameTimer;
  Timer? escapeTimer;
  var lastFrame = DateTime.fromMillisecondsSinceEpoch(0);
  // Wheel reports kept for the next frame, merged when dispatched.
  var wheel = <InputEvent>[];
  AppHost? maybeHost;
  final subs = <StreamSubscription<Object?>>[];
  final signalSubs = <StreamSubscription<ProcessSignal>>[];
  ProcessSignal? terminatingSignal;
  Object? failure;
  StackTrace? failureStack;

  void dispatchWheel() {
    if (wheel.isEmpty) return;
    final kept = wheel;
    wheel = [];
    for (final e in coalesceWheel(kept)) {
      if (suspended || done.isCompleted) break;
      maybeHost!.handleMouse(e as MouseEvent);
    }
  }

  void drawFrame() {
    frameTimer?.cancel();
    if (suspended || done.isCompleted || maybeHost == null) {
      frameTimer = null;
      return;
    }
    // The kept wheel goes first, while the cancelled timer still stands for
    // this frame, so the scroll it makes asks for no second one.
    try {
      dispatchWheel();
    } finally {
      frameTimer = null;
    }
    if (suspended || done.isCompleted) return;
    lastFrame = DateTime.now();
    final next = maybeHost!.drawFrame(term.size);
    term.write(diffBuffers(previous, next));
    previous = next;
  }

  void scheduleFrame() {
    if (suspended ||
        frameTimer != null ||
        done.isCompleted ||
        maybeHost == null) {
      return;
    }
    final since = DateTime.now().difference(lastFrame);
    final wait = since >= _frameInterval
        ? Duration.zero
        : _frameInterval - since;
    frameTimer = Timer(wait, drawFrame);
  }

  void quit() {
    if (!done.isCompleted) done.complete();
    wheel.clear();
    maybeHost?.cancelPointerCapture();
    if (!answered.isCompleted) answered.complete(null);
  }

  void stopKeyboard() {
    keyboardTimer?.cancel();
    keyboardTimer = null;
    keyboardAwaiting = false;
    attributesAwaiting = false;
    if (keyboardPushed) {
      keyboardPushed = false;
      term.write(_popKeyboard);
    }
  }

  void askKeyboard() {
    if (suspended || done.isCompleted) return;
    keyboardAwaiting = true;
    keyboardTimer?.cancel();
    keyboardTimer = Timer(_askTimeout, () {
      keyboardAwaiting = false;
    });
    term.write(_askKeyboard);
  }

  void handle(List<InputEvent> events) {
    for (final e in events) {
      if (suspended || done.isCompleted) break;
      if (e is KeyboardProtocolEvent) {
        if (keyboardAwaiting) {
          keyboardAwaiting = false;
          keyboardTimer?.cancel();
          keyboardTimer = null;
          keyboardPushed = true;
          term.write(_pushKeyboard);
        }
        continue;
      }
      if (e is DeviceAttributesEvent) {
        // Startup's DA1 answered after OSC 11 and CSI ? u: what has not
        // answered by now is unsupported. Any other reply is dropped.
        if (attributesAwaiting) {
          attributesAwaiting = false;
          if (!answered.isCompleted) answered.complete(null);
          if (keyboardAwaiting) {
            keyboardAwaiting = false;
            keyboardTimer?.cancel();
            keyboardTimer = null;
          }
        }
        continue;
      }
      if (e is OscEvent) {
        // The answer to runApp's question; any other reply, or one too
        // late, is dropped: an app has no use for it, and it must never
        // become keys.
        if (e.code == 11 && !answered.isCompleted) {
          answered.complete(brightnessFromOsc11(e.data));
        }
        continue;
      }
      if (held case final h?) {
        h.add(e);
        continue;
      }
      if (e is MouseEvent && e.kind == MouseEventKind.wheel) {
        wheel.add(e);
        continue;
      }
      dispatchWheel();
      if (suspended || done.isCompleted) break;
      switch (e) {
        case KeyEvent():
          maybeHost!.handleKey(e);
        case PasteEvent(:final text):
          maybeHost!.handlePaste(text);
        case MouseEvent():
          maybeHost!.handleMouse(e);
        case OscEvent():
        case KeyboardProtocolEvent():
        case DeviceAttributesEvent():
          break;
      }
    }
    scheduleFrame();
  }

  // The body's own future is made in the guarded zone and awaited from the
  // caller's: an error does not cross error zones, so a body that threw (a
  // terminal that cannot enter, a first build that fails) would never resume
  // this await, the terminal left raw and beforeExit never run. Its failures
  // are caught inside, so that future never fails.
  await runZonedGuarded(
    () async {
      try {
        if (handleSignals && hostHasProcess && !Platform.isWindows) {
          for (final signal in [
            ProcessSignal.sighup,
            ProcessSignal.sigint,
            ProcessSignal.sigterm,
          ]) {
            signalSubs.add(
              signal.watch().listen(
                (signal) {
                  terminatingSignal ??= signal;
                  quit();
                },
                onError: (Object error, StackTrace stack) {
                  failure = error;
                  failureStack = stack;
                  quit();
                },
              ),
            );
          }
        }
        subs.add(
          term.states.listen(
            (state) {
              if (state != TerminalState.active) {
                suspended = true;
                maybeHost?.cancelPointerCapture();
              }
              if (state == TerminalState.suspended) {
                suspended = true;
                stopKeyboard();
                frameTimer?.cancel();
                frameTimer = null;
                escapeTimer?.cancel();
                escapeTimer = null;
                parser.reset();
                maybeHost?.focusManager.cancelPendingChord();
                held?.clear();
                wheel.clear();
              } else if (state == TerminalState.active) {
                parser = InputParser()
                  ..linefeedIsEnter =
                      term is StdioTerminal && term.linefeedIsEnter;
                suspended = false;
                previous = null;
                if (inputStarted) askKeyboard();
                scheduleFrame();
              } else {
                stopKeyboard();
                quit();
              }
            },
            onError: (Object error, StackTrace stack) {
              failure = error;
              failureStack = stack;
              quit();
            },
          ),
        );
        term.enter();
        parser.linefeedIsEnter = term is StdioTerminal && term.linefeedIsEnter;
        subs.add(
          term.input.listen((data) {
            if (suspended || done.isCompleted) return;
            escapeTimer?.cancel();
            handle(parser.feed(data));
            if (!suspended && parser.hasPending) {
              escapeTimer = Timer(
                parser.hasPendingOsc || parser.hasPendingCsi
                    ? _oscTimeout
                    : _escapeTimeout,
                () => handle(parser.flush()),
              );
            }
          }, onDone: quit),
        );
        inputStarted = true;
        term.write(_askBackground);
        askKeyboard();
        attributesAwaiting = true;
        term.write(_askAttributes);
        final asking = Timer(_askTimeout, () {
          if (!answered.isCompleted) answered.complete(null);
        });
        final fromTerminal = await answered.future;
        asking.cancel();
        if (done.isCompleted) return;
        final background = resolveBackground(fromTerminal, env['COLORFGBG']);
        final data = noColor
            ? ThemeData.plain(brightness: background.brightness)
            : theme ??
                  (background.brightness == Brightness.light
                      ? ThemeData.light()
                      : ThemeData.dark());
        maybeHost = AppHost(
          TerminalEnvironment(
            background: background,
            noColor: noColor,
            child: Theme(data: data, child: app),
          ),
          onNeedsFrame: scheduleFrame,
          onExit: quit,
          terminal: term,
          chordTimeout: chordTimeout,
          layoutFallback: layoutFallback,
        );
        final early = held!;
        held = null;
        subs.add(
          term.resizes.listen((_) {
            maybeHost?.updateSize(term.size);
            previous = null;
            scheduleFrame();
          }),
        );
        // Layout mounts focus nodes that a constraint-built picker may own.
        // Replay early input only once those targets can receive it.
        drawFrame();
        if (early.isNotEmpty) handle(early);
        await done.future;
      } catch (error, stack) {
        failure ??= error;
        failureStack ??= stack;
        quit();
      }
    },
    (error, stack) {
      failure = error;
      failureStack = stack;
      quit();
    },
  );

  frameTimer?.cancel();
  escapeTimer?.cancel();
  keyboardTimer?.cancel();
  if (suspended) {
    try {
      await term.leave();
    } catch (error, stack) {
      failure ??= error;
      failureStack ??= stack;
    }
  }
  // Each step is tried whatever the one before did, so a failure to
  // unmount or to restore the terminal still reaches beforeExit; what
  // failed is said once the terminal is restored, where it stays readable.
  final failures = [?failure, ?failureStack];
  // Where there is no process to exit by status, the first failure is what
  // the returned future completes with.
  var first = switch (failure) {
    final error? => (error, failureStack ?? StackTrace.empty),
    null => null,
  };
  for (final step in <FutureOr<void> Function()>[
    for (final subscription in subs) subscription.cancel,
    () => maybeHost?.dispose(),
    stopKeyboard,
    term.leave,
    if (terminal == null && term is StdioTerminal) term.close,
  ]) {
    try {
      await step();
    } catch (error, stack) {
      failures.addAll([error, stack]);
      first ??= (error, stack);
    }
  }
  // A hung-up terminal is followed by its SIGHUP, which must decide how the
  // process ends, not this exit racing it (CTUI-73): handling signals, the
  // app dies by it; otherwise the signal's owner is given a moment first.
  final hungUp = terminalHungUp(term);
  if (hungUp && signalSubs.isNotEmpty) {
    terminatingSignal ??= ProcessSignal.sighup;
  }
  settleFailureReports();
  failures.forEach(reportFailure);
  if (beforeExit != null) {
    try {
      await beforeExit();
    } catch (error, stack) {
      reportFailure(error);
      reportFailure(stack);
      first ??= (error, stack);
    }
  }
  // Keep repeated termination signals held until caller-owned cleanup ends.
  for (final subscription in signalSubs) {
    try {
      await subscription.cancel();
    } catch (error, stack) {
      reportFailure(error);
      reportFailure(stack);
      first ??= (error, stack);
    }
  }
  final failed = first != null;
  final signal = terminatingSignal;
  if (signal != null) {
    Process.killPid(pid, signal);
    // Delivery is asynchronous: exiting at once often wins over the signal
    // (CTUI-127), so it is given a grace first, as the port's raiseSignal
    // does. An ignored signal or another owner's handler that does not end
    // the process must still not become success.
    await Future<void>.delayed(_signalGrace);
    exitWith(128 + signal.signalNumber);
  }
  if (!hostHasProcess) {
    if (first case (final error, final stack)) {
      Error.throwWithStackTrace(error, stack);
    }
    return;
  }
  if (exitProcess) {
    if (hungUp) await Future<void>.delayed(_hangUpGrace);
    exitWith(failed ? 1 : 0);
  }
}

// How long runApp, leaving signals to its embedder, waits before exiting
// after its terminal hung up, for the embedder's SIGHUP handler to finish
// and end the process by the signal.
const _hangUpGrace = Duration(seconds: 2);

// How long runApp waits for a re-raised signal to end the process before
// it exits with the signal's status instead.
const _signalGrace = Duration(milliseconds: 500);
