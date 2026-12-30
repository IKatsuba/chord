// The site as a folder of files for any static host, and a look at it on this machine. From the root:
//   deno run -A site/tool/build.ts build [--base=/] [--out=DIR]
//   deno run -A site/tool/build.ts serve [--base=/] [--port=8080] [--out=DIR]
// `build` compiles the site to WebAssembly and lays wterm, the font, the recordings and their licences beside it. What it fetches is pinned by a
// checksum and kept in build/site_cache/. It writes build/site/, which it replaces; another folder has to be new or empty. `serve` answers on loopback
// as a host has to (serving.ts). A host needs nothing else: application/wasm for .wasm, and index.html for a path without an extension.
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { checkedBase, filesIn, serve } from "./serving.ts";

export type Pinned = { name: string; url: string; algorithm: "sha512" | "sha256"; digest: string };

/** wterm's two packages, by the npm registry's own checksums, and JetBrains' release of the font. */
export const PINNED: Record<"dom" | "core" | "font", Pinned> = {
  dom: { name: "wterm-dom-0.6.0.tgz", url: "https://registry.npmjs.org/@wterm/dom/-/dom-0.6.0.tgz", algorithm: "sha512",
    digest: "c638pHIx3nN0fXP8B/nERAEjBc3GsSbJmW1TN+/WaDLOU97Y/IYw35bargP6e8y8Paq0sF1AnWB9HgKIZR4QBw==" },
  core: { name: "wterm-core-0.6.0.tgz", url: "https://registry.npmjs.org/@wterm/core/-/core-0.6.0.tgz", algorithm: "sha512",
    digest: "5sKuBbMAILn1PyC5AJvTfVo+80nEAoPY+YyN0SYg3KkCV/DyUqdDzFIZQYuJN1ijTWZ/XQLh7hsmZRQtb59IYw==" },
  font: { name: "JetBrainsMono-2.304.zip", url: "https://github.com/JetBrains/JetBrainsMono/releases/download/v2.304/JetBrainsMono-2.304.zip", algorithm: "sha256",
    digest: "6f6376c6ed2960ea8a963cd7387ec9d76e3f629125bc33d1fdcd7eb7012f7bbf" },
};
const FONT_FILES = { "fonts/webfonts/JetBrainsMono-Regular.woff2": "regular.woff2", "fonts/webfonts/JetBrainsMono-Bold.woff2": "bold.woff2", "OFL.txt": "OFL.txt" };

const DEFAULT_OUT = "build/site", CACHE = "build/site_cache", LLD = "/opt/homebrew/opt/lld@21/bin";

export const matches = (pinned: Pinned, bytes: Uint8Array) =>
  createHash(pinned.algorithm).update(bytes).digest(pinned.algorithm === "sha512" ? "base64" : "hex") === pinned.digest;

function readIfThere(file: string) {
  try { return Deno.readFileSync(file); } catch (e) {
    if (e instanceof Deno.errors.NotFound) return undefined;
    throw e;
  }
}

/** The file of `pinned` in the cache, fetched where it is not there or not what it should be. */
export async function fetched(pinned: Pinned, cache = CACHE): Promise<string> {
  const file = `${cache}/${pinned.name}`;
  const kept = readIfThere(file);
  if (kept && matches(pinned, kept)) return file;
  const answer = await fetch(pinned.url);
  if (!answer.ok) throw new Error(`${pinned.url}: HTTP ${answer.status}`);
  const bytes = new Uint8Array(await answer.arrayBuffer());
  if (!matches(pinned, bytes)) throw new Error(`${pinned.url}: its ${pinned.algorithm} is not the pinned one`);
  Deno.mkdirSync(cache, { recursive: true });
  // Whole, then moved: the cache never holds half a file.
  Deno.writeFileSync(`${file}.partial`, bytes);
  Deno.renameSync(`${file}.partial`, file);
  return file;
}

/** What of a wterm package the page loads: its modules, which hold the core's own wasm, and its styles. */
export const isShipped = (path: string) => path === "LICENSE" || path === "src/terminal.css" || /^dist\/.+\.js$/.test(path);

/** The page for a site at `base`. */
export function pageFor(page: string, base: string) {
  const mark = '<base href="/">';
  if (page.split(mark).length !== 2) throw new Error(`site/web/index.html has to have one ${mark}`);
  return page.replace(mark, () => `<base href="${base.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;")}">`);
}

function run(command: string, args: string[], env: Record<string, string> = {}) {
  const ran = new Deno.Command(command, { args, env, stdin: "null", stdout: "piped", stderr: "piped" }).outputSync();
  const said = new TextDecoder().decode(ran.stdout) + new TextDecoder().decode(ran.stderr);
  if (!ran.success) throw new Error(`${command} ${args.join(" ")} ended with ${ran.signal ?? ran.code}: ${said.trim()}`);
}

function copy(from: string, to: string) {
  Deno.mkdirSync(dirname(to), { recursive: true });
  Deno.copyFileSync(from, to);
}

/** A folder for the build: the default one is replaced, any other has to be new or empty, as a mistyped name could be of anything. */
export function readied(out: string | undefined) {
  const dir = out ?? DEFAULT_OUT;
  let isThere = false;
  try { isThere = [...Deno.readDirSync(dir)].length > 0; } catch (e) { if (!(e instanceof Deno.errors.NotFound)) throw e; }
  if (isThere && out !== undefined) throw new Error(`--out=${out} is not empty: give a new or an empty folder`);
  if (isThere) Deno.removeSync(dir, { recursive: true });
  Deno.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Compiles the site's program to `file`, with the wasm-ld of Homebrew's lld@21 on a Mac that has it, else with the one on PATH. Blood says so where there is none. */
export const compiled = (file: string) =>
  run("blood", ["build", "site", "--target", "wasm32-unknown-unknown", "--emit", "cdylib", "-o", file], { PATH: `${LLD}:${Deno.env.get("PATH")}` });

export async function build(base: string, out?: string) {
  checkedBase(base);
  const dir = readied(out);
  compiled(`${dir}/site.wasm`);
  const box = Deno.makeTempDirSync({ prefix: "chord-site-" });
  try {
    for (const name of ["dom", "core"] as const) {
      Deno.mkdirSync(`${box}/${name}`);
      run("/usr/bin/tar", ["-xf", await fetched(PINNED[name]), "-C", `${box}/${name}`]);
      for (const file of filesIn(`${box}/${name}/package`)) if (isShipped(file)) copy(`${box}/${name}/package/${file}`, `${dir}/wterm/${name}/${file}`);
    }
    Deno.mkdirSync(`${box}/font`);
    // A zip, which GNU tar does not read.
    run("/usr/bin/unzip", ["-q", await fetched(PINNED.font), ...Object.keys(FONT_FILES), "-d", `${box}/font`]);
    for (const [from, to] of Object.entries(FONT_FILES)) copy(`${box}/font/${from}`, `${dir}/fonts/${to}`);
  } finally { Deno.removeSync(box, { recursive: true }); }
  // What the program is made of, as in a release of chord: it is part of that.
  run("blood", ["run", "dev.main", "--", "release", "chord", "--only", "notices"]);
  copy("build/release/NOTICES", `${dir}/NOTICES.txt`);
  for (const file of filesIn("site/recordings")) copy(`site/recordings/${file}`, `${dir}/recordings/${file}`);
  copy("site/web/page.js", `${dir}/page.js`);
  // How Vercel answers a path without an extension, there where the site has a host to itself.
  if (base === "/") copy("site/web/vercel.json", `${dir}/vercel.json`);
  Deno.writeTextFileSync(`${dir}/index.html`, pageFor(Deno.readTextFileSync("site/web/index.html"), base));
  return dir;
}

if (import.meta.main) {
  const [what, ...rest] = Deno.args;
  const given = (name: string) => rest.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const usage = "usage: deno run -A site/tool/build.ts build|serve [--base=/] [--port=8080] [--out=DIR]";
  try {
    const wrong = rest.find((arg) => !/^--(base|out)=./.test(arg) && !(what === "serve" && /^--port=\d+$/.test(arg)));
    if (wrong !== undefined || !["build", "serve"].includes(what)) throw new Error(usage);
    const base = checkedBase(given("base") ?? "/");
    const out = given("out") === undefined ? undefined : resolve(given("out")!);
    if (what === "build") console.log(`built ${await build(base, out)}`);
    else {
      const server = serve(out ?? DEFAULT_OUT, base, Number(given("port") ?? 8080));
      console.log(`http://127.0.0.1:${server.addr.port}${base}`);
    }
  } catch (e) {
    console.error((e as Error).message);
    Deno.exit(1);
  }
}
