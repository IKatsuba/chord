// What browser.ts has ego-browser run: it opens the site's own task space there and does what it is asked over loopback, one thing at a time.
// `given` stands before it: ego-browser's scripts see no arguments and no environment.
const { address, name, width, height, standIns } = given;
const known = (await listTaskSpaces()).find((each) => each.name === name);
if (known && known.ownership !== "agent") throw new Error(`the person has the space "${name}" (${known.ownership}): nothing was touched`);
const task = known ? await useTaskSpace(name) : await createTaskSpace(name);
const page = task.page("p1");

const size = (width, height) => page.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
const before = async (source) => { scripts.push((await page.cdp("Page.addScriptToEvaluateOnNewDocument", { source })).identifier); };
const scripts = [];
const does = {
  size, before,
  go: (url) => page.goto(url),
  reload: () => page.reload(),
  evaluate: async (expression) => {
    const { result, exceptionDetails } = await page.cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  },
  key: (key) => page.keyboard.press(key),
  click: (x, y) => page.mouse.click(x, y, { label: "tap a cell of the site" }),
  wheel: async (x, y, by, times) => {
    await page.mouse.move(x, y, { label: "scroll the site's page" });
    for (let i = 0; i < times; i++) await page.mouse.wheel(0, by, { label: "scroll the site's page" });
  },
  // `steps` are kinds of CDP, each with the places of the fingers that are down after it.
  touch: async (steps) => {
    await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
    try {
      for (const [type, fingers] of steps) await page.cdp("Input.dispatchTouchEvent", { type, touchPoints: fingers.map(([x, y], id) => ({ x, y, id })) });
    } finally { await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: false }); }
  },
  // A still page in a space that is not in front draws no frame, and a screenshot waits for one: a cell in the corner moves meanwhile.
  shot: async (path) => {
    await page.evaluate(() => new Promise((done) => {
      const mover = document.createElement("i");
      mover.id = "mover";
      mover.style.cssText = "position: fixed; right: 0; bottom: 0; width: 1px; height: 1px; background: #0c0c0c";
      document.body.append(mover);
      mover.animate([{ transform: "none" }, { transform: "translateX(1px)" }], { duration: 200, iterations: Infinity });
      requestAnimationFrame(() => requestAnimationFrame(done));
    }));
    try { return await page.screenshot({ path }); } finally { await page.evaluate(() => document.getElementById("mover").remove()); }
  },
  end: async () => {
    for (const identifier of scripts) await page.cdp("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    await page.cdp("Emulation.clearDeviceMetricsOverride");
  },
};

await page.cdp("Page.enable");
await before(standIns);
await size(width, height);
let answer = { space: task.spaceId };
for (;;) {
  const { what, its } = await (await fetch(address, { method: "POST", body: JSON.stringify(answer) })).json();
  // Nothing more is wanted. After "end" that is the whole of it; before it something went wrong, and all stays as it is.
  if (!what) break;
  try { answer = { value: await does[what](...its) }; } catch (error) { answer = { error: String(error?.message ?? error) }; }
}
