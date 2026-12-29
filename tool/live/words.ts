// The words that window_agent.ts says one after another to `words N GAP`, for whoever times how each comes to the screen.
const SIGNS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxy";
/** No sign of it but the last stands where a word less than 61 before it had the same: a window that draws only what changed draws it whole. */
export const word = (n: number) => [1, 3, 7, 11, 17, 23].map((m) => SIGNS[(n * m + m + (m === 23 ? Math.floor(n / 61) : 0)) % 61]).join("");
/** What is said after the last: no word has a sign of it. */
export const LAST = "zzzzzz";
