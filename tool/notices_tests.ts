// Whether tool/notices.json says all there is, and whether a change that it does not know is refused: `deno test -A tool/notices_tests.ts`, from the root.
// Each change is made in a copy. It needs what Blood has fetched, and starts `blood --version` and nothing else.
import { dirname } from "node:path";
import { comments, head, type List, locked, notices, OURS, type Places, sources } from "./notices.ts";
import { packagesIn, places } from "./release.ts";

const root = new URL("..", import.meta.url).pathname;
Deno.chdir(root);
const at = places();
const list = () => JSON.parse(Deno.readTextFileSync("tool/notices.json")) as List;
const says = (text: string, part: string) => { if (!text.includes(part)) throw new Error(`no "${part}" in: ${text.slice(0, 2000)}`); };

Deno.test("the list says all that is in the tree, and NOTICES has it in order", () => {
  const text = notices(at, list());
  let from = 0;
  for (const each of ["Blood 0.0.25: LICENSE", "Blood 0.0.25: THIRD-PARTY-NOTICES.md", "Blood 0.0.25: UNICODE-LICENSE.txt", "Blood's packages ansi, diff,", "The Dart SDK", "The Dart package args 2.7.0", "The Dart package markdown", "Kept in cells/graphemes.blood", "Kept in app/ui/mark.blood"]) {
    const here = text.indexOf(`${"-".repeat(78)}\n${each}`, from);
    if (here < 0) throw new Error(`no ${each} after ${from}`);
    from = here;
  }
  for (const each of ["Copyright (c) 2026 Anomaly", "Copyright 2013, the Dart project authors.", "UNICODE LICENSE V3", "Copyright (c) 2025 opentui", "Copyright (c) 2024, Serverpod"]) says(text, each);
  if (text.includes(Deno.env.get("HOME")!)) throw new Error("NOTICES has a path of this machine");
});

const ours = OURS.flatMap((dir) => sources(".", dir)).map((file) => [file, Deno.readTextFileSync(file)]);
const add = (file: string, text: string) => Deno.writeTextFileSync(file, text);
/** What is said of a copy with one thing changed in it, or of a changed list. */
async function refused(change: (box: string, at: Places, list: List) => void) {
  const box = await Deno.realPath(await Deno.makeTempDir());
  try {
    const here: Places = { ...at, blood: box + "/blood", toolchain: box + "/toolchain", packages: box + "/pkgs" };
    for (const dir of ["pkgs", "blood/tool/licences", "toolchain"]) Deno.mkdirSync(`${box}/${dir}`, { recursive: true });
    for (const [file, text] of ours) {
      Deno.mkdirSync(dirname(`${here.blood}/${file}`), { recursive: true });
      add(`${here.blood}/${file}`, text);
    }
    Deno.copyFileSync("package.lock", here.blood + "/package.lock");
    for (const { hash } of locked(Deno.readTextFileSync("package.lock"))) {
      Deno.mkdirSync(`${here.packages}/${hash}`);
      Deno.copyFileSync(`${at.packages}/${hash}/package.blood`, `${here.packages}/${hash}/package.blood`);
    }
    for (const { name } of Deno.readDirSync("tool/licences")) Deno.copyFileSync(`tool/licences/${name}`, `${here.blood}/tool/licences/${name}`);
    for (const file of ["LICENSE", "THIRD-PARTY-NOTICES.md", "UNICODE-LICENSE.txt"]) Deno.copyFileSync(`${at.toolchain}/${file}`, `${here.toolchain}/${file}`);
    const its = list();
    change(box, here, its);
    try { notices(here, its); } catch (e) { return (e as Error).message; }
    return "";
  } finally {
    await Deno.remove(box, { recursive: true });
  }
}
const edit = (file: string, from: string | RegExp, to: string) => {
  const was = Deno.readTextFileSync(file), now = was.replace(from, to);
  if (was === now) throw new Error(`${file} has no ${from}`);
  Deno.writeTextFileSync(file, now);
};
/** Where the copy keeps the licence of what app/cli/grammar.blood was ported from. */
const ARGS = "/tool/licences/args-2.7.0.txt";

const cases: [string, (box: string, at: Places, list: List) => void, string][] = [
  ["nothing", () => {}, ""],
  ["a new locked package", (_, at) => edit(at.blood + "/package.lock", "    LockedDep {", '    LockedDep {\n      name: "new"\n      url: "https://example.org/new.git"\n      commit: "1"\n      hash: "blake3:0"\n    }\n    LockedDep {'), "the Blood package new is not in the list"],
  ["a package that is locked no more", (_, _at, list) => list.packages.push({ name: "gone", url: "", commit: "", licence: "blood" }), "the Blood package gone is in the list and nowhere else"],
  ["another commit", (_, at) => edit(at.blood + "/package.lock", /commit: "427/, 'commit: "527'), "ansi is at commit 527"],
  ["another repository", (_, at) => edit(at.blood + "/package.lock", "anomalyco/blood.git", "other/blood.git"), "ansi is from https://github.com/other/blood.git"],
  ["another repository that the list knows", (_, at, list) => { edit(at.blood + "/package.lock", "anomalyco/blood.git", "other/blood.git"); list.packages[0].url = "https://github.com/other/blood.git"; }, "ansi has no licence, and is not of Blood 0.0.25's own"],
  ["a package with a licence of its own", (_, at) => add(`${at.packages}/${Deno.readTextFileSync(at.blood + "/package.lock").match(/blake3:(\w+)/)![1]}/LICENSE`, "Mine\n"), "ansi has a licence of its own that is not the one listed"],
  ["a package that is not fetched", (_, at) => Deno.removeSync(`${at.packages}/${Deno.readTextFileSync(at.blood + "/package.lock").match(/blake3:(\w+)/)![1]}`, { recursive: true }), "ansi is not fetched"],
  ["another toolchain", (_, at) => { at.version = "0.0.26"; }, "Blood is 0.0.26, not 0.0.25 as listed"],
  ["another text of Blood's", (_, at) => edit(at.toolchain + "/THIRD-PARTY-NOTICES.md", /$/, "more\n"), "Blood's THIRD-PARTY-NOTICES.md is not the one listed"],
  ["a missing text of Blood's", (_, at) => Deno.removeSync(at.toolchain + "/UNICODE-LICENSE.txt"), "Blood's UNICODE-LICENSE.txt is missing"],
  ["a licence that nothing needs", (_, at) => add(at.blood + "/tool/licences/new.txt", "Mine\n"), "the licence new.txt is not in the list"],
  ["ported code without a licence", (_, at) => Deno.removeSync(at.blood + ARGS), "the licence of The Dart package args 2.7.0 is missing"],
  ["ported code with an empty licence", (_, at) => add(at.blood + ARGS, " \n"), "the licence of The Dart package args 2.7.0 is empty"],
  ["ported code with another licence", (_, at) => edit(at.blood + ARGS, /$/, "more\n"), "the licence of The Dart package args 2.7.0 is not the one listed"],
  ["a ported file that is gone", (_, _at, list) => { list.ported[1].ported = ["app/cli/gone.blood"]; }, "The Dart package args 2.7.0 names app/cli/gone.blood, which is not there"],
  ["ported code that names no file", (_, _at, list) => { list.ported[0].ported = []; }, "The Dart SDK names no file"],
  ["a new file with a copyright", (_, at) => add(at.blood + "/core/new.blood", "// Copyright 2020 Somebody\nnamespace chord\n"), "the file core/new.blood is not in the list"],
  ["a new file with an SPDX line alone", (_, at) => add(at.blood + "/cellkit/gfm/new.blood", "namespace cellkit\n\n  // SPDX-License-Identifier: MIT\n"), "the file cellkit/gfm/new.blood is not in the list"],
  ["a new file that says so behind code", (_, at) => add(at.blood + "/app/new.blood", 'const A: str = "//" // ported from there\n'), "the file app/new.blood is not in the list"],
  ["a changed notice", (_, at) => edit(at.blood + "/core/ignore.blood", "2024, Serverpod", "2025, Serverpod"), "the notice of core/ignore.blood is not the one listed"],
  ["a notice that is gone", (_, at) => add(at.blood + "/core/ignore.blood", "namespace chord\n"), "the file core/ignore.blood is in the list and nowhere else"],
  ["a notice that is not at the head", (_, at) => edit(at.blood + "/core/ignore.blood", /^/, "namespace chord\n"), "core/ignore.blood has no notice at its head"],
  ["one covered by a file without a notice", (_, _at, list) => { list.files["core/prices.blood"] = { covered: "app/cli/run.blood" }; }, "core/prices.blood is covered by app/cli/run.blood, which keeps no notice"],
  ["a notice in a file that has none", (_, at) => edit(at.blood + "/app/cli/run.blood", /^/, "// Copyright 2020 Somebody\n"), "what app/cli/run.blood says beside its notice is not what is listed"],
  ["a notice in a file that another covers", (_, at) => edit(at.blood + "/core/prices.blood", /^/, "// Copyright 2020 Somebody\n"), "what core/prices.blood says beside its notice is not what is listed"],
  ["a second notice behind the first", (_, at) => edit(at.blood + "/core/ignore.blood", /$/, "\n// Copyright 2020 Somebody\n"), "what core/ignore.blood says beside its notice is not what is listed"],
];
Deno.test("each change is refused by its name", async (t) => {
  for (const [name, change, want] of cases) {
    await t.step(name, async () => {
      const got = await refused(change);
      if (want ? !got.includes(want) : got) throw new Error(`"${got}", not "${want}"`);
    });
  }
});

Deno.test("a comment is told from a string, and the head ends where the code's own words begin", () => {
  const got = comments('let a = "http://x" // one\n/// two\nlet b = \'"\' // three\nlet c = "\\"//no"\n');
  if (got !== "// one\n/// two\n// three") throw new Error(got);
  if (head("// a\n//\n// b\n/// of it\ncode") !== "a\n\nb") throw new Error(head("// a\n//\n// b\n/// of it\ncode"));
});

Deno.test("the fetched packages are where Blood's own variables put them", () => {
  const env = { HOME: "/h" };
  const cases: [Record<string, string>, string][] = [[{}, "/h/.cache/blood/v1/pkgs"], [{ XDG_CACHE_HOME: "/x" }, "/x/blood/v1/pkgs"], [{ XDG_CACHE_HOME: "/x", BLOOD_CACHE_DIR: "/c" }, "/c/v1/pkgs"], [{ BLOOD_CACHE_DIR: "/c", BLOOD_PKG_CACHE: "/p" }, "/p"], [{ XDG_CACHE_HOME: "" }, "/h/.cache/blood/v1/pkgs"], [{ XDG_CACHE_HOME: "relative" }, "/h/.cache/blood/v1/pkgs"], [{ BLOOD_CACHE_DIR: "/c/" }, "/c/v1/pkgs"]];
  for (const [more, want] of cases) if (packagesIn({ ...env, ...more }) !== want) throw new Error(`${packagesIn({ ...env, ...more })}, not ${want}`);
  const wrong: Record<string, string>[] = [{ BLOOD_PKG_CACHE: "p" }, { BLOOD_PKG_CACHE: "./p" }, { BLOOD_CACHE_DIR: "c" }, { BLOOD_CACHE_DIR: "/c/../d" }, { BLOOD_CACHE_DIR: "//c" }, { BLOOD_CACHE_DIR: "/c " }, { BLOOD_CACHE_DIR: "/c\n" }, { XDG_CACHE_HOME: "/x/./y" }, { HOME: "h" }, { HOME: "" }];
  for (const more of wrong) {
    let got = "";
    try { got = packagesIn({ ...env, ...more }); } catch (e) { says((e as Error).message, Object.keys(more)[0] + " is no folder that blood takes"); }
    if (got) throw new Error(`${JSON.stringify(more)} gave ${got}`);
  }
});
