# CHD-667 U2 (200c61e17) against main (c41457b5f)

The resumed 600-block fake record from CHD-664 (`6640a000-1111-…`), each
branch on its own copy of the state. `b*` is the branch, `m*` main.
Timings are JIT (`dart run`), from the key to the pane changing.

| Step | 120x40 branch | 120x40 main | 80x24 branch | 80x24 main |
|---|---|---|---|---|
| ctrl+x b | 415 ms | 7913 ms | 123 ms | 8075 ms |
| ↑ | 170, 130, 107 ms | 5480, 5390, 4908 ms | 79, 93 ms | 5426, 4964 ms |

Every capture pair is identical in text, and the `-e` colour captures
(not kept) compared byte-equal: the same block picked, the same accent
frame, reveal placement, lines-below rule and key hint.

- `*120-pick.txt`: after ctrl+x b at 120x40.
- `*120-up3.txt`: after ↑ three times at 120x40.
- `*80-up2.txt`: after Esc, resize, ctrl+x b and ↑ twice at 80x24.
