import '../foundation/selection_delegate.dart';
import 'dart:typed_data';

import '../foundation/geometry.dart';
import '../foundation/item_extents.dart';
import '../foundation/scroll_state.dart';
import '../terminal/buffer.dart';
import '../text/selection_layout.dart';
import '../widgets/framework.dart';
import '../widgets/scroll_controller.dart';
import 'box.dart';

export '../foundation/item_extents.dart' show ItemExtents;

/// What a [RenderListViewport] asks of the element that owns its items.
abstract interface class ListChildManager {
  /// How many items the list has now.
  int get itemCount;

  /// The version item [index] is measured under; null without one.
  Object? versionOf(int index);

  /// The indices of the items built now.
  Iterable<int> get builtIndices;

  /// The render box of item [index], built if it is not. Called only from
  /// inside layout.
  RenderBox itemAt(int index);

  /// The render box of item [index], built only to be measured: it is
  /// released before the viewport places anything. Called only from inside
  /// layout.
  RenderBox measureItemAt(int index);

  /// Unmounts item [index]. Called only from inside layout.
  void release(int index);
}

/// Lays out and paints only the items of a list that fall in its rows.
///
/// Without an exact extent builder it measures only what it needs: the
/// view, a page above and below it, the items a move of up to four pages
/// passes, and items below the view whose version dropped, up to four
/// pages of rows. Every other item counts at [ItemExtents.estimate].
class RenderListViewport extends RenderBox implements ScrollClient {
  @override
  PaintCoverage describePaintCoverage(Rect localClip) =>
      const PaintCoverage.empty(RenderListViewport);

  /// A viewport over [manager]'s items, placed as [controller] says.
  RenderListViewport({
    required this.manager,
    required ScrollController controller,
    required this.owner,
    this.selectionDelegate,
    int Function(int index, int width)? itemExtentBuilder,
    Object? itemExtentVersion,
    this.measureAll = false,
  }) : _controller = controller,
       _itemExtentBuilder = itemExtentBuilder,
       _itemExtentVersion = itemExtentVersion {
    controller.attach(this);
  }

  /// The element that builds and releases the items.
  ListChildManager manager;

  /// Where layout's notifications go, after layout.
  final BuildOwner owner;

  /// Measures every item before laying out, so no row is estimated.
  bool measureAll;

  /// Immutable logical sources; measurement-only children never register.
  SelectionChildDelegate? selectionDelegate;

  /// Current painted items and their logical indices.
  Iterable<(int, RenderBox)> get placedItems => _placed;

  /// The heights of the items at the viewport's width: the controller's,
  /// so a viewport built again over it measures only what changed; an exact
  /// [itemExtentBuilder] keeps its own, projected per viewport.
  ItemExtents get extents =>
      _itemExtentBuilder == null ? _controller.itemExtents : _exactExtents;

  final ItemExtents _exactExtents = ItemExtents();

  int Function(int index, int width)? _itemExtentBuilder;
  Object? _itemExtentVersion;
  bool _exactDirty = true;
  int? _exactWidth;
  int? _exactCount;
  Int64List _exactNext = Int64List(0);

  // The last item with rows, which a grown count links to its first new one.
  int? _exactLast;

  /// Updates the exact-height contract; null revisions invalidate on rebuild.
  /// Equal explicit revisions preserve geometry across inline callbacks.
  void updateItemExtents(
    int Function(int index, int width)? builder,
    Object? version,
  ) {
    if ((_itemExtentBuilder == null) != (builder == null)) {
      _controller.itemExtents.clear();
      _exactExtents.clear();
    }
    if (builder == null ||
        version == null ||
        version != _itemExtentVersion ||
        _itemExtentBuilder == null) {
      _exactDirty = true;
    }
    if (builder == null) _exactNext = Int64List(0);
    _itemExtentBuilder = builder;
    _itemExtentVersion = version;
  }

  void _recordMeasured(int index, int height) {
    if (_itemExtentBuilder != null) {
      if (height != extents.heightOf(index)) {
        throw StateError(
          'Item $index measured $height rows, but its exact '
          'extent is ${extents.heightOf(index)}.',
        );
      }
    } else {
      extents.record(index, height, manager.versionOf(index));
    }
  }

  ScrollController _controller;

  /// The controller that says where the view is.
  ScrollController get controller => _controller;
  set controller(ScrollController c) {
    if (identical(c, _controller)) return;
    _controller.detach(this);
    _controller = c;
    c.attach(this);
  }

  /// Lets go of the controller, when the viewport leaves the tree.
  void detachController() => _controller.detach(this);

  /// The built items' boxes by index, as the element last synced them.
  Map<int, RenderBox> items = {};

  final List<(int, RenderBox)> _placed = [];

  // Where the last layout put the view: its top row, the exact anchor of
  // that row, and the width and page it was laid out at.
  int _laidTop = 0;
  ListAnchor? _laidAnchor;
  int? _laidWidth;
  int _laidPage = 1;

  // A step since the last layout, as rows from [_laidAnchor], when it is
  // short enough to measure every item it passes.
  (ListAnchor, int)? _move;

  @override
  void visitChildren(void Function(RenderBox child) visitor) {
    for (final (_, box) in _placed) {
      visitor(box);
    }
  }

  @override
  void performLayout() {
    if (!constraints.hasBoundedHeight || !constraints.hasBoundedWidth) {
      final axis = constraints.hasBoundedHeight ? 'width' : 'height';
      throw StateError(
        'A ListView was given unbounded $axis. It takes the size it is '
        'given: wrap it in Expanded or a SizedBox.',
      );
    }
    size = constraints.biggest;
    final width = size.width;
    final count = manager.itemCount;
    if (_exactWidth != width) _exactDirty = true;
    if (selectionDelegate != null && selectionDelegate!.itemCount != count) {
      throw ArgumentError('Selection delegate and viewport counts must agree.');
    }
    extents
      ..width = width
      ..length = count;
    _placed.clear();
    final laidOut = <int>{};

    if (width > 0) {
      final item = BoxConstraints(minWidth: width, maxWidth: width);
      final exact = _itemExtentBuilder;
      if (exact != null &&
          (_exactDirty || _exactWidth != width || _exactCount != count)) {
        // An equal revision at the same width promises the measured items
        // are unchanged, so a grown count measures only the new ones.
        final from =
            !_exactDirty && _exactWidth == width && count > (_exactCount ?? 0)
            ? _exactCount!
            : 0;
        if (_exactNext.length < count) {
          _exactNext = Int64List(count * 2)..setRange(0, from, _exactNext);
        }
        int? previous = from == 0 ? null : _exactLast;
        for (var i = from; i < count; i++) {
          final height = measureWithoutKeeping(() => exact(i, width));
          if (height < 0) {
            throw ArgumentError.value(
              height,
              'itemExtentBuilder',
              'Negative height for item $i',
            );
          }
          _exactNext[i] = 0;
          if (height > 0) {
            if (previous != null) _exactNext[previous] = i;
            _exactNext[i] = count;
            previous = i;
          }
          extents.record(i, height, null);
        }
        if (previous != null) _exactNext[previous] = count;
        _exactLast = previous;
        _exactDirty = false;
        _exactWidth = width;
        _exactCount = count;
      }
      // What is built was in sight: lay it out again, since its height may
      // have changed with no new version.
      for (final i in List.of(manager.builtIndices)) {
        if (i >= count) continue;
        final box = manager.itemAt(i)..layout(item);
        _recordMeasured(i, box.size.height);
        laidOut.add(i);
      }
      for (var i = 0; exact == null && measureAll && i < count; i++) {
        if (extents.isKnown(i)) continue;
        final box = manager.measureItemAt(i);
        measureWithoutKeeping(() => box.layout(item));
        _recordMeasured(i, box.size.height);
        // Released at once, so measuring never holds every item mounted.
        manager.release(i);
      }
    }

    final s = _controller.state;
    // An explicit jump's target is placed by item; one to the end from
    // the last item up, as following is.
    final pinned = _controller.isPinned;
    final toEnd = _controller.pinnedEnd;
    var anchor = toEnd ? null : _controller.anchor;
    if (anchor != null && count > 0 && anchor.index >= count) {
      anchor = ListAnchor(count - 1, 0);
    }
    final lazy =
        width > 0 && _itemExtentBuilder == null && !measureAll && count > 0;
    // Rows taken at another width say nothing about this one.
    if (_laidWidth != width) _move = null;
    if (lazy) {
      anchor = _fill(
        BoxConstraints(minWidth: width, maxWidth: width),
        count,
        laidOut,
        anchor,
        tail: s.following || toEnd,
        pinned: pinned,
      );
      extents.updateEstimate();
    }
    _move = null;
    final content = width > 0 ? extents.total : 0;
    final top = toEnd
        ? content - size.height
        : anchor == null || count == 0
        ? null
        : extents.topOf(anchor);
    var next = reduceMeasured(
      s,
      content: content,
      view: size.height,
      top: top,
      follow: _controller.follow,
    );
    // End follows again once the real end is placed; a jump to an item
    // stays on it, clamped at the end, until a step or End moves it.
    if (toEnd && !next.following && !next.fits && next.top >= next.bottomTop) {
      next = reduceJump(next, next.bottomTop, _controller.follow);
    }
    var changed = _controller.setFromLayout(next);
    _controller.anchor = next.following || content == 0
        ? null
        : extents.anchorAt(next.top);

    final visible = <int>{};
    if (width > 0 && content > 0 && size.height > 0) {
      final offset = next.offset;
      final end = offset + size.height;
      final item = BoxConstraints(minWidth: width, maxWidth: width);
      for (
        var i = extents.anchorAt(offset)!.index;
        i < count && extents.itemTop(i) < end;
        i = _itemExtentBuilder == null ? i + 1 : _exactNext[i]
      ) {
        final box = manager.itemAt(i);
        if (!laidOut.contains(i)) {
          box.layout(item);
          _recordMeasured(i, box.size.height);
        }
        box.offset = Offset(0, extents.itemTop(i) - offset);
        _placed.add((i, box));
        visible.add(i);
      }
    }
    for (final i in List.of(manager.builtIndices)) {
      if (!visible.contains(i)) manager.release(i);
    }
    _laidTop = next.offset;
    _laidAnchor = content == 0 ? null : extents.anchorAt(next.offset);
    _laidWidth = width;
    _laidPage = next.pageRows;
    final lastPlaced = _placed.isEmpty ? -1 : _placed.last.$1;
    if (_controller.setEstimatedFromLayout(
      estimated: lazy && extents.unknownCount > 0,
      rowsBelow: lazy && lastPlaced >= 0 && extents.hasUnknownAfter(lastPlaced),
    )) {
      changed = true;
    }
    if (changed) owner.afterLayout(_controller.notifyAfterLayout);
  }

  // Measures what the view needs to be exact on screen and for the next
  // step, and returns the anchor to place it from: the view, a page above
  // and below it, a short move's passed items, and version drops below.
  ListAnchor? _fill(
    BoxConstraints item,
    int count,
    Set<int> laidOut,
    ListAnchor? anchor, {
    required bool tail,
    required bool pinned,
  }) {
    final view = size.height;
    final page = view - 2 > 1 ? view - 2 : 1;
    int measure(int i, {bool keep = false}) {
      final known = extents.heightOf(i);
      if (known != null) return known;
      if (keep) {
        // In the view: built to stay, so placing it lays it out once.
        final box = manager.itemAt(i)..layout(item);
        _recordMeasured(i, box.size.height);
        laidOut.add(i);
        return box.size.height;
      }
      final box = manager.measureItemAt(i);
      measureWithoutKeeping(() => box.layout(item));
      final height = box.size.height;
      _recordMeasured(i, height);
      // Released at once, so measuring never holds items mounted.
      manager.release(i);
      return height;
    }

    var lastInView = count - 1;
    if (tail) {
      var rows = 0;
      for (var i = count - 1; i >= 0 && rows < view + page; i--) {
        rows += measure(i, keep: rows < view);
      }
    } else {
      anchor ??= extents.anchorAt(_controller.state.top)!;
      final move = _move;
      if (move != null && !pinned && move.$1.index < count) {
        anchor = _walk(move.$1, move.$2, count, measure);
      }
      final first = anchor.index;
      final into = anchor.rowsInto > 0 ? anchor.rowsInto : 0;
      var below = -into;
      lastInView = first;
      var i = first;
      for (; i < count && below < view + page; i++) {
        final start = below;
        below += measure(i, keep: start < view);
        if (start < view) lastInView = i;
      }
      if (i == count && below < view) {
        // The content ends in the view, which the clamp moves up: fill it
        // from above, so the clamp and the top row are exact.
        lastInView = count - 1;
        final short = view - below;
        var above = into;
        for (var j = first - 1; j >= 0 && above < short + page; j--) {
          final start = above;
          above += measure(j, keep: start < short);
        }
      } else {
        var above = into;
        for (var j = first - 1; j >= 0 && above < page; j--) {
          above += measure(j);
        }
      }
    }
    // A version change below the view, such as a turn ending while scrolled
    // up, is measured again nearest first, so the rows below stay exact.
    var budget = 4 * page;
    for (final i in extents.takeVersionDrops()) {
      if (budget <= 0) break;
      if (i <= lastInView) continue;
      budget -= measure(i);
    }
    return anchor;
  }

  // The anchor [delta] rows from [from], measuring every item passed.
  static ListAnchor _walk(
    ListAnchor from,
    int delta,
    int count,
    int Function(int i) measure,
  ) {
    var index = from.index;
    var into = from.rowsInto + delta;
    while (into < 0 && index > 0) {
      index--;
      into += measure(index);
    }
    if (into < 0) into = 0;
    while (index < count - 1) {
      final height = measure(index);
      if (into < height) break;
      into -= height;
      index++;
    }
    return ListAnchor(index, into);
  }

  @override
  void visitPaintChildren(Offset origin, Rect clip, PaintChildVisitor visitor) {
    final visible = clip.intersect(Rect.fromOffsetSize(origin, size));
    visitChildren((child) => visitor(child, origin + child.offset, visible));
  }

  @override
  void paint(Canvas canvas, Offset origin) => paintChildren(canvas, origin);

  @override
  int itemTop(int index) => extents.itemTop(index);

  @override
  int itemRows(int index) => extents.heightOf(index) ?? extents.estimate;

  @override
  int itemAtRow(int row) {
    if (row >= extents.total) return -1;
    return extents.anchorAt(row)?.index ?? -1;
  }

  @override
  void scrollChanged() {
    // A step moved top in the reducer; the anchor follows it, read against
    // the heights the step was taken over. A move of up to four pages from
    // the last layout is also kept as rows from its exact anchor, so layout
    // measures what it passes and lands where every height known would.
    final s = _controller.state;
    _move = null;
    if (s.following || extents.length == 0) {
      _controller.anchor = null;
    } else if (!_controller.isPinned) {
      final from = _laidAnchor;
      final delta = s.top - _laidTop;
      if (from != null && delta.abs() <= 4 * _laidPage) {
        _move = (from, delta);
      }
      _controller.anchor = extents.anchorAt(s.top);
    }
    owner.requestFrame();
  }
}
