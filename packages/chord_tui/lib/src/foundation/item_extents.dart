import 'dart:typed_data';

import 'package:meta/meta.dart';

import 'scroll_state.dart';

/// Every item's height in rows at one width, with the version each was
/// measured under, and their running sum.
///
/// An item not measured counts in the sums at [estimate], the mean of the
/// known heights, so rows past what was measured are approximate.
class ItemExtents {
  /// Extents with no height measured yet.
  ItemExtents();

  final List<int?> _heights = [];
  final List<Object?> _versions = [];
  int? _width;

  // The known heights' sum and count, the unknown count, and the highest
  // index that may be unknown, moved down lazily as items are measured.
  int _knownSum = 0;
  int _knownCount = 0;
  int _unknownCount = 0;
  int _lastUnknown = -1;
  int _estimate = 1;

  // Items whose height a version change dropped since the list last took
  // them, so it can measure again those below its view.
  final List<int> _versionDrops = [];

  // _tops[i] is the row item i starts at, valid for i <= _validTops.
  Int64List _tops = Int64List(1);
  int _validTops = 0;

  /// How many items there are.
  int get length => _heights.length;

  /// Sets the item count, dropping the heights past it.
  set length(int n) {
    if (n == _heights.length) return;
    if (n < _heights.length) {
      for (var i = n; i < _heights.length; i++) {
        final h = _heights[i];
        if (h == null) {
          _unknownCount--;
        } else {
          _knownSum -= h;
          _knownCount--;
        }
      }
      if (_lastUnknown >= n) _lastUnknown = n - 1;
      _heights.length = n;
      _versions.length = n;
      if (_validTops > n) _validTops = n;
    } else {
      _dirtyFrom(_heights.length);
      _unknownCount += n - _heights.length;
      _lastUnknown = n - 1;
      _heights.addAll(List.filled(n - _heights.length, null));
      _versions.addAll(List.filled(n - _versions.length, null));
    }
  }

  /// Sets the width heights are measured at; a new width drops them all.
  set width(int w) {
    if (w == _width) return;
    _width = w;
    clear();
  }

  /// Drops every height.
  void clear() {
    _heights.fillRange(0, _heights.length, null);
    _versions.fillRange(0, _versions.length, null);
    _validTops = 0;
    _knownSum = 0;
    _knownCount = 0;
    _unknownCount = _heights.length;
    _lastUnknown = _heights.length - 1;
    _versionDrops.clear();
  }

  /// Drops every item and gives back the running sum's buffer, as the
  /// owner is disposed while something may still hold it.
  void dispose() {
    length = 0;
    _tops = Int64List(1);
    _validTops = 0;
  }

  /// How many running sums the buffer holds room for, for tests.
  @visibleForTesting
  int get topsCapacity => _tops.length;

  /// The height of item [i], or null when it is not measured.
  int? heightOf(int i) => _heights[i];

  /// Whether item [i] has a height.
  bool isKnown(int i) => _heights[i] != null;

  /// Records that item [i] is [height] rows under [version].
  void record(int i, int height, Object? version) {
    final old = _heights[i];
    if (old != height) _dirtyFrom(i);
    if (old == null) {
      _unknownCount--;
      _knownCount++;
    } else {
      _knownSum -= old;
    }
    _knownSum += height;
    _heights[i] = height;
    _versions[i] = version;
  }

  /// Drops the height of item [i].
  void drop(int i) {
    final old = _heights[i];
    if (old == null) return;
    _heights[i] = null;
    _knownSum -= old;
    _knownCount--;
    _unknownCount++;
    if (i > _lastUnknown) _lastUnknown = i;
    _dirtyFrom(i);
  }

  /// Drops each height whose item's version differs from the one it was
  /// measured under.
  void checkVersions(Object? Function(int index) versionOf) {
    for (var i = 0; i < _heights.length; i++) {
      if (_heights[i] == null) continue;
      final v = versionOf(i);
      final old = _versions[i];
      if (!identical(v, old) && v != old) {
        drop(i);
        _versionDrops.add(i);
      }
    }
  }

  /// The items [checkVersions] dropped since the last call, in order, still
  /// in the list and still unmeasured; forgets them.
  @internal
  List<int> takeVersionDrops() {
    if (_versionDrops.isEmpty) return const [];
    final taken = [
      for (final i in _versionDrops)
        if (i < _heights.length && _heights[i] == null) i,
    ];
    _versionDrops.clear();
    return taken;
  }

  /// The rows an unmeasured item counts at: the known heights' mean,
  /// rounded and at least 1, as of the last [updateEstimate]; 1 before
  /// anything is known.
  int get estimate => _estimate;

  /// How many items have no height.
  int get unknownCount => _unknownCount;

  /// Whether some item past [index] has no height.
  @internal
  bool hasUnknownAfter(int index) {
    while (_lastUnknown > index && _heights[_lastUnknown] != null) {
      _lastUnknown--;
    }
    return _lastUnknown > index;
  }

  /// Sets [estimate] from the heights known now. A list calls it once a
  /// layout, so the running sums are rebuilt at most once a layout.
  @internal
  void updateEstimate() {
    final mean = _knownCount == 0 ? 1 : (_knownSum / _knownCount).round();
    final next = mean < 1 ? 1 : mean;
    if (next == _estimate) return;
    _estimate = next;
    if (_unknownCount > 0) _dirtyFrom(0);
  }

  void _dirtyFrom(int i) {
    if (_validTops > i) _validTops = i;
  }

  void _ensureTops(int upTo) {
    if (upTo <= _validTops) return;
    if (_tops.length <= _heights.length) {
      final grown = Int64List(_heights.length * 2 + 1)
        ..setRange(0, _validTops + 1, _tops);
      _tops = grown;
    }
    for (var i = _validTops; i < upTo; i++) {
      _tops[i + 1] = _tops[i] + (_heights[i] ?? _estimate);
    }
    _validTops = upTo;
  }

  /// The row item [i] starts at; unmeasured items count at [estimate].
  /// [i] may be [length], for the total.
  int itemTop(int i) {
    _ensureTops(i);
    return _tops[i];
  }

  /// Every item's rows together, unmeasured ones at [estimate].
  int get total => itemTop(length);

  /// The item [row] falls in, and how far in; null with no items.
  ///
  /// It is the last item starting at or above [row], so a zero-height item
  /// never anchors a row another item takes.
  ListAnchor? anchorAt(int row) {
    if (length == 0) return null;
    _ensureTops(length);
    var lo = 0;
    var hi = length - 1;
    if (row < 0) row = 0;
    while (lo < hi) {
      final mid = (lo + hi + 1) >> 1;
      if (_tops[mid] <= row) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }
    return ListAnchor(lo, row - _tops[lo]);
  }

  /// The row [anchor] is at now, as far into its item as it still reaches;
  /// null when the item is gone. An unmeasured item has no true height to
  /// clamp to, so its [ListAnchor.rowsInto] is kept.
  int? topOf(ListAnchor anchor) {
    if (anchor.index >= length) return null;
    final h = _heights[anchor.index];
    if (h == null) {
      final into = anchor.rowsInto > 0 ? anchor.rowsInto : 0;
      return itemTop(anchor.index) + into;
    }
    final within = anchor.rowsInto < h - 1 ? anchor.rowsInto : h - 1;
    return itemTop(anchor.index) + (within > 0 ? within : 0);
  }
}
