// Did a start of shoot.ts come to chord? Told by files of the run, never by its screen: there the word of the start before may still stand, or the app may write the same.
// `run/unbegun`: with what the start script ended, if it ended before it became chord. `run/exits`: a row for each start that is over, however it ended. `chords`: a row for each that got through the checks.
const read = async (f: string) => { try { return await Deno.readTextFile(f); } catch (e) { if (e instanceof Deno.errors.NotFound) return ""; throw e; } };
const rows = async (f: string) => (await read(f)).split("\n").filter(Boolean).length;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The first line of the start script. An `exec` that comes to the program leaves the trap behind. */
export const first = (home: string) => `trap 'echo $? >> '"'"'${home}/run/unbegun'"'" 0`;
/** What the shell of the pane does as a start is over; the screen says `left N` as ever. */
export const over = (home: string) => `code=$?; echo $code >> '${home}/run/exits'; echo left $code`;
/** Why no chord came of a start, or nothing. */
export const stopped = async (home: string) => { const by = (await read(`${home}/run/unbegun`)).trim(); return by ? `a start ended with ${by.split("\n").at(-1)} before chord began` : ""; };
/** Until the nth start is chord, or why it never will be. The checks before chord take some seconds, and more when several runs begin at once: they have this time of their own, and the wait for the screen begins after it. */
export async function begun(home: string, n: number, limit = 60_000) {
  for (const end = Date.now() + limit;; await sleep(50)) {
    const exits = await rows(`${home}/run/exits`), chords = await rows(`${home}/chords`), refused = (await read(`${home}/refused`)).trim();
    if (refused) return `not guarded: ${refused}`;
    const why = await stopped(home);
    if (why) return why;
    if (chords >= n) return "";
    if (exits >= n) return `start ${n} was over before chord began`;
    if (Date.now() > end) return `the checks before chord were not over in ${limit / 1000} s`;
  }
}
/** Until so many starts are over: the next is not asked for while one still has the terminal. */
export async function ended(home: string, n: number, limit = 10_000) {
  for (const end = Date.now() + limit; await rows(`${home}/run/exits`) < n; await sleep(50)) if (Date.now() > end) return `start ${n} was not over in ${limit / 1000} s, and no other was begun`;
  return "";
}
