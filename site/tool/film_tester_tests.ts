import { deepStrictEqual as same } from "node:assert";
import { build } from "./build.ts";
import { withPage } from "./browser.ts";
import { addressOn, serve } from "./serving.ts";

Deno.test("tester: returning to desktop while both recordings are in flight uses the original request", async () => {
  const out = await Deno.makeTempDir({ prefix: "chord-site-film-" });
  let server: ReturnType<typeof serve> | undefined;
  try {
    await build("/", out);
    // Keep playback running even if the shipped edit becomes a still.
    const frames = [{ at: 0, rows: ["first"] }, { at: 60000, rows: ["last"] }];
    for (const [cols, rows] of [[120, 36], [48, 32]]) {
      await Deno.writeTextFile(out + `/recordings/edit.${cols}x${rows}.rec.json`, JSON.stringify({ version: 1, cols, rows, frames }));
    }
    server = serve(out, "/", 0);
    const url = addressOn(server.addr.port, "/");
    await withPage(1440, 900, async (page) => {
      // Hold the real responses until the window has changed size twice.
      await page.before(`(() => {
        const get = window.fetch.bind(window);
        globalThis.files = [];
        globalThis.releaseFile = [];
        window.fetch = async (path, ...args) => {
          if (!String(path).startsWith("recordings/")) return get(path, ...args);
          files.push(path);
          const response = get(path, ...args);
          await new Promise(done => releaseFile.push(done));
          return response;
        };
      })()`);
      await page.go(url);
      await page.until(async () => await page.evaluate("files.length === 1"), "desktop request");
      await page.resize(390, 844);
      await page.until(async () => await page.evaluate("files.length === 2"), "phone request");
      await page.shows("MENU m");
      await page.resize(1440, 900);
      await page.shows("02 INSTALL");
      await page.key("w");
      await page.shows("EDIT · LOADING");
      await page.evaluate("releaseFile[1]()");
      await page.evaluate("releaseFile[0]()");
      await page.shows("SPACE PAUSES");
      same(await page.evaluate("files"), ["recordings/edit.120x36.rec.json", "recordings/edit.48x32.rec.json"]);
      same(await page.console(), []);
    });
  } finally {
    try { await server?.shutdown(); } finally { await Deno.remove(out, { recursive: true }); }
  }
});

Deno.test("tester: a menu, a cancelled touch and a pinch leave the recording alone, and swiping a key or button scrolls", async () => {
  const out = await Deno.makeTempDir({ prefix: "chord-site-touch-" });
  let server: ReturnType<typeof serve> | undefined;
  try {
    await build("/", out);
    const line = "0123456789".repeat(4) + "abcdefgh";
    const frames = [{ at: 0, rows: [line] }, { at: 60000, rows: [line] }];
    for (const name of ["team", "edit"]) {
      await Deno.writeTextFile(out + "/recordings/" + name + ".48x32.rec.json", JSON.stringify({ version: 1, cols: 48, rows: 32, frames }));
    }
    server = serve(out, "/", 0);
    const root = addressOn(server.addr.port, "/");
    await withPage(390, 844, async (page) => {
      await page.go(root + "chord/team");
      await page.shows("PAUSE  space");
      await page.key("Space");
      const start = await page.shows("PLAY   space");
      const rows = start.split("\n"), row = rows.findIndex((r) => r.includes(line));
      const [x, y] = await page.at(16, row);
      await page.key("m");
      const menu = (await page.shows("02 INSTALL")).split("\n");
      const install = menu.findIndex((r) => r.includes("02 INSTALL"));
      await page.swipe(menu[install].indexOf("INSTALL"), install, 0, -50);
      await page.swipe(16, row, 0, -60);
      await page.key("Escape");
      await page.until((screen) => !screen.includes("02 INSTALL"), "the menu closed");
      same(await page.screen(), start);

      await page.touch(["touchStart", [[x, y]]], ["touchCancel", []]);
      // A new swipe on the phone's Esc key moves the page exactly one row and stays on it.
      const keys = rows.findIndex((r) => r.includes("enter") && r.includes("esc"));
      await page.swipe(rows[keys].indexOf("esc"), keys, 0, -20);
      await page.until((screen) => screen.split("\n")[row - 1]?.includes(line), "one row up");
      const play = rows.findIndex((r) => r.includes("PLAY   space"));
      await page.swipe(rows[play].indexOf("PLAY"), play - 1, 0, 20);
      await page.until((screen) => screen === start, "back to the paused recording");
      // Pinching can zoom the browser, so no cell coordinates are used afterwards.
      await page.touch(["touchStart", [[x, y]]], ["touchStart", [[x, y], [x + 80, y]]],
        ["touchMove", [[x, y - 64], [x + 80, y + 64]]], ["touchEnd", []]);
      await page.key("F1");
      await page.shows("Scroll to the bottom");
      await page.key("F1");
      await page.until((screen) => screen === start, "the same frame and scroll position after a pinch");
      same(await page.console(), []);
    });

    await withPage(320, 844, async (page) => {
      await page.go(root);
      await page.key("End");
      const screen = await page.shows("0123456789");
      const row = screen.split("\n").findIndex((r) => r.includes("0123456789"));
      const [x, y] = await page.at(16, row);
      // The first movement chooses horizontal even though the finger then goes much further up.
      await page.touch(["touchStart", [[x, y]]], ["touchMove", [[x - 23, y]]],
        ["touchMove", [[x - 23, y - 70]]], ["touchEnd", []]);
      await page.until((s) => s.split("\n")[row]?.includes("‹456789"), "FIG. 1 moved only sideways");
      await page.key("F1");
      const panel = await page.shows("Scroll to the bottom");
      same(panel.includes("play/pause"), false);
      await page.key("F1");
      await page.shows("TAP PLAYS");
      same(await page.console(), []);
    });
  } finally {
    try { await server?.shutdown(); } finally { await Deno.remove(out, { recursive: true }); }
  }
});
