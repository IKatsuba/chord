// The build's own logic and what the server answers. From the root: deno test -A site/tool/build_tests.ts
import { strictEqual as is, deepStrictEqual as same, rejects, throws } from "node:assert";
import { compiled, fetched, isShipped, matches, pageFor, type Pinned, readied } from "./build.ts";
import { addressOn, checkedBase, filesIn, serve, served, typeOf } from "./serving.ts";

const box = async (use: (dir: string) => unknown) => {
  const dir = Deno.makeTempDirSync({ prefix: "chord-site-test-" });
  try { await use(dir); } finally { Deno.removeSync(dir, { recursive: true }); }
};

Deno.test("a path of a page is the page, a missing file is a 404, and nothing lies outside the base", () => {
  const files = new Set(["index.html", "site.wasm", "fonts/bold.woff2"]);
  for (const [path, base, file] of [
    ["/", "/", "index.html"], ["/chord/edit", "/", "index.html"], ["/site.wasm", "/", "site.wasm"], ["/fonts/bold.woff2", "/", "fonts/bold.woff2"],
    ["/fonts/thin.woff2", "/", undefined], ["/chord", "/chord/", "index.html"], ["/chord/", "/chord/", "index.html"], ["/chord/chord/edit", "/chord/", "index.html"],
    ["/chord/site.wasm", "/chord/", "site.wasm"], ["/site.wasm", "/chord/", undefined], ["/chordial", "/chord/", undefined], ["/%2e%2e/x", "/", undefined], ["/%", "/", undefined],
  ] as const) is(served(path, base, files), file, `${path} under ${base}`);
  is(typeOf("a/site.wasm"), "application/wasm");
});

Deno.test("the server gives a file with its type and 404 for one that is not there", () => box(async (dir) => {
  Deno.writeTextFileSync(`${dir}/index.html`, "page");
  Deno.writeTextFileSync(`${dir}/site.wasm`, "wasm");
  const server = serve(dir, "/", 0);
  try {
    const got = async (path: string) => { const a = await fetch(`http://127.0.0.1:${server.addr.port}${path}`); return [a.status, a.headers.get("content-type"), await a.text()]; };
    same(await got("/site.wasm"), [200, "application/wasm", "wasm"]);
    same(await got("/chord/edit"), [200, "text/html; charset=utf-8", "page"]);
    is((await got("/page.js"))[0], 404);
  } finally { await server.shutdown(); }
}));

Deno.test("a link in the folder is not served, as it may lead outside", () => box(async (dir) => {
  Deno.mkdirSync(`${dir}/site`);
  Deno.writeTextFileSync(`${dir}/outside.txt`, "outside");
  Deno.writeTextFileSync(`${dir}/site/index.html`, "page");
  Deno.symlinkSync(`${dir}/outside.txt`, `${dir}/site/link.txt`);
  Deno.symlinkSync(dir, `${dir}/site/up`);
  same(filesIn(`${dir}/site`), ["index.html"]);
}));

Deno.test("a path stays on the server it is for", () => {
  is(addressOn(8080, "/chord/edit?cols=80"), "http://127.0.0.1:8080/chord/edit?cols=80");
  is(new URL(addressOn(8080, "//example.com/@x")).host, "127.0.0.1:8080");
  for (const wrong of ["", "chord", "1/", "@example.com/", ":x@example.com/", ".example.com/", "?a", "#a", "\\\\example.com"]) throws(() => addressOn(8080, wrong), /starts with/);
});

Deno.test("a base starts and ends with a slash, and goes into the page once", () => {
  is(checkedBase("/chord/"), "/chord/");
  for (const wrong of ["", "chord", "/chord", "chord/", "//", "/a//b/"]) throws(() => checkedBase(wrong), /--base/);
  is(pageFor('<a><base href="/"></a>', '/a"$&/'), '<a><base href="/a&quot;$&amp;/"></a>');
  throws(() => pageFor("<a></a>", "/"), /has to have one/);
});

Deno.test("another folder than the build's own has to be new or empty", () => box((dir) => {
  is(readied(`${dir}/new`), `${dir}/new`);
  is(readied(`${dir}/new`), `${dir}/new`);
  Deno.writeTextFileSync(`${dir}/new/kept.txt`, "kept");
  throws(() => readied(`${dir}/new`), /is not empty/);
  is(Deno.readTextFileSync(`${dir}/new/kept.txt`), "kept");
}));

Deno.test("a fetched file is used only by its checksum, and what is not it never gets into the cache", () => box(async (dir) => {
  const good = new TextEncoder().encode("abc");
  const pinned: Pinned = { name: "a.tgz", url: "", algorithm: "sha256", digest: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" };
  is(matches(pinned, good), true);
  is(matches({ ...pinned, algorithm: "sha512" }, good), false);
  let sent = "abd", asked = 0;
  const server = Deno.serve({ hostname: "127.0.0.1", port: 0, onListen: () => {} }, () => { asked++; return new Response(sent); });
  try {
    const its = { ...pinned, url: `http://127.0.0.1:${server.addr.port}/` };
    await rejects(fetched(its, dir), /is not the pinned one/);
    same([...Deno.readDirSync(dir)], []);
    sent = "abc";
    is(await fetched(its, dir), `${dir}/a.tgz`);
    await fetched(its, dir);
    is(asked, 2);
    // One that went bad in the cache is fetched again.
    Deno.writeTextFileSync(`${dir}/a.tgz`, "bad");
    await fetched(its, dir);
    is(Deno.readTextFileSync(`${dir}/a.tgz`), "abc");
  } finally { await server.shutdown(); }
}));

Deno.test("of wterm its modules, styles and licence are shipped", () => {
  same(["LICENSE", "src/terminal.css", "dist/index.js", "dist/index.js.map", "dist/index.d.ts", "package.json", "wasm/wterm.wasm"].filter(isShipped), ["LICENSE", "src/terminal.css", "dist/index.js"]);
});

Deno.test("the program asks the page for nothing: chord's own code, which it draws with, brings no agent, process or file along", () => box((dir) => {
  compiled(`${dir}/site.wasm`);
  same(WebAssembly.Module.imports(new WebAssembly.Module(Deno.readFileSync(`${dir}/site.wasm`))), []);
}));
