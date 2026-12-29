// The built site in ego-browser, for a look at it and its tests: the person's own browser, so all of it stays in one task space of its own, opens
// nothing but this server's loopback pages, and closes only that. Before a page's own scripts run, its clipboard and `window.open` are replaced by
// stand-ins: nothing is copied and no other address is opened. One runs at a time. Needs `ego-browser` on PATH.
const SPACE = "chord blood site";

/** What the page asked for, and what it or an error with no one to catch it said on the console. */
const STAND_INS = `(() => {
  const copied = [], opened = [], said = [];
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text) => { copied.push(text); }, readText: async () => copied.at(-1) ?? "" } });
  window.open = (url, target, features) => { opened.push(String(url)); return null; };
  for (const kind of ["error", "warn", "info", "log"]) {
    const own = console[kind];
    console[kind] = (...args) => { said.push(kind + ": " + args.map(String).join(" ")); own.apply(console, args); };
  }
  addEventListener("error", (event) => said.push("thrown: " + (event.error ?? event.message ?? event.target?.src ?? event.target?.href)), true);
  addEventListener("unhandledrejection", (event) => said.push("thrown: " + event.reason));
  globalThis.seen = { copied, opened, said };
})()`;

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The names that keys have here, where ego-browser has others. */
const KEYS: Record<string, string> = { Up: "ArrowUp", Down: "ArrowDown", Left: "ArrowLeft", Right: "ArrowRight" };

// deno-lint-ignore no-explicit-any
type Json = any;
type Answer = { value?: Json; error?: string };

export class Page {
  constructor(readonly ask: (what: string, ...its: Json[]) => Promise<Json>) {}

  /** Runs a script in each page to come, before its own. */
  before = (source: string) => this.ask("before", source);

  /** Opens an address of the preview and waits until the site has drawn. */
  async go(url: string) {
    if (!url.startsWith("http://127.0.0.1:") || new URL(url).hostname !== "127.0.0.1") throw new Error(`only the preview is opened, not ${url}`);
    await this.ask("go", url);
    await this.until((screen) => screen.trim() !== "", "a first screen");
  }

  /** Loads the page anew at the address that it has now. */
  async reload() {
    await this.ask("reload");
    await this.until((screen) => screen.trim() !== "", "a first screen");
  }

  evaluate = (source: string): Promise<Json> => this.ask("evaluate", source);

  /** What the page has said on its console since it was opened. */
  console = (): Promise<string[]> => this.evaluate("seen.said");

  /** The screen's rows as text. */
  async screen(): Promise<string> {
    return (await this.evaluate(`[...document.querySelectorAll("#terminal .term-row")].map((row) => row.textContent.trimEnd()).join("\\n")`)).replaceAll("\u00a0", " ");
  }

  /** Waits until the screen is as `is` wants it, and gives it; else says what was waited for and what is there. */
  async until(is: (screen: string) => boolean | Promise<boolean>, what: string, ms = 10_000): Promise<string> {
    const end = Date.now() + ms;
    for (;;) {
      const screen = await this.screen();
      if (await is(screen)) return screen;
      if (Date.now() > end) throw new Error(`${what} did not come; the console: ${(await this.console()).join("\n") || "nothing"}; the screen:\n${screen}`);
      await sleep(30);
    }
  }
  shows = (text: string) => this.until((screen) => screen.includes(text), `"${text}"`);

  /** Presses a key: a character, a name, or one with `ctrl+` or `shift+` before it. */
  key(name: string) {
    const [, mod, bare] = name.match(/^(ctrl\+|shift\+)?(.+)$/)!;
    return this.ask("key", `${mod === "ctrl+" ? "Control+" : mod ? "Shift+" : ""}${KEYS[bare] ?? bare}`);
  }

  /** The middle of a cell, in the page's pixels; a cell is as wide as index.html makes it. */
  async at(col: number, row: number): Promise<[number, number]> {
    const { x, y, height } = await this.evaluate(`(({ x, y, height }) => ({ x, y, height }))(document.querySelector("#terminal .term-row").getBoundingClientRect())`);
    return [x + (col + 0.5) * 7, y + (row + 0.5) * height];
  }
  /** A click with the left button on a cell, counted from 0. */
  async click(col: number, row: number) { await this.ask("click", ...await this.at(col, row)); }
  /** Turns the wheel by `rows`, down where that is more than 0: wterm reports each event once, however far it goes. */
  async wheel(rows: number, col = 5, row = 10) { await this.ask("wheel", ...await this.at(col, row), Math.sign(rows) * 16, Math.abs(rows)); }

  /** Touches as they are: each a CDP kind with the fingers that are down after it, in the page's pixels. */
  touch = (...steps: ["touchStart" | "touchMove" | "touchEnd" | "touchCancel", [number, number][]][]) => this.ask("touch", steps);
  /** A finger goes down on a cell and lifts `right` and `down` pixels from there: a tap where both are 0. */
  async swipe(col: number, row: number, right: number, down: number) {
    const [x, y] = await this.at(col, row);
    const moves = right || down ? Array.from({ length: 8 }, (_, i) => ["touchMove", [[x + right * (i + 1) / 8, y + down * (i + 1) / 8]]] as ["touchMove", [number, number][]]) : [];
    await this.touch(["touchStart", [[x, y]]], ...moves, ["touchEnd", []]);
  }

  resize = (width: number, height: number) => this.ask("size", width, height);

  /** `file` is an absolute path. */
  shot = (file: string) => this.ask("shot", file);
}

/** Runs `use` with a page in the site's own space, and closes that. After any failure the space stays as it is, as ego-browser's guide wants it: the
 * person may have taken it over. The next run goes on in it where it is still the site's. */
export async function withPage<T>(width: number, height: number, use: (page: Page) => Promise<T>, command = "ego-browser"): Promise<T> {
  const key = crypto.randomUUID();
  const asks: { what: string; its: Json[]; done: (answer: Answer) => void }[] = [];
  let asked: (() => void) | undefined, waiting: ((answer: Answer) => void) | undefined, stopped: string | undefined, space: number | undefined;
  /** Nothing is asked from here on: who waits is told why, and the script that it is over. */
  const stop = (why: string) => {
    stopped ??= why;
    for (const done of [waiting, ...asks.splice(0).map((each) => each.done)]) done?.({ error: why });
    waiting = undefined;
    asked?.();
  };
  // The script comes with what it did and stays on the line for what is next.
  const line = Deno.serve({ hostname: "127.0.0.1", port: 0, onListen: () => {} }, async (request) => {
    if (new URL(request.url).pathname !== `/${key}`) return new Response(null, { status: 404 });
    const answer = await request.json();
    space ??= answer.space;
    waiting?.(answer);
    waiting = undefined;
    if (!asks.length && stopped === undefined) await new Promise<void>((done) => { asked = done; });
    const next = asks.shift();
    if (!next) return Response.json({});
    waiting = next.done;
    return Response.json({ what: next.what, its: next.its });
  });
  const given = { address: `http://127.0.0.1:${line.addr.port}/${key}`, name: SPACE, width, height, standIns: STAND_INS };
  let failed: Error | undefined;
  const ran = script(command, `const given = ${JSON.stringify(given)};\n${await Deno.readTextFile(new URL("driver.js", import.meta.url))}`)
    .then(() => stop("ego-browser's run is over"), (error) => { failed = error; stop(error.message); });
  const page = new Page(async (what, ...its) => {
    if (stopped !== undefined) throw new Error(stopped);
    const { value, error } = await new Promise<Answer>((done) => { asks.push({ what, its, done }); asked?.(); });
    if (error !== undefined) throw new Error(error);
    return value;
  });
  try {
    const value = await use(page);
    await page.ask("end");
    stop("the page is closed");
    await ran;
    if (failed) throw failed;
    // In a run of its own, as the guide wants it, and only the very space that was opened.
    await script(command, `const known = (await listTaskSpaces()).find((each) => each.id === ${JSON.stringify(space)});
if (known?.name !== ${JSON.stringify(SPACE)} || known.ownership !== "agent") throw new Error("the space is not the site's any more: it was left alone");
await (await useTaskSpace(known.name)).finish({ keep: [] });`);
    return value;
  } finally {
    stop("the page is closed");
    await ran;
    await line.shutdown();
  }
}

/** Has ego-browser run a script to its end; fails with what it said where that did not go well. */
async function script(command: string, source: string) {
  const child = new Deno.Command(command, { args: ["nodejs"], stdin: "piped", stdout: "piped", stderr: "piped" }).spawn();
  const ended = child.output();
  // One that ends early takes no more; why, it says itself.
  await new Blob([source]).stream().pipeTo(child.stdin).catch(() => {});
  const { success, code, stdout, stderr } = await ended;
  if (!success) throw new Error(`ego-browser stopped with ${code}: ${new TextDecoder().decode(new Uint8Array([...stdout, ...stderr])).trim()}`);
}
