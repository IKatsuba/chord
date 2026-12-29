import { deepStrictEqual as same, ok } from "node:assert";
import { build } from "./build.ts";
import { withPage } from "./browser.ts";
import { addressOn, serve } from "./serving.ts";

Deno.test("tester: a nested build carries requests and survives resize and Escape", async () => {
  const base = "/docs/chord/";
  const out = await Deno.makeTempDir({ prefix: "chord-site-nested-" });
  let server: ReturnType<typeof serve> | undefined;
  try {
    await build(base, out);
    for (const file of ["NOTICES.txt", "fonts/OFL.txt", "wterm/core/LICENSE", "wterm/dom/LICENSE"]) {
      ok((await Deno.readTextFile(out + "/" + file)).trim(), file);
    }
    await Deno.mkdir(out + "/recordings", { recursive: true });
    await Deno.writeFile(out + "/recordings/tester.bin", new Uint8Array([0, 255, 7]));
    server = serve(out, base, 0);
    const url = addressOn(server.addr.port, base + "chord/team");
    await withPage(1440, 900, async (page) => {
      // Append three requests to the first real screen and observe the reply at the Wasm boundary.
      await page.before(`(() => {
        const start = WebAssembly.instantiateStreaming;
        WebAssembly.instantiateStreaming = async (...args) => {
          const { instance } = await start(...args);
          const wasm = instance.exports;
          const part = (kind, text) => {
            const bytes = new TextEncoder().encode(text);
            return [kind.charCodeAt(0), bytes.length, 0, 0, 0, ...bytes];
          };
          const extra = [...part("c", "🎻"), ...part("o", "/local"), ...part("f", "tester.bin")];
          const view = (at, n) => new Uint8Array(wasm.memory.buffer, at, n);
          const exports = { ...wasm,
            site_waiting: (p) => wasm.site_waiting(p) + extra.length,
            site_take: (p, at, n) => {
              wasm.site_take(p, at, n - extra.length);
              view(at + n - extra.length, extra.length).set(extra);
              extra.length = 0;
            },
            site_fetched: (p, at, n, from, size, found) => {
              const file = new TextDecoder().decode(view(at, n));
              if (file === "tester.bin") globalThis.reply = [file, [...view(from, size)], found];
              wasm.site_fetched(p, at, n, from, size, found);
            },
          };
          return { instance: { exports } };
        };
      })()`);
      await page.go(url);
      await page.until(async () => await page.evaluate("!!globalThis.reply"), "file reply");
      same(await page.evaluate("[document.title, seen.copied, seen.opened, reply]"),
        ["team · chord", ["🎻"], ["/local"], ["tester.bin", [0, 255, 7], true]]);
      const rows = (await page.screen()).split("\n").length;
      await page.resize(390, 844);
      await page.until((screen) => screen.split("\n").length < rows, "fewer rows");
      await page.key("Escape");
      await page.until(async () => await page.evaluate("document.title === 'app · chord'"), "parent page");
      same(await page.evaluate("location.pathname"), base + "chord");
      same(await page.console(), []);
    });
  } finally {
    try { await server?.shutdown(); } finally { await Deno.remove(out, { recursive: true }); }
  }
});

Deno.test("tester: START on a short phone lists four picks and can ask again without leaving the app", async () => {
  const out = await Deno.makeTempDir({ prefix: "chord-site-start-" });
  let server: ReturnType<typeof serve> | undefined;
  try {
    server = serve(await build("/", out), "/", 0);
    const url = addressOn(server.addr.port, "/chord");
    await withPage(390, 500, async (page) => {
      await page.go(url);
      await page.key("s");
      await page.shows("LIVE · START");
      await page.key("F1");
      await page.shows("1/2/3/4");
      await page.key("F1");
      await page.shows("/workspace/demo");
      await page.key("4");
      await page.shows("Picked cursor  ·  r ask again");
      await page.key("r");
      await page.key("Escape");
      await page.shows("Canceled  ·  r ask again");
      await page.key("Escape");
      await page.shows("ENTER TRIES IT");
      same(await page.evaluate("[location.pathname, seen.copied, seen.opened]"), ["/chord", [], []]);
      same(await page.console(), []);
    });
  } finally {
    try { await server?.shutdown(); } finally { await Deno.remove(out, { recursive: true }); }
  }
});

Deno.test("tester: both TAP TO OPEN rows on a phone lead to their own page", async () => {
  const out = await Deno.makeTempDir({ prefix: "chord-site-home-" });
  let server: ReturnType<typeof serve> | undefined;
  try {
    server = serve(await build("/", out), "/", 0);
    const url = addressOn(server.addr.port, "/");
    await withPage(390, 844, async (page) => {
      for (const [index, path] of ["/chord", "/install"].entries()) {
        await page.go(url);
        await page.shows("WATCH IT RUN");
        await page.key("End");
        await page.shows("DRAWN BY WTERM");
        await page.swipe(15, 10, 0, 320);
        const label = "TAP TO OPEN";
        const screen = await page.until((s) => s.split(label).length === 3, "both section links");
        const rows = screen.split("\n");
        const y = rows.flatMap((row, i) => row.includes(label) ? [i] : [])[index];
        await page.swipe(rows[y].indexOf(label), y, 0, 0);
        await page.until(async () => await page.evaluate("location.pathname") === path, path);
        same(await page.console(), []);
      }
    });
  } finally {
    try { await server?.shutdown(); } finally { await Deno.remove(out, { recursive: true }); }
  }
});
