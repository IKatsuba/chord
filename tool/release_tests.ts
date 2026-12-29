// What tool/release.ts writes, beside what is kept of it in release/release.txt: `deno test -A tool/release_tests.ts`,
// from the root. Neither node nor npm nor chord is started; what the shim and the wall do on node is in release_node_tests.ts.
import { alone, checked, CONFIG, copyAll, defaults, elfNeeds, formulaOf, holds, isAbove, librariesOf, mainManifest, npmCall, platformManifest, settingsIn, SHIM, sumsIn, TARGETS, tarArgs, tarballOf, versionOf } from "./release.ts";

const same = (got: unknown, want: unknown) => {
  const [a, b] = [got, want].map((each) => typeof each === "string" ? each : JSON.stringify(each, null, 1));
  if (a !== b) throw new Error(`${a}\n\nnot\n\n${b}`);
};
const fails = (run: () => unknown, why: string) => {
  let said = "nothing";
  try { run(); } catch (e) { said = (e as Error).message; }
  if (!said.includes(why)) throw new Error(`${said}, not ${why}`);
};

Deno.test("targets, manifests, names, tar's arguments, the shim and the formula are those of release/release.txt", () => {
  const formula = formulaOf("1.2.3", new Map(TARGETS.map((each, i) => [`chord-${each.os}-${each.cpu}.tar.gz`, String(i).repeat(64)])));
  const got = JSON.stringify({
    targets: TARGETS.map((each) => [each.os, each.cpu, each.kind, tarballOf(platformManifest(each, "1.2.3").name, "1.2.3")]),
    main: mainManifest("1.2.3"),
    platform: TARGETS.map((each) => platformManifest(each, "1.2.3")),
    tar: tarArgs("ARCHIVE", "STAGE"),
  }, null, 2) + `\n\n--- shim\n${SHIM}\n--- formula\n${formula}`;
  if (got !== Deno.readTextFileSync(new URL("release/release.txt", import.meta.url))) {
    // If that is as it is to be, it takes the place of the old one.
    const made = new URL("../build/cases/release.txt", import.meta.url);
    Deno.mkdirSync(new URL(".", made), { recursive: true });
    Deno.writeTextFileSync(made, got);
    throw new Error("not tool/release/release.txt, but what is now in build/cases/release.txt");
  }
});

Deno.test("every system is in the formula, and only a release's version", () => {
  same(Object.keys(mainManifest("1.2.3").optionalDependencies).length, 4);
  if (/process\.env/.test(SHIM)) throw new Error("the shim hands chord another environment");
  fails(() => formulaOf("1.2.3", new Map()), "no sum for chord-darwin-arm64.tar.gz");
  fails(() => formulaOf("1.2.3", new Map([["chord-darwin-arm64.tar.gz", "0"], ["chord-darwin-x64.tar.gz", "1"], ["chord-linux-arm64.tar.gz", "2"]])), "no sum for chord-linux-x64.tar.gz");
  for (const bad of ["1.2.3-next.1", "", "1.2"]) fails(() => formulaOf(bad, new Map()), "is a pre-release");
});

Deno.test("sums are read as sha256sum writes them, and none twice", () => {
  const [a, b] = ["a".repeat(64), "b".repeat(64)];
  same([...sumsIn(`${a}  one\n${b} *two of them\nnothing\n`)], [["one", a], ["two of them", b]]);
  fails(() => sumsIn(`${a}  one\n${a} *one\n`), "records one more than once");
});

Deno.test("the version is core's, and what a binary needs is read whole", () => {
  same(versionOf(Deno.readTextFileSync(new URL("../core/version.blood", import.meta.url))).split(".").length, 3);
  fails(() => versionOf('// pub const VERSION: str = "1.2.3"'), "has no VERSION");
  same(librariesOf("chord:\n\t/usr/lib/libSystem.B.dylib (compatibility version 1.0.0)\n\t/opt/x.dylib (compatibility version 1.0.0)\n"), ["/usr/lib/libSystem.B.dylib", "/opt/x.dylib"]);
  const bytes = new TextEncoder().encode("a/Users//Users/me/x");
  same([holds(bytes, "/Users/me/"), holds(bytes, "/Users/me/xy"), holds(bytes, "a")], [true, false, true]);
});

Deno.test("a Linux binary is refused for another library, loader or relocation, and for a glibc above the one written down", () => {
  const x64 = TARGETS.find((each) => each.os === "linux" && each.cpu === "x64")!, arm64 = TARGETS.find((each) => each.os === "linux" && each.cpu === "arm64")!;
  const kind = (loader: string) => `chord: ELF 64-bit LSB pie executable, x86-64, version 1 (SYSV), dynamically linked, interpreter ${loader}, for GNU/Linux 3.2.0, stripped`;
  const said = (libraries: string[], versions: string[]) => `Dynamic Section:\n${libraries.map((each) => `  NEEDED       ${each}\n`).join("")}  FLAGS        0x0000000000000008\n\nVersion References:\n  required from libc.so.6:\n${versions.map((each) => `    0x069691b4 0x00 02 ${each}\n`).join("")}`;
  const loader = "/lib64/ld-linux-x86-64.so.2", both = ["libm.so.6", "libc.so.6"];
  same(elfNeeds(x64, kind(loader), said(both, ["GLIBC_2.2.5", "GLIBC_2.34", "GLIBC_2.4"])), "2.34");
  same(elfNeeds(arm64, kind("/lib/ld-linux-aarch64.so.1"), said(["libc.so.6"], ["GLIBC_2.17"])), "2.17");
  fails(() => elfNeeds(arm64, kind("/lib/ld-linux-aarch64.so.1"), said(both, ["GLIBC_2.17"])), "linux-arm64 needs libc.so.6, libm.so.6, not libc.so.6");
  fails(() => elfNeeds(x64, kind(loader), said([...both, "libgcc_s.so.1"], ["GLIBC_2.34"])), "needs libc.so.6, libgcc_s.so.1, libm.so.6, not");
  fails(() => elfNeeds(x64, kind("/lib/ld-musl-x86_64.so.1"), said(both, ["GLIBC_2.34"])), "is started by /lib/ld-musl-x86_64.so.1");
  fails(() => elfNeeds(x64, kind(loader), said(both, ["GLIBC_2.34", "GLIBC_ABI_DT_RELR"])), "asks for GLIBC_ABI_DT_RELR");
  fails(() => elfNeeds(x64, kind(loader), said(both, ["GLIBC_2.4", "GLIBC_2.35"])), "asks for glibc 2.35, above 2.34");
  fails(() => elfNeeds(x64, kind(loader), said(both, [])), "does not say which glibc");
  same([isAbove("15.0", "15"), isAbove("15.1", "15.0"), isAbove("14.4", "15.0"), isAbove("2.4", "2.34")], [false, true, false, false]);
});

Deno.test("a Mac's binary is built with Blood's defaults, whatever is set", () => {
  const kept = { HOME: "/Users/me", PATH: "/bin", BLOOD_PKG_CACHE: "/pkgs", BLOOD_CACHE_DIR: "/cache" };
  same(defaults({ ...kept, BLOOD_CPU: "native", BLOOD_CC: "/x/clang", BLOOD_STD_STORE: "/x", BLOOD_NO_RELR: "1", MACOSX_DEPLOYMENT_TARGET: "16" }), kept);
});

Deno.test("a binary that holds the path of a home is refused wherever it is checked, so packing refuses it too", () => {
  const file = Deno.makeTempFileSync();
  try {
    for (const target of TARGETS) {
      for (const home of [Deno.env.get("HOME")!, "/home/dev"]) {
        Deno.writeTextFileSync(file, `\0${home}/src\0`);
        fails(() => checked(target, file), "holds the path of a home");
      }
      Deno.writeTextFileSync(file, "nothing");
      fails(() => checked(target, file), "is no " + target.kind);
    }
  } finally {
    Deno.removeSync(file);
  }
});

Deno.test("npm gets nothing of the person's: its own folders in every option and variable, and a wall", () => {
  Deno.env.set("npm_config_registry", "http://elsewhere.invalid/");
  const { command, args, cwd, env } = npmCall("/box", "/Users/me", "chord", ["pack"]);
  // The settings are asked for by the same call: only the command is another.
  const asked = npmCall("/box", "/Users/me", "chord", CONFIG), here = args.indexOf("pack");
  same(asked, { command, args: [...args.slice(0, here), "config", "ls", "-l", "--loglevel=silly", ...args.slice(here + 1)], cwd, env });
  Deno.env.delete("npm_config_registry");
  same(command, "/usr/bin/sandbox-exec");
  same(cwd, "/box/home/work/chord");
  same((env as Record<string, string>).npm_config_registry, "http://127.0.0.1:1/");
  same(Object.keys(env).sort(), ["HOME", "LC_ALL", "PATH", "TMPDIR", "npm_config_cache", "npm_config_globalconfig", "npm_config_prefix", "npm_config_registry", "npm_config_userconfig"]);
  for (const [name, value] of Object.entries(env)) if (!["LC_ALL", "npm_config_registry"].includes(name) && !value.startsWith("/box/home")) throw new Error(`${name} is ${value}`);
  const wall = args[args.indexOf("-p") + 1];
  for (const rule of ["(deny network*)", '(deny file-read* (subpath (param "REAL")))', "(deny process-exec*)"]) if (!wall.includes(rule)) throw new Error(`no ${rule}`);
  same(args.slice(args.indexOf("-p") + 2), ["/box/app/node/bin/node", "/box/app/npm/bin/npm-cli.js", "pack", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", "--no-update-notifier",
    "--prefix=/box/home/prefix", "--cache=/box/home/cache", "--userconfig=/box/home/user.npmrc", "--globalconfig=/box/home/global.npmrc", "--registry=http://127.0.0.1:1/", "--pack-destination=/box/home/out"]);
  if (args.filter((each) => each.includes("/Users/me")).join() !== "REAL=/Users/me") throw new Error("a path of the person's");
});

Deno.test("node is not started where it would find a package that was not made for it", async () => {
  const outer = await Deno.realPath(await Deno.makeTempDir());
  try {
    const place = outer + "/a/b", home = outer + "/home", node = outer + "/app/node/bin/node";
    for (const dir of [place, home]) await Deno.mkdir(dir, { recursive: true });
    alone(place, node, home);
    for (const bad of [outer + "/node_modules", outer + "/a/node_modules", place + "/node_modules", home + "/.node_modules", home + "/.node_libraries", outer + "/app/node/lib/node"]) {
      await Deno.mkdir(bad, { recursive: true });
      fails(() => alone(place, node, home), "node would look for packages in " + bad);
      await Deno.remove(bad);
      // A link that leads nowhere yet is one too.
      await Deno.symlink(outer + "/later", bad);
      fails(() => alone(place, node, home), "node would look for packages in " + bad);
      await Deno.remove(bad);
    }
    alone(place, node, home);
  } finally {
    await Deno.remove(outer, { recursive: true });
  }
});

Deno.test("npm's settings come from the four files of the box, or nothing is packed", () => {
  const files = ["/box/app/npm/npmrc", "/box/home/prefix/.npmrc", "/box/home/user.npmrc", "/box/home/global.npmrc"];
  const told = '; "default" config from default values\n\n_auth = (protected)\n\n; "env" config from environment\n\nx = "TOKEN"\n\n; "cli" config from command line options\n\nlong = true\n\n';
  const looked = (all: string[]) => "npm verbose cli /box/app/node/bin/node\n" + all.map((file) => `npm silly config load:file:${file}\n`).join("");
  same(settingsIn("/box", told + looked(files)), [["builtin", files[0]], ["project", files[1]], ["user", files[2]], ["global", files[3]]]);
  same(settingsIn("/box", told + '; "user" config from /box/home/user.npmrc\n' + looked(files)).length, 4);
  const cases: [string, string][] = [
    [told + looked(files.with(2, "/Users/me/.npmrc")), "npm looks for settings in /Users/me/.npmrc"],
    [told + looked([...files, "/box/home/work/.npmrc"]), "npm looks for settings in /box/home/work/.npmrc"],
    [told + looked(files.with(1, "/.npmrc")), "npm looks for settings in /.npmrc"],
    [told + looked(files.with(3, "/box/home/../../etc/npmrc")), "npm looks for settings in /box/home/../../etc/npmrc"],
    [told + looked(files.with(3, "/boxes/home/global.npmrc")), "npm looks for settings in /boxes/home/global.npmrc"],
    [told + '; "project" config from /work/.npmrc\n' + looked(files), "npm looks for settings in /work/.npmrc"],
    [told + '; "publishConfig" from /work/package.json\n' + looked(files), "npm looks for settings in /work/package.json"],
    ...files.map((file, i): [string, string] => [told + looked(files.toSpliced(i, 1)), `settings ${file} 0 times, not once`]),
    [told + looked([...files, files[0]]), "its builtin settings /box/app/npm/npmrc 2 times, not once"],
    [told, "0 times, not once"],
    [looked(files), "npm did not tell its settings"],
    ["", "0 times, not once"],
  ];
  for (const [said, why] of cases) {
    fails(() => settingsIn("/box", said), why);
    try { settingsIn("/box", said); } catch (e) { if (/TOKEN|_auth|long/.test((e as Error).message)) throw new Error("a value is told"); }
  }
});

Deno.test("npm is copied without its settings and links, and told by what is in it", async () => {
  const dir = await Deno.makeTempDir();
  try {
    await Deno.mkdir(dir + "/npm/lib", { recursive: true });
    await Deno.writeTextFile(dir + "/npm/lib/a.js", "a");
    const plain = copyAll(dir + "/npm", dir + "/one");
    for (const file of ["npmrc", ".npmrc", "lib/npmrc", "lib/.npmrc"]) await Deno.writeTextFile(dir + "/npm/" + file, "prefix=/elsewhere");
    await Deno.symlink("/etc/hosts", dir + "/npm/lib/link");
    same(copyAll(dir + "/npm", dir + "/two"), plain);
    same([[...Deno.readDirSync(dir + "/two")].map((each) => each.name), [...Deno.readDirSync(dir + "/two/lib")].map((each) => each.name)], [["lib"], ["a.js"]]);
    await Deno.writeTextFile(dir + "/npm/lib/a.js", "b");
    if (copyAll(dir + "/npm", dir + "/three") === plain) throw new Error("another file, the same sum");
  } finally {
    await Deno.remove(dir, { recursive: true });
  }
});
