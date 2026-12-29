// The two clocks of window_agent.ts: `performance`, which runs on evenly, and the wall clock, by which bridge.exp times what the terminal gets, and which the system moves bit by bit or at once when it sets it.
const pause = 0.05;
/** How much the wall clock is ahead of the even one, in ms, finer than the whole ones that it tells: taken at the moment it goes on to the next. That takes up to a millisecond. */
export function ahead(wall = () => Date.now(), even = () => performance.timeOrigin + performance.now()): number {
  for (;;) {
    let was = wall(), at = even();
    for (;;) {
      const is = wall(), now = even();
      // What held this up between two looks may have hidden the moment: then from anew.
      if (is !== was) { if (is === was + 1 && now - at < pause) return is - now; break; }
      was = is; at = now;
    }
  }
}
