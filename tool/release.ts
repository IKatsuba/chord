// What a release of the port is made of, for all four systems and on this Mac alone: Linux in the container that tool/linux/box.ts makes, once its `up` has run. From blood/:
//   deno run -A tool/release.ts build | notices | pack [--without-npm] | formula
// `build` makes the binaries, `notices` the NOTICES, `pack` the archives with their SHA256SUMS and the npm packages, `formula` Homebrew's formula from
// those sums: all under build/release/, by the names of the Dart app's release. Nothing here signs in, publishes, notarises or tags. The one npm it
// starts is `npm pack`, on copies, behind a wall of its own. docs/design/CHD-700.md, section 6.
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { type List, notices, type Places, sha256 } from "./notices.ts";

const MACOS = "15.0", MACOS_NAME = "sequoia", GLIBC = "2.34", SYSTEM = ["/usr/lib/libSystem.B.dylib"];
/** `least` is the oldest macOS or glibc that it runs on, `triple` Blood's name for it, `loader` what Linux starts it with. */
export type Target = { os: "darwin" | "linux"; cpu: "arm64" | "x64"; kind: string; triple: string; least: string; libraries: string[]; loader?: string };
/** All that npm's main package names, in the Dart app's order. */
export const TARGETS: Target[] = [
  { os: "darwin", cpu: "arm64", kind: "Mach-O 64-bit executable arm64", triple: "aarch64-apple-darwin", least: MACOS, libraries: SYSTEM },
  { os: "darwin", cpu: "x64", kind: "Mach-O 64-bit executable x86_64", triple: "x86_64-apple-darwin", least: MACOS, libraries: SYSTEM },
  { os: "linux", cpu: "x64", kind: "ELF 64-bit LSB pie executable, x86-64", triple: "x86_64-unknown-linux-gnu", least: GLIBC, libraries: ["libc.so.6", "libm.so.6"], loader: "/lib64/ld-linux-x86-64.so.2" },
  { os: "linux", cpu: "arm64", kind: "ELF 64-bit LSB pie executable, ARM aarch64", triple: "aarch64-unknown-linux-gnu", least: GLIBC, libraries: ["libc.so.6"], loader: "/lib/ld-linux-aarch64.so.1" },
];
const SCOPE = "@chorded", PACKAGE = SCOPE + "/chord", REPOSITORY = "IKatsuba/chord", LICENCE = "MIT";
const IDENTIFIER = "dev.katsuba.chord";
const OUT = "build/release", ARCHIVES = OUT + "/archives", NPM = OUT + "/npm", TGZ = OUT + "/tgz", FORMULA = OUT + "/chord.rb", NOTICES = OUT + "/NOTICES", SUMS = "SHA256SUMS";
const MEMBERS = ["chord", "LICENSE", "NOTICES"];

const nameOf = (target: Target) => `${target.os}-${target.cpu}`;
const binaryOf = (target: Target) => `${OUT}/${nameOf(target)}/chord`;
const packageOf = (target: Target) => `${PACKAGE}-${nameOf(target)}`;
const archiveOf = (target: Target) => `chord-${nameOf(target)}.tar.gz`;
/** The file `npm pack` makes. */
export const tarballOf = (name: string, version: string) => `${name.replace("@", "").replace("/", "-")}-${version}.tgz`;

class Refused extends Error {}
const refuse = (why: string): never => { throw new Refused(why); };

/** Runs it and gives what it says, on both streams `with_err`; anything but 0 ends all, and what a `secret` one said is not told. */
function run(command: string, args: string[], options: { cwd?: string; env?: Record<string, string>; shown?: boolean; with_err?: boolean; secret?: boolean } = {}) {
  const { shown, env, cwd, with_err, secret } = options;
  const ran = new Deno.Command(command, { args, cwd, env, clearEnv: env !== undefined, stdin: "null", stdout: shown ? "inherit" : "piped", stderr: shown ? "inherit" : "piped" }).outputSync();
  const said = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
  if (!ran.success) refuse(`${command} ${args.join(" ")} ended with ${ran.signal ?? ran.code}${shown || secret ? "" : ": " + (said(ran.stderr) || said(ran.stdout)).trim()}`);
  return shown ? "" : said(ran.stdout) + (with_err ? "\n" + said(ran.stderr) : "");
}
const isThere = (path: string) => {
  try { return Deno.lstatSync(path), true; } catch (e) {
    if (e instanceof Deno.errors.NotFound) return false;
    throw e;
  }
};
function fresh(dir: string) {
  if (isThere(dir)) Deno.removeSync(dir, { recursive: true });
  Deno.mkdirSync(dir, { recursive: true });
}
/** A text that has to go into every package. */
function needed(file: string) {
  if (!isThere(file)) refuse(`${file} is missing: every package and archive carries it`);
  const text = Deno.readTextFileSync(file);
  if (!text.trim()) refuse(`${file} is empty: every package and archive carries it`);
  return text;
}

export function versionOf(source: string) {
  return source.match(/^pub const VERSION: str = "([^"]+)"$/m)?.[1] ?? refuse("core/version.blood has no VERSION");
}

/** The binary is what it is for: of its kind, without the path of a home, on a Mac signed whole, and in need of no library and no system but those of `target`. Gives the oldest system it says it runs on. */
export function checked(target: Target, binary = binaryOf(target)) {
  if (!isThere(binary)) refuse(`${binary} is missing; run build first`);
  // Whose machine it was built on is nobody's business.
  const bytes = Deno.readFileSync(binary);
  for (const home of [Deno.env.get("HOME"), "/home/dev"]) if (home && holds(bytes, home + "/")) refuse(`${binary} holds the path of a home`);
  const kind = run("file", [binary]).trim();
  if (!kind.includes(target.kind)) refuse(`${binary} is no ${target.kind}: ${kind}`);
  if (target.os === "linux") return elfNeeds(target, kind, run("objdump", ["-p", binary]));
  run("codesign", ["--verify", "--strict", binary]);
  if (!run("codesign", ["-dv", binary], { with_err: true }).split("\n").includes("Identifier=" + IDENTIFIER)) refuse(`${binary} is not signed as ${IDENTIFIER}`);
  const libraries = librariesOf(run("otool", ["-L", binary]));
  if (libraries.join() !== target.libraries.join()) refuse(`${binary} needs ${libraries.join(", ")}, not the system's own library alone`);
  const macos = run("vtool", ["-show-build", binary]).match(/^\s*minos (\S+)$/m)?.[1] ?? refuse(`${binary} does not say which macOS it asks for`);
  if (isAbove(macos, target.least)) refuse(`${binary} asks for macOS ${macos}, above ${target.least}`);
  return macos;
}
export const librariesOf = (said: string) => said.split("\n").slice(1).map((line) => line.trim().split(" (")[0]).filter((line) => line);
/** Whether version `a` is above `b`, number by number. */
export function isAbove(a: string, b: string) {
  const [x, y] = [a, b].map((each) => each.split(".").map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}
/** The highest glibc that a Linux binary asks for, or why it is refused: `kind` is what `file` says of it, `said` what Xcode's `objdump -p` does. */
export function elfNeeds(target: Target, kind: string, said: string) {
  const name = nameOf(target);
  const loader = kind.match(/, interpreter ([^, ]+)/)?.[1];
  if (loader !== target.loader) refuse(`${name} is started by ${loader}, not ${target.loader}`);
  const libraries = [...said.matchAll(/^\s*NEEDED\s+(\S+)$/gm)].map((match) => match[1]).sort();
  if (libraries.join() !== target.libraries.join()) refuse(`${name} needs ${libraries.join(", ") || "no library"}, not ${target.libraries.join(", ")}`);
  const versions = [...said.matchAll(/^\s*0x[0-9a-f]+ 0x[0-9a-f]+ \d+ (\S+)$/gm)].map((match) => match[1]);
  // GLIBC_ABI_DT_RELR among them: packed relocations, which only glibc 2.36 and later start.
  const other = versions.find((each) => !/^GLIBC_\d+(\.\d+)+$/.test(each));
  if (other) refuse(`${name} asks for ${other}`);
  if (!versions.length) refuse(`${name} does not say which glibc it asks for`);
  const glibc = versions.map((each) => each.slice("GLIBC_".length)).reduce((a, b) => isAbove(b, a) ? b : a);
  if (isAbove(glibc, target.least)) refuse(`${name} asks for glibc ${glibc}, above ${target.least}`);
  return glibc;
}

/** What Blood is started with on this Mac: without the variables that change what it makes, such as BLOOD_CPU, so that what is shipped is Blood's default. Only where its packages are stays. */
export const defaults = (env: Record<string, string>) => Object.fromEntries(Object.entries(env).filter(([name]) => ["BLOOD_PKG_CACHE", "BLOOD_CACHE_DIR"].includes(name) || !name.startsWith("BLOOD_") && name !== "MACOSX_DEPLOYMENT_TARGET"));
/** The folder of the linker that Blood needs for an Intel Mac. */
function linker() {
  const dir = run("brew", ["--prefix", "lld@21"]).trim() + "/bin";
  if (!isThere(dir + "/ld64.lld")) refuse(`${dir}/ld64.lld is missing: brew install lld@21`);
  return dir;
}

function build() {
  for (const target of TARGETS) {
    const binary = binaryOf(target);
    fresh(dirname(binary));
    if (target.os === "darwin") {
      const env = defaults(Deno.env.toObject());
      if (target.cpu === "x64") env.PATH = `${linker()}:${env.PATH}`;
      // A store made for this build alone: the usual one may hold what was built with other settings.
      const store = Deno.makeTempDirSync({ prefix: "chord-store-" });
      try { run("blood", ["build", "release.main", "--db", store, "--target", target.triple, "-o", binary], { shown: true, env }); } finally { Deno.removeSync(store, { recursive: true }); }
      // Ad hoc: no identity is looked for in a keychain.
      run("codesign", ["--force", "--sign", "-", "--identifier", IDENTIFIER, binary]);
    } else {
      run(Deno.execPath(), ["run", "--no-remote", "--no-lock", "-A", "tool/linux/box.ts", target.cpu === "x64" ? "cross" : "build", "release.main"], { shown: true });
      Deno.copyFileSync(`build/${nameOf(target)}/release`, binary);
    }
    const least = checked(target);
    console.log(`${binary}: ${target.os === "darwin" ? `signed ad hoc as ${IDENTIFIER}, for macOS` : "for glibc"} ${least} and later, ${Deno.statSync(binary).size} bytes`);
  }
}
/** Whether the bytes have the text in them. */
export function holds(bytes: Uint8Array, text: string) {
  const want = new TextEncoder().encode(text);
  for (let at = bytes.indexOf(want[0]); at >= 0; at = bytes.indexOf(want[0], at + 1)) if (want.every((byte, i) => bytes[at + i] === byte)) return true;
  return false;
}

/** Where Blood keeps the packages that it has fetched, for every checkout of this machine. As blood does, it passes over an XDG_CACHE_HOME that is not
 * absolute, and refuses any other of these that is no plain absolute path. */
export function packagesIn(env: Record<string, string | undefined>) {
  const folder = (name: string) => {
    const path = env[name] ?? "", bare = path.replace(/\/+$/, "");
    // deno-lint-ignore no-control-regex
    if (!/^\/(?!\/)/.test(path) || /[\x00-\x1f\x7f]/.test(path) || path.trim() !== path || bare.trim() !== bare || /\/\.\.?(\/|$)/.test(path)) refuse(`${name} is no folder that blood takes: ${JSON.stringify(path)}`);
    return bare;
  };
  if (env.BLOOD_PKG_CACHE) return folder("BLOOD_PKG_CACHE");
  const cache = env.BLOOD_CACHE_DIR ? folder("BLOOD_CACHE_DIR") : env.XDG_CACHE_HOME?.startsWith("/") ? folder("XDG_CACHE_HOME") + "/blood" : folder("HOME") + "/.cache/blood";
  return cache + "/v1/pkgs";
}
export function places(): Places {
  const version = run("blood", ["--version"]).match(/^blood (\S+)/)?.[1] ?? refuse("blood does not say its version");
  return { blood: Deno.realPathSync("."), toolchain: `${Deno.env.get("HOME")}/.blood/toolchains/v${version}`, version, packages: packagesIn(Deno.env.toObject()) };
}
const collect = () => notices(places(), JSON.parse(Deno.readTextFileSync("tool/notices.json")) as List);

const hash = (file: string) => createHash("sha256").update(Deno.readFileSync(file)).digest("hex");
/** SHA256SUMS of these files of a folder, as sha256sum writes it. */
const sum = (dir: string, files: string[]) => Deno.writeTextFileSync(`${dir}/${SUMS}`, files.map((file) => `${hash(`${dir}/${file}`)}  ${file}\n`).join(""));

/** bsdtar's arguments, which are the Dart app's: members of root's, without what macOS notes beside a file. */
export const tarArgs = (archive: string, stage: string) => ["--uid", "0", "--gid", "0", "--uname", "root", "--gname", "root", "--no-mac-metadata", "--no-xattrs", "-czf", archive, "-C", stage, ...MEMBERS];

function archives() {
  if (!run("tar", ["--version"]).startsWith("bsdtar ")) refuse("tar is not macOS's bsdtar");
  fresh(ARCHIVES);
  for (const target of TARGETS) {
    const stage = `${OUT}/staging/${nameOf(target)}`;
    fresh(stage);
    Deno.copyFileSync(binaryOf(target), stage + "/chord");
    Deno.copyFileSync("../LICENSE", stage + "/LICENSE");
    Deno.copyFileSync(NOTICES, stage + "/NOTICES");
    Deno.chmodSync(stage + "/chord", 0o755);
    for (const name of ["LICENSE", "NOTICES"]) Deno.chmodSync(`${stage}/${name}`, 0o644);
    run("tar", tarArgs(`${ARCHIVES}/${archiveOf(target)}`, stage));
  }
  sum(ARCHIVES, TARGETS.map(archiveOf));
}

const common = (version: string) => ({
  version,
  license: LICENCE,
  repository: { type: "git", url: `git+https://github.com/${REPOSITORY}.git` },
  homepage: `https://github.com/${REPOSITORY}#readme`,
  bugs: { url: `https://github.com/${REPOSITORY}/issues` },
});
export const platformManifest = (target: Target, version: string) => ({
  name: packageOf(target),
  ...common(version),
  description: `The chord binary for ${nameOf(target)}.`,
  os: [target.os],
  cpu: [target.cpu],
  ...target.os === "linux" ? { libc: ["glibc"] } : {},
  files: ["bin/", "NOTICES"],
});
export const mainManifest = (version: string) => ({
  name: PACKAGE,
  ...common(version),
  description: "A full-screen terminal client for ACP coding agents.",
  keywords: ["acp", "agent-client-protocol", "claude-code", "codex", "gemini-cli", "coding-agent", "terminal", "tui"],
  bin: { chord: "bin/chord.js" },
  files: ["bin/"],
  optionalDependencies: Object.fromEntries(TARGETS.map((target) => [packageOf(target), version])),
});

/** What chord runs on, as a person is told. */
const SYSTEMS = `macOS ${MACOS.replace(/\.0$/, "")} or later and Linux with glibc ${GLIBC} or later (not musl, as on Alpine), arm64 and x64`;

/** The `chord` that npm installs: the Dart app's, but for the variables of Dart's VM and the systems it names. */
export const SHIM = `#!/usr/bin/env node
// The \`chord\` command npm installs: it runs the binary of this machine's
// platform package with the same arguments and stdio, and leaves as the
// binary left. A Node script, because npm runs \`bin\` with the user's Node
// and the user need not have Bun.
const { spawn } = require("node:child_process");

const pkg = \`${SCOPE}/chord-\${process.platform}-\${process.arch}\`;
let bin;
try {
  bin = require.resolve(\`\${pkg}/bin/chord\`);
} catch {
  process.stderr.write(
    \`chord: no \${pkg} is installed. chord runs on ${SYSTEMS}; reinstall ${PACKAGE} on one of those, with optional dependencies.\\n\`,
  );
  process.exit(1);
}

// spawn, not spawnSync: a blocked event loop cannot forward a signal, and a
// SIGTERM to this process alone would leave the binary running.
const child = spawn(bin, process.argv.slice(2), { stdio: "inherit" });
const forwarded = ["SIGINT", "SIGTERM", "SIGHUP"];
for (const signal of forwarded) {
  process.on(signal, () => child.kill(signal));
}
child.on("error", (error) => {
  process.stderr.write(\`chord: \${bin} did not start: \${error.message}\\n\`);
  process.exit(1);
});
child.on("exit", (status, signal) => {
  if (signal) {
    // Re-raise the child's signal, so a chord ended by one still ends by it
    // as the shell sees it; the handlers go first, or they would catch it.
    for (const name of forwarded) process.removeAllListeners(name);
    process.kill(process.pid, signal);
    return;
  }
  process.exit(status ?? 1);
});
`;

const folderOf = (name: string) => `${NPM}/${name.slice(SCOPE.length + 1)}`;
/** The packages' folders, the main one's last. */
function layOut(version: string) {
  const write = (file: string, text: string, mode = 0o644) => { Deno.writeTextFileSync(file, text); Deno.chmodSync(file, mode); };
  const manifest = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
  fresh(NPM);
  for (const target of TARGETS) {
    const dir = folderOf(packageOf(target));
    Deno.mkdirSync(dir + "/bin", { recursive: true });
    Deno.copyFileSync(binaryOf(target), dir + "/bin/chord");
    Deno.chmodSync(dir + "/bin/chord", 0o755);
    write(dir + "/LICENSE", needed("../LICENSE"));
    write(dir + "/NOTICES", needed(NOTICES));
    write(dir + "/package.json", manifest(platformManifest(target, version)));
  }
  const main = folderOf(PACKAGE);
  Deno.mkdirSync(main + "/bin", { recursive: true });
  write(main + "/README.md", needed("README.md"));
  write(main + "/LICENSE", needed("../LICENSE"));
  write(main + "/bin/chord.js", SHIM, 0o755);
  write(main + "/package.json", manifest(mainManifest(version)));
}

/** The node and the npm that reviewer has read, and no other is started: node's sha256, and that of npm's files as `copyAll` gives it. */
export const REVIEWED = { node: "894ae01870116658d6b7e55b0af48100b27f2929cd42a9da3b75be23efa7197e", npm: "630d1a00ca27e9e13e66d8b2fe7f8d0ae305fb7664469557072a4594b9599816" };

/** Refuses where node would look for a package outside of what was made for it: above `from`, in the home, and beside the `node` itself. */
export function alone(from: string, node: string, home: string) {
  const places = [home + "/.node_modules", home + "/.node_libraries", dirname(dirname(node)) + "/lib/node"];
  for (let dir = Deno.realPathSync(from);; dir = dirname(dir)) {
    places.push(join(dir, "node_modules"));
    if (dir === dirname(dir)) break;
  }
  for (const place of places) if (isThere(place)) refuse(`node would look for packages in ${place}`);
}

/** What npm is started with, and nothing of the person's is in reach of it: `box` is a folder made for it: `app/node/bin/node`, `app/npm` and `home`, the one place that can be written. */
export function npmCall(box: string, home: string, name: string, command: string[]) {
  const own = `${box}/home`, node = box + "/app/node/bin/node";
  const wall = `(version 1)
(allow default)
(deny network*)
(deny mach-lookup (global-name "com.apple.dnssd.service") (global-name "com.apple.mDNSResponder") (global-name "com.apple.system.opendirectoryd.libinfo") (global-name "com.apple.networkd") (global-name "com.apple.nsurlsessiond"))
(deny file-write* (require-not (require-any (subpath (param "OWN")) (literal "/dev/null"))))
(deny file-read* (subpath (param "REAL")))
(deny process-exec*)
(allow process-exec (literal (param "NODE")))
`;
  const settings = { prefix: own + "/prefix", cache: own + "/cache", userconfig: own + "/user.npmrc", globalconfig: own + "/global.npmrc", registry: "http://127.0.0.1:1/" };
  return {
    command: "/usr/bin/sandbox-exec",
    args: ["-D", "OWN=" + own, "-D", "REAL=" + home, "-D", "NODE=" + node, "-p", wall, node, box + "/app/npm/bin/npm-cli.js", ...command,
      "--offline", "--ignore-scripts", "--no-audit", "--no-fund", "--no-update-notifier", ...Object.entries(settings).map(([key, value]) => `--${key}=${value}`), `--pack-destination=${own}/out`],
    cwd: `${own}/work/${name}`,
    env: { HOME: own, PATH: own + "/none", TMPDIR: own + "/tmp", LC_ALL: "C", ...Object.fromEntries(Object.entries(settings).map(([key, value]) => ["npm_config_" + key, value])) },
  };
}

/** What makes npm tell its settings and, at this level, each file it looks for them in, there or not. */
export const CONFIG = ["config", "ls", "-l", "--loglevel=silly"];
/** The files npm said it looks for settings in, by their kind: just these four of the box, each once, or it is refused. `said` is all that npm said to `CONFIG`;
 * nothing of it is told but paths. */
export function settingsIn(box: string, said: string): [string, string][] {
  const own = box + "/home";
  const want: [string, string][] = [["builtin", box + "/app/npm/npmrc"], ["project", own + "/prefix/.npmrc"], ["user", own + "/user.npmrc"], ["global", own + "/global.npmrc"]];
  const looked = [...said.matchAll(/load:file:(.*)$/gm)].map((match) => match[1]);
  // Those with something in them are named here too. The others are no files.
  const sources = [...said.matchAll(/^; "[^"]*" (?:config )?from (.*)$/gm)].map((match) => match[1]).filter((from) => !["default values", "command line options", "environment"].includes(from));
  for (const file of [...looked, ...sources]) if (!want.some(([, path]) => path === file)) refuse(`npm looks for settings in ${file}`);
  for (const [kind, path] of want) {
    const count = looked.filter((file) => file === path).length;
    if (count !== 1) refuse(`npm names its ${kind} settings ${path} ${count} times, not once`);
  }
  if (!/^; "cli" config from command line options$/m.test(said)) refuse("npm did not tell its settings");
  return want;
}

/** Copies a folder, without its links and without npm's settings, which may name folders of the person's. Gives the sha256 of all that is in the copy. */
export function copyAll(from: string, to: string) {
  const sums: string[] = [];
  const copy = (path: string) => {
    Deno.mkdirSync(to + path);
    for (const each of Deno.readDirSync(from + path)) {
      const its = `${path}/${each.name}`;
      if (each.isDirectory) copy(its);
      else if (each.isFile && !["npmrc", ".npmrc"].includes(each.name)) {
        Deno.copyFileSync(from + its, to + its);
        sums.push(`${hash(to + its)}  ${its}\n`);
      }
    }
  };
  copy("");
  return sha256(sums.sort().join(""));
}

/** A folder for npm, or for another script in its place, with a copy of the reviewed node; and where a program of this name is. */
export function boxed() {
  const box = Deno.realPathSync(Deno.makeTempDirSync({ prefix: "chord-npm-" })), own = box + "/home", node = box + "/app/node/bin/node";
  try {
    Deno.mkdirSync(dirname(node), { recursive: true });
    for (const dir of ["", "/work", "/out", "/tmp", "/prefix", "/cache"]) Deno.mkdirSync(own + dir);
    for (const file of ["/user.npmrc", "/global.npmrc"]) Deno.writeTextFileSync(own + file, "");
    Deno.copyFileSync(which("node"), node);
    if (hash(node) !== REVIEWED.node) refuse(`${which("node")} is not the node that was reviewed: ${hash(node)}`);
  } catch (e) {
    Deno.removeSync(box, { recursive: true });
    throw e;
  }
  return { box, own, node };
}
const which = (name: string) => Deno.realPathSync(run("/usr/bin/which", [name]).trim());

/** `npm pack` of every folder that `layOut` made. */
function tarballs(version: string) {
  const npm = dirname(dirname(which("npm")));
  if (!isThere(npm + "/bin/npm-cli.js")) refuse(`${npm} is no folder of npm`);
  const names = [...TARGETS.map(packageOf), PACKAGE], person = Deno.realPathSync(Deno.env.get("HOME")!);
  const { box, own, node } = boxed();
  try {
    const got = copyAll(npm, box + "/app/npm");
    if (got !== REVIEWED.npm) refuse(`${npm} is not the npm that was reviewed: ${got}`);
    for (const name of names) copyAll(folderOf(name), `${own}/work/${name.slice(SCOPE.length + 1)}`);
    fresh(TGZ);
    const npm_does = (name: string, does: string[], options: { with_err?: boolean; secret?: boolean } = {}) => {
      const { command, args, cwd, env } = npmCall(box, person, name.slice(SCOPE.length + 1), does);
      for (const from of [box + "/app", cwd]) alone(from, node, own);
      return run(command, args, { cwd, env, ...options });
    };
    // Before anything is packed npm itself has to say that no settings but those of the box are in its reach.
    for (const name of names) {
      const files = settingsIn(box, npm_does(name, CONFIG, { with_err: true, secret: true }));
      for (const [kind, path] of files) console.log(`npm for ${name}: ${kind} settings ${path.replace(box, "<box>")}, ${isThere(path) ? "there" : "not there"}`);
    }
    for (const name of names) {
      npm_does(name, ["pack"]);
      const file = tarballOf(name, version);
      if (!isThere(`${own}/out/${file}`)) refuse(`npm pack made no ${file}`);
      Deno.copyFileSync(`${own}/out/${file}`, `${TGZ}/${file}`);
      const got = run("tar", ["-tzf", `${TGZ}/${file}`]).trim().split("\n").sort().join();
      const want = (name === PACKAGE ? ["LICENSE", "README.md", "bin/chord.js", "package.json"] : ["LICENSE", "NOTICES", "bin/chord", "package.json"]).map((each) => "package/" + each).join();
      if (got !== want) refuse(`${file} holds ${got}, not ${want}`);
    }
    sum(TGZ, names.map((name) => tarballOf(name, version)));
  } finally {
    Deno.removeSync(box, { recursive: true });
  }
}

function pack(version: string, has_npm: boolean) {
  needed("../LICENSE");
  for (const target of TARGETS) checked(target);
  Deno.mkdirSync(OUT, { recursive: true });
  Deno.writeTextFileSync(NOTICES, collect());
  // What stands there of an earlier run is of other binaries.
  for (const old of [TGZ, FORMULA]) if (isThere(old)) Deno.removeSync(old, { recursive: true });
  archives();
  layOut(version);
  console.log(`packed ${ARCHIVES} and ${NPM}`);
  if (has_npm) {
    tarballs(version);
    console.log(`packed ${TGZ}`);
  }
  console.log("run formula next: an earlier one is of other archives and is gone");
}

/** The sums that a SHA256SUMS records, by name. */
export function sumsIn(text: string) {
  const all = new Map<string, string>();
  for (const line of text.split("\n")) {
    const its = line.match(/^([0-9a-f]{64}) [ *](.+)$/);
    if (!its) continue;
    if (all.has(its[2])) refuse(`${SUMS} records ${its[2]} more than once`);
    all.set(its[2], its[1]);
  }
  return all;
}

/** Homebrew's formula: stable releases alone. The binary itself is the command, as there is no variable to set before it. */
export function formulaOf(version: string, sums: Map<string, string>) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) refuse(`${version} is a pre-release; Homebrew carries stable releases only`);
  const blocks = (os: Target["os"]) => (["arm64", "x64"] as const).map((cpu) => {
    const archive = archiveOf(TARGETS.find((each) => each.os === os && each.cpu === cpu)!);
    return `    ${cpu === "arm64" ? "on_arm" : "on_intel"} do
      url "https://github.com/${REPOSITORY}/releases/download/v${version}/${archive}"
      sha256 "${sums.get(archive) ?? refuse(`${SUMS} has no sum for ${archive}`)}"
    end
`;
  }).join("");
  return `class Chord < Formula
  desc "Full-screen terminal client for ACP coding agents"
  homepage "https://github.com/${REPOSITORY}"
  version "${version}"
  license "${LICENCE}"

  on_macos do
    depends_on macos: :${MACOS_NAME}

${blocks("darwin")}  end

  on_linux do
${blocks("linux")}  end

  def install
    bin.install "chord"
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/chord --version")
  end
end
`;
}

function formula(version: string) {
  const file = `${ARCHIVES}/${SUMS}`;
  if (!isThere(file)) refuse(`${file} is missing; run pack first`);
  const sums = sumsIn(Deno.readTextFileSync(file));
  const text = formulaOf(version, sums);
  for (const target of TARGETS) {
    const archive = `${ARCHIVES}/${archiveOf(target)}`;
    if (!isThere(archive) || hash(archive) !== sums.get(archiveOf(target))) refuse(`${archive} is not what ${SUMS} records`);
  }
  Deno.writeTextFileSync(FORMULA, text);
  console.log(FORMULA);
}

function main(args: string[]) {
  const [command, ...rest] = args;
  const without = command === "pack" && rest.length === 1 && rest[0] === "--without-npm";
  if (!["build", "notices", "pack", "formula"].includes(command) || rest.length && !without) refuse("usage: deno run -A tool/release.ts build | notices | pack [--without-npm] | formula");
  if (Deno.build.os !== "darwin" || Deno.build.arch !== "aarch64") refuse("a release is made on a Mac with Apple silicon");
  Deno.chdir(new URL("..", import.meta.url));
  const version = versionOf(Deno.readTextFileSync("core/version.blood"));
  if (command === "build") build();
  if (command === "notices") {
    const text = collect();
    Deno.mkdirSync(OUT, { recursive: true });
    Deno.writeTextFileSync(NOTICES, text);
    console.log(NOTICES);
  }
  if (command === "pack") pack(version, !without);
  if (command === "formula") formula(version);
}

if (import.meta.main) {
  try { main(Deno.args); } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    Deno.exit(1);
  }
}
