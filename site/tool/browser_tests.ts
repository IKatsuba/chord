// The built site in ego-browser. From the root: deno test -A site/tool/browser_tests.ts
// It builds into a folder of its own, serves that on loopback and removes both.
import { deepStrictEqual as same, match } from "node:assert";
import { build } from "./build.ts";
import { type Page, withPage } from "./browser.ts";
import { serve } from "./serving.ts";

// Below a base too, as a host may have the site in a folder.
const BASES = ["/", "/docs/chord/"];
const outs = BASES.map(() => Deno.makeTempDirSync({ prefix: "chord-site-built-" }));
const servers: ReturnType<typeof serve>[] = [];
Deno.test.beforeAll(async () => { for (const [i, base] of BASES.entries()) servers.push(serve(await build(base, outs[i]), base, 0)); });
Deno.test.afterAll(async () => {
  for (const server of servers) await server.shutdown();
  for (const out of outs) Deno.removeSync(out, { recursive: true });
});

const at = (path: string, base = BASES[0]) => `http://127.0.0.1:${servers[BASES.indexOf(base)].addr.port}${base}${path.slice(1)}`;
const where = (page: Page) => page.evaluate("[location.pathname, document.title]");

/** A clipboard whose answers the test gives: `writes` has each text with what grants and refuses it. While `missing` is more than 0 there is none, for as
 * many tries. With `isTwice` a key counts as two in the same turn. */
const CLIPBOARD = `(() => {
  globalThis.writes = [];
  globalThis.missing = 0;
  const its = { writeText: (text) => new Promise((grant, refuse) => writes.push({ text, grant, refuse: () => refuse(new Error("not allowed")) })) };
  Object.defineProperty(navigator, "clipboard", { get: () => missing > 0 ? void missing-- : its });
  const start = WebAssembly.instantiateStreaming;
  WebAssembly.instantiateStreaming = async (...args) => {
    const { instance } = await start(...args);
    const type = instance.exports.site_type;
    return { instance: { exports: { ...instance.exports, site_type: (...args) => { type(...args); if (globalThis.isTwice) type(...args); } } } };
  };
})()`;

/** Every recording is this one, whose steps are minutes apart: nothing goes on by itself. Without `isThere` the first two that are asked for do not
 * come, one refused by the server and one by the network, that one when `refuse` is called. `asked` has the files. */
const recorded = (isThere = true) => `(() => {
  const get = window.fetch.bind(window), row = (word) => [word.padEnd(47, ".") + "|"];
  const body = JSON.stringify({ version: 1, cols: 48, rows: 32, frames: [{ at: 0, rows: row("before") }, { at: 60000, rows: row("typed"), label: "typed hello" }, { at: 120000, rows: row("sent"), label: "enter" }, { at: 180000, rows: row("done") }] });
  globalThis.asked = [];
  window.fetch = async (path, ...args) => {
    if (!String(path).startsWith("recordings/")) return get(path, ...args);
    asked.push(path.slice(11));
    if (${isThere} || asked.length > 2) return new Response(body);
    if (asked.length === 1) return new Response(null, { status: 404 });
    await new Promise((done) => { globalThis.refuse = done; });
    throw new TypeError("no network");
  };
})()`;

/** Clicks the middle of a text on the screen, the first in a row that has `beside` too. */
async function tap(page: Page, text: string, beside = "") {
  const is = (row: string) => row.includes(text) && row.includes(beside);
  const rows = (await page.until((screen) => screen.split("\n").some(is), `"${text}"`)).split("\n"), row = rows.findIndex(is);
  await page.click(rows[row].indexOf(text) + Math.floor(text.length / 2), row);
}

Deno.test("a trap is said on the console, once, and the program is not called again", () => withPage(800, 600, async (page) => {
  // The first key goes to a program that is not there.
  await page.before(`(() => {
    const start = WebAssembly.instantiateStreaming;
    WebAssembly.instantiateStreaming = async (...args) => {
      const { instance } = await start(...args);
      globalThis.calls = 0;
      const exports = { ...instance.exports, site_type: () => { globalThis.calls++; instance.exports.site_waiting(1n); } };
      return { instance: { exports } };
    };
  })()`);
  await page.go(at("/"));
  await page.key("x");
  await page.key("y");
  await page.until(async () => (await page.console()).length > 0, "the trap on the console");
  match((await page.console())[0], /^error: the site's program stopped, trap \d+: RuntimeError/);
  same([(await page.console()).length, await page.evaluate("globalThis.calls")], [1, 1]);
}));

Deno.test("a button says what became of the last copy, and one that the browser refuses stops nothing", () => withPage(1440, 900, async (page) => {
  await page.before(CLIPBOARD);
  await page.go(at("/install"));
  await page.shows("COPY  c");
  const warnings = (n: number) => page.until(async () => (await page.console()).length === n, `warning ${n}`);
  // Refused, then no clipboard at all.
  await page.key("c");
  await page.until(async () => await page.evaluate("writes.length === 1"), "the copy");
  same((await page.screen()).includes("COPIED"), false);
  await page.evaluate("writes[0].refuse()");
  await page.shows("NOT COPIED");
  await page.evaluate("missing = 1");
  await page.shows("COPY  c");
  await page.key("c");
  await page.shows("NOT COPIED");
  same(await page.evaluate("writes.length"), 1);
  await page.shows("COPY  c");
  // Two in one turn, the first without a clipboard: the answer to the second alone counts.
  await page.evaluate("missing = 1, isTwice = true");
  await page.key("c");
  await warnings(3);
  await page.evaluate("isTwice = false, writes[1].grant()");
  same((await page.until((screen) => screen.includes("COPIED"), "the copy's word")).includes("NOT COPIED"), false);
  await page.shows("COPY  c");
  // The first is answered after the second. The panel comes after what that would have done.
  await page.key("c");
  await page.key("Right");
  await page.key("c");
  await page.until(async () => await page.evaluate("writes.length === 4"), "both copies");
  await page.evaluate("writes[3].grant()");
  await page.shows("COPIED");
  await page.evaluate("writes[2].refuse()");
  await warnings(4);
  await page.key("F1");
  same((await page.shows("Scroll to the bottom")).includes("NOT COPIED"), false);
  for (const line of await page.console()) match(line, /^warn: nothing was copied: /);
  same(await page.evaluate("writes.map((each) => each.text)"), [...Array(3).fill("brew install ikatsuba/tap/chord"), "npm i -g @chorded/chord"]);
}));

for (const base of BASES) {
  Deno.test(`under ${base} a page is there at its address, loaded anew too, and keys, taps, Back and Forward go between them`, () => withPage(1440, 900, async (page) => {
    const here = (path: string, title: string) => page.until(async () => String(await where(page)) === `${base}${path},${title}`, `${title} at ${base}${path}`);
    await page.before(recorded());
    await page.go(at("/chord/edit", base));
    await page.shows("PAUSE  space");
    await page.key("Escape");
    await here("chord", "app · chord");
    await page.key("2");
    await here("install", "install · chord");
    await page.reload();
    await page.shows("THEN / OPEN A SESSION");
    await here("install", "install · chord");
    await page.evaluate("history.back()");
    await here("chord", "app · chord");
    await page.evaluate("history.back()");
    await here("chord/edit", "edit · chord");
    await page.reload();
    await page.shows("PAUSE  space");
    await page.evaluate("history.forward()");
    await here("chord", "app · chord");
    // By the mouse, and by a finger.
    await tap(page, "02 INSTALL");
    await here("install", "install · chord");
    await page.swipe(...await place(page, "01 APP"), 0, 0);
    await here("chord", "app · chord");
    same(await page.console(), []);
  }));

  Deno.test(`under ${base} a former address leads home, and Back goes past it`, () => withPage(1440, 900, async (page) => {
    await page.before(recorded());
    await page.go(at("/install", base));
    await page.go(at("/chord_tui/markdown", base));
    await page.shows("FIG. 1 / CHORD AT WORK, RECORDED");
    same(await where(page), [base, "chord"]);
    await page.evaluate("history.back()");
    await page.shows("THEN / OPEN A SESSION");
    same(await where(page), [`${base}install`, "install · chord"]);
    await page.evaluate("history.forward()");
    await page.shows("FIG. 1 / CHORD AT WORK, RECORDED");
    same([await where(page), await page.console()], [[base, "chord"], []]);
  }));
}

Deno.test("at 1440x900 the site draws and takes keys, clicks, the wheel, a new size, Back, a link and a copy", () => withPage(1440, 900, async (page) => {
  await page.before(recorded());
  await page.go(at("/"));
  await page.shows("► EDIT · 3:00 · W PLAYS");
  same([await where(page), (await page.screen()).split("\n").length], [["/", "chord"], 56]);
  // Down to the end and up again: the nav stays, the footer comes and goes.
  await page.wheel(60);
  await page.shows("DRAWN BY WTERM");
  await page.key("Home");
  await page.until((screen) => !screen.includes("DRAWN BY WTERM") && screen.includes("02 INSTALL"), "the top");
  await page.key("w");
  await page.shows("SPACE PAUSES");
  await page.key("F1");
  await page.shows("Scroll to the bottom");
  await page.key("F1");
  await page.until((screen) => !screen.includes("Scroll to the bottom"), "the page without its panel");
  await page.key("g");
  await page.until(async () => (await page.evaluate("seen.opened.length")) === 1, "the link");
  same(await page.evaluate("seen.opened"), ["https://github.com/IKatsuba/chord"]);
  await tap(page, "02 INSTALL");
  await page.until(async () => (await where(page))[0] === "/install", "the install page");
  same(await where(page), ["/install", "install · chord"]);
  await page.key("c");
  await page.shows("COPIED");
  await page.evaluate("history.back()");
  await page.until(async () => (await where(page))[1] === "chord", "Back");
  await page.resize(390, 844);
  await page.shows("MENU m");
  same([await page.console(), await page.evaluate("seen.copied")], [[], ["brew install ikatsuba/tap/chord"]]);
}));

Deno.test("at 390x844 the site draws, its menu opens by a tap, and a recording plays", () => withPage(390, 844, async (page) => {
  await page.before(recorded());
  await page.go(at("/"));
  await tap(page, "WATCH IT RUN");
  await page.shows("TAP PAUSES");
  await page.key("Space");
  await page.shows("TAP PLAYS");
  same((await page.screen()).split("\n").length, 52);
  await tap(page, "MENU m");
  await tap(page, "01 APP");
  await page.until(async () => (await where(page))[0] === "/chord", "the app's page");
  await page.key("Escape");
  await page.until(async () => (await where(page))[0] === "/", "home");
  await page.resize(1440, 900);
  await page.shows("02 INSTALL");
  same([await page.console(), await page.evaluate("seen.opened")], [[], []]);
}));

Deno.test("on chord's page the live screens take keys and taps, and the plan goes on", () => withPage(1440, 900, async (page) => {
  await page.go(at("/chord"));
  await page.shows("FIG. 01 LIVE · PRESS P");
  await page.key("p");
  await page.shows("ESC LEAVES");
  for (const key of ["h", "1", "Enter"]) await page.key(key);
  await page.shows("› h1  ·  sent, no agent to answer");
  // A letter right after Escape would be alt with it, as in any terminal.
  await page.key("Escape");
  await page.shows("ENTER TRIES IT");
  await page.key("a");
  await page.shows("LIVE · PERMISSION");
  await page.key("Escape");
  await page.shows("Rejected  ·  r ask again");
  await tap(page, "r ask again");
  await page.shows("Do you want to proceed?");
  await page.key("ctrl+q");
  await page.key("l");
  // wterm's text follows what it draws only once that rests for 150 ms, which the working line does not: it does when the plan is done.
  await page.until((screen) => screen.includes("Plan · 3 of 3 done") && screen.includes("LIVE · PLAN"), "the end of the plan", 20_000);
  same([await page.console(), await page.evaluate("seen.opened")], [[], []]);
}));

Deno.test("on a phone a live screen is entered and left by taps, and a row of the index opens its page", () => withPage(390, 844, async (page) => {
  await page.go(at("/chord"));
  await page.key("a");
  await page.shows("LIVE · PERMISSION");
  await tap(page, "2. Always allow");
  await tap(page, " esc ");
  await page.shows("Rejected  ·  r ask again");
  await tap(page, "TAP TO LEAVE");
  await page.shows("FIG. 02 LIVE · TAP TO TRY");
  await page.key("End");
  await page.shows("  02  TEAM");
  same(await page.evaluate(`performance.getEntriesByType("resource").filter((each) => each.name.includes("recordings/")).length`), 0);
  await tap(page, "  02  TEAM");
  await page.until(async () => (await where(page))[0] === "/chord/team", "the recording's page");
  same([await page.console(), await page.evaluate("seen.opened")], [[], []]);
}));

Deno.test("the first tap after the window shrinks lands on what it hits", () => withPage(390, 844, async (page) => {
  await page.go(at("/chord"));
  // The keys go to wterm's field at the caret, here far down the window; it is still there when the next tap gives it the focus.
  await page.key("p");
  await page.shows("TAP TO LEAVE");
  await page.resize(390, 500);
  await page.until((screen) => screen.split("\n").length === 31 && screen.includes("TAP TO LEAVE"), "the lower window");
  await tap(page, "TAP TO LEAVE");
  await page.shows("FIG. 01 LIVE · TAP TO TRY");
  same(await page.evaluate(`document.querySelector("#terminal").scrollTop`), 0);
  same(await page.console(), []);
}));

Deno.test("each recording has a page of its own that plays the file it is given", () => withPage(1440, 900, async (page) => {
  const names = [...Deno.readDirSync(new URL("../recordings", import.meta.url))].flatMap(({ name }) => name.match(/^(.+)\.120x36\.rec\.json$/)?.[1] ?? []);
  for (const name of names) {
    await page.go(at(`/chord/${name}`));
    // A clock, or the word of one that is still: the clock may go on, so it is not looked at as a whole.
    await page.until((screen) => /\d:\d\d \/ \d+:\d\d|STILL/.test(screen), `${name}'s bar`);
    same([await where(page), await page.evaluate(`performance.getEntriesByType("resource").filter((each) => each.name.includes("recordings/")).map((each) => each.name.split("/").at(-1))`), await page.console()],
      [[`/chord/${name}`, `${name} · chord`], [`${name}.120x36.rec.json`], []]);
  }
}));

Deno.test("on a phone taps pause a recording, step it and go to the next", () => withPage(390, 844, async (page) => {
  await page.before(recorded());
  await page.go(at("/chord/team"));
  await page.shows("PAUSE  space");
  await tap(page, "before...");
  await page.shows("❚❚  0:0");
  await tap(page, "STEP  →");
  await page.shows("❚❚  1:00 / 3:00 · TYPED HELLO");
  // The phone's own key, not the button.
  await tap(page, " → ", " enter ");
  await page.shows("❚❚  2:00 / 3:00 · ENTER");
  await tap(page, "STEP  ←");
  await page.shows("STEP 1 OF 2");
  await tap(page, "NEXT  n");
  await page.until(async () => (await where(page))[0] === "/chord/proposal", "the next page");
  await page.shows("PAUSE  space");
  same(await page.evaluate("asked"), ["team.48x32.rec.json", "proposal.48x32.rec.json"]);
  await tap(page, "INDEX  esc");
  await page.until((screen) => /PROPOSAL.*ENTER (PLAYS|SHOWS)/.test(screen), "its row in the index");
  same([await page.console(), await page.evaluate("seen.opened")], [[], []]);
}));

Deno.test("where a recording is cut, Shift with the arrows and the buttons pan it", () => withPage(320, 568, async (page) => {
  await page.before(recorded());
  await page.go(at("/chord/edit"));
  await page.until((screen) => /before\.+›/.test(screen), "the cut edge");
  await page.key("shift+Right");
  await page.until((screen) => /‹\.*\|/.test(screen), "the other edge");
  await page.key("End");
  await tap(page, "PAN  shift ←");
  await page.key("Home");
  await page.until((screen) => /before\.+›/.test(screen), "the first columns");
  same(await page.console(), []);
}));

Deno.test("a recording that does not come says so, and comes when it is asked for again", () => withPage(1440, 900, async (page) => {
  await page.before(recorded(false));
  await page.go(at("/chord/edit"));
  await page.shows("COULDN'T LOAD THIS RECORDING.");
  await page.key("r");
  // The first refusal is to be off the screen, or it is taken for the second, whose button is not there yet.
  await page.until((screen) => screen.includes("LOADING…") && !screen.includes("TRY AGAIN"), "the second try");
  await page.evaluate("refuse()");
  await tap(page, "TRY AGAIN");
  await page.shows("PAUSE  space");
  same([await page.evaluate("asked"), await page.console()], [Array(3).fill("edit.120x36.rec.json"), []]);
}));

Deno.test("FIG. 1 is paused by a tap and goes by steps", () => withPage(1440, 900, async (page) => {
  await page.before(recorded());
  await page.go(at("/"));
  await page.shows("► EDIT · 3:00 · W PLAYS");
  await page.key("w");
  await page.shows("SPACE PAUSES");
  await tap(page, "before...");
  await page.shows("SPACE PLAYS");
  await page.key("Right");
  await page.shows("STEP 1 OF 2");
  await page.key("h");
  await page.until((screen) => !screen.includes("STEP 1 OF 2") && screen.includes("SPACE PLAYS"), "the beginning");
  same(await page.console(), []);
}));

/** The row where a text stands, and its column. */
async function place(page: Page, text: string): Promise<[number, number]> {
  const rows = (await page.shows(text)).split("\n"), row = rows.findIndex((row) => row.includes(text));
  return [rows[row].indexOf(text), row];
}

/** A finger goes down on a text and `rows` of the page up or, below 0, down: exactly so many go by. */
async function swiped(page: Page, text: string, rows: number) {
  const [col, row] = await place(page, text);
  await page.swipe(col + 1, row, 3, -rows * 16 - Math.sign(rows) * 4);
  await page.until((screen) => screen.split("\n")[row - rows]?.includes(text), `"${text}" ${rows} rows further up`);
}

Deno.test("a swipe scrolls a recording's page and home and taps nothing, a finger that trembles taps", () => withPage(390, 640, async (page) => {
  await page.before(recorded());
  await page.go(at("/chord/team"));
  const [col, row] = await place(page, "before...");
  await page.swipe(col + 2, row, 4, 6);
  await swiped(page, "before...", 4);
  await swiped(page, "before...", -4);
  // Away and back to the cell where it began.
  const [x, y] = await page.at(col + 2, row);
  await page.touch(["touchStart", [[x, y]]], ["touchMove", [[x, y - 40]]], ["touchMove", [[x, y]]], ["touchEnd", []]);
  await page.key("End");
  await page.shows("PLAY   space");
  await swiped(page, "STEP  →", -3);
  await page.key("End");
  await page.until((screen) => screen.includes("PLAY   space") && !screen.includes("STEP 1 OF 2"), "the recording as it was");
  await page.resize(390, 844);
  await page.go(at("/"));
  await swiped(page, "WATCH IT RUN", 10);
  await swiped(page, "MANY AGENTS", 5);
  await page.shows("EDIT · 3:00 · TAP PLAYS");
  await swiped(page, "done...", 4);
  await swiped(page, "done...", -4);
  await page.shows("EDIT · 3:00 · TAP PLAYS");
  await page.swipe(...await place(page, "done..."), 0, 0);
  await page.shows("TAP PAUSES");
  same([await where(page), await page.console(), await page.evaluate("seen.opened")], [["/", "chord"], [], []]);
}));

Deno.test("a swipe scrolls chord's page, also over an entered live screen, which keeps the keys, and nothing under the panel of F1", () => withPage(390, 844, async (page) => {
  await page.go(at("/chord"));
  await swiped(page, "FIG. 01 LIVE · TAP TO TRY", 5);
  await swiped(page, "FIG. 01 LIVE · TAP TO TRY", -3);
  await page.swipe(...await place(page, "FIG. 01 LIVE · TAP TO TRY"), 0, 0);
  await page.shows("TAP TO LEAVE");
  await swiped(page, "TAP TO LEAVE", 2);
  await page.key("h");
  await page.key("Enter");
  await page.shows("sent, no agent to answer");
  await page.key("ctrl+q");
  await page.shows("FIG. 01 LIVE · TAP TO TRY");
  await page.key("F1");
  const before = await page.shows("Scroll to the bottom");
  const [col, row] = await place(page, "FIG. 01 LIVE · TAP TO TRY");
  for (const from of [row, (await place(page, "Scroll to the bottom"))[1]]) await page.swipe(col, from, 0, -100);
  // The next key is answered after what a swipe would have done.
  await page.key("F1");
  await page.until((screen) => !screen.includes("Scroll to the bottom") && screen.split("\n")[row] === before.split("\n")[row], "the page where it was");
  same([await where(page), await page.console()], [["/chord", "app · chord"], []]);
}));

Deno.test("on a phone a finger copies a command, and one that goes on from the button or the card scrolls and does neither", () => withPage(390, 844, async (page) => {
  await page.go(at("/install"));
  const [col] = await place(page, "COPY  c");
  await swiped(page, "COPY  c", 5);
  await swiped(page, "ikatsuba/tap/chord", 4);
  // The one under it, which is not selected.
  await page.until((screen) => screen.includes("$ npm"), "the next card");
  const rows = (await page.screen()).split("\n");
  await page.swipe(col, rows.findIndex((each) => each.startsWith("  NPM ")), 0, 0);
  await page.shows("COPIED");
  same([await page.evaluate("seen.copied"), await page.console()], [["npm i -g @chorded/chord"], []]);
}));

Deno.test("a sideways swipe pans a recording that is cut, cell by cell, and scrolls nothing", () => withPage(320, 568, async (page) => {
  await page.before(recorded());
  await page.go(at("/chord/edit"));
  await page.until((screen) => /before\.+›/.test(screen), "the cut edge");
  const [, row] = await place(page, "before...");
  await page.swipe(20, row, -7 * 3 - 2, 5);
  await page.until((screen) => /^ ‹re\.+›/.test(screen.split("\n")[row]), "three columns further");
  // From the scrollbar's column nothing goes; the next swipe is the one that does.
  await page.swipe(44, row, -7 * 2, 0);
  await page.swipe(20, row, -7 - 2, 0);
  await page.until((screen) => /^ ‹e\.+›/.test(screen.split("\n")[row]), "one column further");
  await page.swipe(20, row, -200, 40);
  await page.until((screen) => /^ ‹\.+\|/.test(screen.split("\n")[row]), "the other edge");
  await page.swipe(10, row, 200, 0);
  await page.until((screen) => /^ before\.+›/.test(screen.split("\n")[row]), "the first columns");
  await page.key("End");
  await page.shows("PAUSE  space");
  same(await page.console(), []);
}));
