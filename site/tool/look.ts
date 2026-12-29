// A look at the built site in ego-browser. From the root, after `build.ts build`, and one at a time:
//   deno run -A site/tool/look.ts [--dir=build/site] [--path=/] [--size=1440x900] STEP...
// The steps go in order: key:NAME (a character, Escape, Enter, Tab, Space, F1, Up, Down, PageUp, PageDown, Home, End, ctrl+q, shift+Left), click:COL,ROW and
// wheel:ROWS (cells from 0, down where more than 0), swipe:COL,ROW,RIGHT,DOWN (a finger from a cell, by pixels; 0,0 is a tap), size:WxH, wait:MS, text (prints the screen) and shot:/FILE.png. In the end it prints the address,
// the title, and what the page copied, opened and said on its console.
import { withPage } from "./browser.ts";
import { addressOn, serve } from "./serving.ts";

const given = (name: string) => Deno.args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const pair = (text: string) => {
  const [a, b] = text.split(/[x,]/).map(Number);
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error(`two numbers are wanted, not ${text}`);
  return [a, b] as const;
};
const server = serve(given("dir") ?? "build/site", "/", 0);
try {
  const address = addressOn(server.addr.port, given("path") ?? "/");
  await withPage(...pair(given("size") ?? "1440x900"), async (page) => {
    await page.go(address);
    for (const step of Deno.args.filter((arg) => !arg.startsWith("--"))) {
      const [what, its] = [step.split(":")[0], step.slice(step.indexOf(":") + 1)];
      if (what === "key") await page.key(its);
      else if (what === "click") await page.click(...pair(its));
      else if (what === "wheel") await page.wheel(Number(its));
      else if (what === "swipe") {
        const [col, row, right, down] = its.split(",").map(Number);
        await page.swipe(col, row, right, down);
      } else if (what === "size") await page.resize(...pair(its));
      else if (what === "wait") await new Promise((done) => setTimeout(done, Number(its)));
      else if (what === "text") console.log(await page.screen());
      else if (what === "shot") { await page.shot(its); console.log(`shot ${its}`); }
      else throw new Error(`no such step: ${step}`);
      // Time for a frame, and for wterm's text to follow what it draws.
      await new Promise((done) => setTimeout(done, 250));
    }
    const { copied, opened } = await page.evaluate("globalThis.seen");
    console.log(JSON.stringify({ address: await page.evaluate("location.pathname"), title: await page.evaluate("document.title"), copied, opened, console: await page.console() }, null, 1));
  });
} finally { await server.shutdown(); }
