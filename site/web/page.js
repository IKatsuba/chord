// Carries bytes between wterm, the browser and the program; what they mean is the program's (site/web.blood).
import { WTerm } from "@wterm/dom";

const params = new URLSearchParams(location.search);
// ?cols=&rows= fix the grid, for captures.
const fixed = params.has("cols") && params.has("rows");
const element = document.getElementById("terminal");
if (fixed) element.classList.add("fixed");
await Promise.all([document.fonts.load('400 14px "JetBrains Mono"'), document.fonts.load('700 14px "JetBrains Mono"')]);

// wterm tells its size before there is a program: that one is asked for when it begins.
let program, timer, busy = false, stopped = false;
const told = [];
const term = new WTerm(element, {
  renderer: "webgl",
  autoResize: !fixed,
  ...(fixed ? { cols: Number(params.get("cols")), rows: Number(params.get("rows")) } : {}),
  onData: (data) => tell(() => lend(data, (at, n) => wasm.site_type(program, at, n))),
  onResize: (cols, rows) => tell(() => wasm.site_resize(program, cols, rows)),
});
const [{ instance }] = await Promise.all([WebAssembly.instantiateStreaming(fetch("site.wasm")), term.init()]);
const wasm = instance.exports;

/** Calls `use` with a text or bytes in the program's memory. */
function lend(what, use) {
  const bytes = typeof what === "string" ? new TextEncoder().encode(what) : what;
  if (!bytes.length) return use(0, 0);
  const at = wasm.blood_alloc(bytes.length, 16) >>> 0;
  if (!at) throw new Error("no memory for the site's program");
  new Uint8Array(wasm.memory.buffer).set(bytes, at);
  const answer = use(at, bytes.length);
  wasm.blood_free(at, bytes.length);
  return answer;
}

/** Tells the program something and lets it go on. What comes while it does, as wterm answers a question at once, waits for its turn. */
function tell(what) {
  if (program === undefined || stopped) return;
  told.push(what);
  if (busy) return;
  busy = true;
  try {
    while (told.length) { told.shift()(); turn(); }
  } catch (error) { stop(error); }
  busy = false;
}

function turn() {
  clearTimeout(timer);
  const wait = wasm.site_turn(program, performance.now(), Date.now());
  if (wait >= 0) timer = setTimeout(() => tell(() => {}), Math.min(wait, 2 ** 31 - 1));
  const n = wasm.site_waiting(program) >>> 0;
  if (!n) return;
  const at = wasm.blood_alloc(n, 16) >>> 0;
  if (!at) throw new Error("no memory for the site's program");
  wasm.site_take(program, at, n);
  const bytes = new Uint8Array(wasm.memory.buffer).slice(at, at + n);
  wasm.blood_free(at, n);
  const sizes = new DataView(bytes.buffer);
  for (let i = 0; i < n;) {
    const size = sizes.getUint32(i + 1, true);
    // What the browser refuses, as a page without a clipboard does, is no reason to stop.
    try { carry[String.fromCharCode(bytes[i])](bytes.subarray(i + 5, i + 5 + size)); } catch (error) { console.warn("the browser refused:", error); }
    i += 5 + size;
  }
}

let copies = 0;
const text = (bytes) => new TextDecoder().decode(bytes);
const carry = {
  w: (bytes) => term.write(bytes),
  t: (bytes) => { document.title = text(bytes); },
  p: (bytes) => history.pushState(null, "", text(bytes)),
  r: (bytes) => history.replaceState(null, "", text(bytes)),
  o: (bytes) => { window.open(text(bytes), "_blank", "noopener"); },
  c: async (bytes) => {
    const nth = ++copies;
    let isThere = false;
    // A page that is not secure has no clipboard at all.
    try { await navigator.clipboard.writeText(text(bytes)); isThere = true; } catch (error) { console.warn("nothing was copied:", error); }
    // Another may be asked for before this gets its turn.
    tell(() => { if (nth === copies) wasm.site_copied(program, isThere); });
  },
  f: async (bytes) => {
    const file = text(bytes);
    let body;
    try {
      const answer = await fetch(`recordings/${file}`);
      if (answer.ok) body = new Uint8Array(await answer.arrayBuffer());
    } catch { /* told as not there */ }
    tell(() => lend(file, (at, n) => lend(body ?? "", (from, size) => wasm.site_fetched(program, at, n, from, size, body !== undefined))));
  },
};

/** After a trap the program's memory may be anything: it is not called again, and what stands on the screen stays. */
function stop(error) {
  stopped = true;
  clearTimeout(timer);
  const code = new DataView(wasm.memory.buffer).getUint32(wasm.__blood_last_trap_ptr(), true);
  console.error(`the site's program stopped${code ? `, trap ${code}` : ""}:`, error);
}

wasm.__wasm_call_ctors();
try {
  program = lend(new URL(document.baseURI).pathname, (base, n) => lend(location.pathname, (path, size) => wasm.site_new(base, n, path, size, term.cols, term.rows)));
} catch (error) { stop(error); }

// wterm 0.6.0 hears no touch: the wheel events it does hear are made here of a finger's movement, a row at a time (the owner's answer, Q547). Sideways
// it reports nothing that cellkit passes on, so the program is told itself. The whole swipe counts for the cell where it began.
let swipe;
element.addEventListener("touchstart", (event) => {
  swipe?.abort();
  // Two fingers are the browser's.
  if (event.touches.length > 1) return;
  const ended = swipe = new AbortController();
  const { clientX: x, clientY: y } = event.touches[0], { left, top, height } = element.querySelector(".term-row").getBoundingClientRect();
  const width = parseFloat(element.style.getPropertyValue("--term-cell-width"));
  let axis, done = 0;
  const follow = (touch) => {
    const right = touch.clientX - x, down = touch.clientY - y;
    // Less than a cell is a finger that trembles. What it did more of by then is the way for the whole swipe.
    if (!axis && Math.abs(right) < width && Math.abs(down) < height) return;
    axis ??= Math.abs(right) > Math.abs(down) ? "x" : "y";
    const cells = Math.trunc(axis === "x" ? -right / width : -down / height), by = cells - done;
    done = cells;
    if (axis === "x") { if (by) tell(() => wasm.site_pan(program, Math.floor((x - left) / width), Math.floor((y - top) / height), by)); return; }
    for (let i = Math.abs(by); i > 0; i--) element.dispatchEvent(new WheelEvent("wheel", { deltaY: Math.sign(by) * height, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  };
  // On what was touched: wterm may take that out of the page meanwhile, and its events come to nothing else.
  const on = (kind, does) => event.target.addEventListener(kind, does, { passive: false, signal: ended.signal });
  on("touchmove", (event) => follow(event.changedTouches[0]));
  on("touchend", (event) => {
    follow(event.changedTouches[0]);
    // Or the browser would make a click of a short one.
    if (axis) event.preventDefault();
    ended.abort();
  });
  on("touchcancel", () => ended.abort());
}, { passive: true });
addEventListener("popstate", () => tell(() => lend(location.pathname, (at, n) => wasm.site_went(program, at, n))));
tell(() => {});
term.focus();
