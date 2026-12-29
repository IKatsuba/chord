// What a host has to answer for the built site, as `build.ts serve` does: files as they are, and the page for every path that a page may have.

/** The file for `path` of a site built for `base` that has `files`, or nothing for a 404. A missing file with an extension is one, so that a wrong
 * address of an asset fails loudly instead of bringing the page. */
export function served(path: string, base: string, files: Set<string>): string | undefined {
  if (path === base.slice(0, -1)) return "index.html";
  if (!path.startsWith(base)) return undefined;
  let rest: string;
  try { rest = decodeURIComponent(path.slice(base.length)); } catch { return undefined; }
  if (rest.split("/").includes("..")) return undefined;
  if (files.has(rest)) return rest;
  return rest.split("/").at(-1)!.includes(".") ? undefined : "index.html";
}

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", txt: "text/plain; charset=utf-8",
  wasm: "application/wasm", json: "application/json", woff2: "font/woff2",
};
export const typeOf = (file: string) => TYPES[file.split(".").at(-1)!] ?? "application/octet-stream";

/** The base as the build takes it. */
export function checkedBase(base: string) {
  if (!base.startsWith("/") || !base.endsWith("/") || base.includes("//")) throw new Error(`--base must start and end with /: ${base}`);
  return base;
}

/** The address of `path` on the server of that port. Joined to a port, what does not start with a slash could name another host or port. */
export function addressOn(port: number, path: string) {
  const own = `http://127.0.0.1:${port}`;
  const url = path.startsWith("/") ? URL.parse(own + path) : null;
  if (url?.origin !== own || url.username || url.password) throw new Error(`a path starts with /: ${path}`);
  return url.href;
}

/** Every file under `dir`, by its path in it. A link is left out: it may lead outside. */
export function filesIn(dir: string, at = ""): string[] {
  return [...Deno.readDirSync(`${dir}/${at}`)].flatMap((each) => each.isDirectory ? filesIn(dir, `${at}${each.name}/`) : each.isFile ? [at + each.name] : []);
}

/** Answers on loopback alone; port 0 takes a free one. */
export function serve(dir: string, base: string, port: number) {
  const files = new Set(filesIn(dir));
  return Deno.serve({ hostname: "127.0.0.1", port, onListen: () => {} }, async (request) => {
    const file = served(new URL(request.url).pathname, base, files);
    if (file === undefined) return new Response("not found\n", { status: 404 });
    return new Response(await Deno.readFile(`${dir}/${file}`), { headers: { "content-type": typeOf(file), "cache-control": "no-store" } });
  });
}
