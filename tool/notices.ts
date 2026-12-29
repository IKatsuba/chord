// The NOTICES that a release carries, and the check that nothing is missing in it: what is found in the tree must be what tool/notices.json, written by
// hand, says is there, either way. docs/design/CHD-700.md, section 7. It reads files and starts nothing.
import { createHash } from "node:crypto";
import { join } from "node:path";

/** Where it all is: blood/ itself, Blood's toolchain and its version, and the packages it has fetched. */
export type Places = { blood: string; toolchain: string; version: string; packages: string };

/** `marked` is the sha256 of the marked comments that do not go into NOTICES: all, or for a file whose notice does those behind it. */
type Kept = ({ notice: string } | { covered: string } | { none: string }) & { marked?: string };
export type List = {
  blood: { version: string; commit: string; texts: Record<string, string> };
  /** `licence` is the sha256 of the package's own, or `blood` where it has none and is of Blood's repository. */
  packages: { name: string; url: string; commit: string; licence: string }[];
  /** What was ported from code of others: where to, its licence in tool/licences, and the sha256 of that. */
  ported: { name: string; licence: string; sum: string; ported: string[] }[];
  files: Record<string, Kept>;
};

const BLOOD = "https://github.com/anomalyco/blood.git";
const TEXTS = ["LICENSE", "THIRD-PARTY-NOTICES.md", "UNICODE-LICENSE.txt"];
const LICENCES = ["LICENSE", "LICENSE.md", "LICENSE.txt", "LICENCE", "COPYING"];
/** The code that is compiled into chord. */
export const OURS = ["cells", "core", "cellkit", "app", "tool/release"];
const WORDS = /copyright|©|spdx|licen[cs]e|all rights reserved|\bport of\b|\bported\b|derived from|adapted from/i;

export const sha256 = (text: string | Uint8Array) => createHash("sha256").update(text).digest("hex");
const read = (file: string) => {
  try { return Deno.readTextFileSync(file); } catch (e) {
    if (e instanceof Deno.errors.NotFound) return undefined;
    throw e;
  }
};

/** The comments of a Blood source, a line each. */
export const comments = (source: string) => source.split("\n").map((line) => {
  if (/^\s*\/\//.test(line)) return line;
  const bare = line.replace(/'(?:\\.|[^'\\])'/g, "").replace(/"(?:\\.|[^"\\])*"/g, "");
  return bare.includes("//") ? bare.slice(bare.indexOf("//")) : "";
}).filter((line) => line).join("\n");

/** The `//` comment a file begins with, without its marks; what `///` says is of the code. */
export function head(source: string) {
  const lines = source.split("\n");
  const end = lines.findIndex((line) => !/^\/\/(?!\/)/.test(line));
  return lines.slice(0, end < 0 ? lines.length : end).map((line) => line.replace(/^\/\/ ?/, "")).join("\n").trim();
}

/** The sources in a folder that go into the binary. */
export function sources(root: string, dir: string): string[] {
  const out: string[] = [];
  for (const each of Deno.readDirSync(join(root, dir))) {
    const path = `${dir}/${each.name}`;
    if (each.isDirectory) out.push(...sources(root, path));
    else if (each.name.endsWith(".blood") && !each.name.endsWith("_tests.blood")) out.push(path);
  }
  return out.sort();
}

/** What package.lock pins. */
export function locked(lock: string) {
  return lock.split("LockedDep {").slice(1).map((block) => {
    const field = (name: string) => block.match(new RegExp(`^\\s*${name}: "([^"]*)"`, "m"))?.[1] ?? "";
    return { name: field("name"), url: field("url"), commit: field("commit"), ref: field("ref"), hash: field("hash").replace("blake3:", "") };
  });
}

/** The text of NOTICES. Every difference from the list, and every text that is missing or empty, is said at once, and then there is none. */
export function notices(at: Places, list: List): string {
  const wrong: string[] = [];
  const text = (file: string, what: string) => {
    const got = read(file);
    if (got === undefined) wrong.push(`${what} is missing: ${file}`);
    else if (!got.trim()) wrong.push(`${what} is empty: ${file}`);
    return got?.trimEnd() ?? "";
  };
  const both = (what: string, found: string[], listed: string[]) => {
    for (const each of found) if (!listed.includes(each)) wrong.push(`${what} ${each} is not in the list`);
    for (const each of listed) if (!found.includes(each)) wrong.push(`${what} ${each} is in the list and nowhere else`);
  };
  const there = (what: string, files: string[]) => {
    if (!files.length) wrong.push(`${what} names no file`);
    for (const each of files) if (read(join(at.blood, each)) === undefined) wrong.push(`${what} names ${each}, which is not there`);
  };
  const reason = (what: string, why: string) => { if (!why.trim()) wrong.push(`${what} has no reason`); };
  const sections: [string, string][] = [];

  if (at.version !== list.blood.version) wrong.push(`Blood is ${at.version}, not ${list.blood.version} as listed`);
  both("Blood's text", TEXTS, Object.keys(list.blood.texts));
  for (const name of TEXTS) {
    const file = join(at.toolchain, name), body = text(file, `Blood's ${name}`);
    if (body && sha256(Deno.readFileSync(file)) !== list.blood.texts[name]) wrong.push(`Blood's ${name} is not the one listed`);
    sections.push([`Blood ${at.version}: ${name}`, body]);
  }

  const pinned = locked(text(join(at.blood, "package.lock"), "package.lock"));
  both("the Blood package", pinned.map((each) => each.name), list.packages.map((each) => each.name));
  const plain: string[] = [];
  for (const each of pinned) {
    const its = list.packages.find((one) => one.name === each.name);
    if (!its) continue;
    if (each.url !== its.url) wrong.push(`${each.name} is from ${each.url}, not ${its.url} as listed`);
    if (each.commit !== its.commit) wrong.push(`${each.name} is at commit ${each.commit}, not ${its.commit} as listed`);
    if (each.ref === `refs/tags/v${at.version}` && each.commit !== list.blood.commit) wrong.push(`Blood ${at.version} is commit ${each.commit}, not ${list.blood.commit} as listed`);
    const folder = join(at.packages, each.hash);
    if (!each.hash || read(join(folder, "package.blood")) === undefined) { wrong.push(`${each.name} is not fetched: ${folder}`); continue; }
    const own = LICENCES.find((name) => read(join(folder, name)) !== undefined);
    if (own) {
      const body = text(join(folder, own), `the licence of ${each.name}`);
      if (sha256(Deno.readFileSync(join(folder, own))) !== its.licence) wrong.push(`${each.name} has a licence of its own that is not the one listed`);
      sections.push([`Blood's package ${each.name}, ${each.commit}`, body]);
    } else if (its.licence !== "blood") wrong.push(`${each.name} has no licence of its own, but one is listed`);
    else if (each.url !== BLOOD || each.commit !== list.blood.commit) wrong.push(`${each.name} has no licence, and is not of Blood ${at.version}'s own repository and commit`);
    else plain.push(each.name);
  }
  if (!pinned.some((each) => each.ref === `refs/tags/v${at.version}`)) wrong.push(`no package is pinned by Blood ${at.version}'s tag`);
  if (plain.length) sections.push([`Blood's packages ${plain.join(", ")}: ${BLOOD}, ${list.blood.commit}`, text(join(at.toolchain, "LICENSE"), "Blood's LICENSE")]);

  both("the licence", [...Deno.readDirSync(join(at.blood, "tool/licences"))].map((each) => each.name), list.ported.map((each) => each.licence));
  for (const { name, licence, sum, ported } of list.ported) {
    there(name, ported);
    const file = join(at.blood, "tool/licences", licence), body = text(file, `the licence of ${name}`);
    if (body && sha256(Deno.readFileSync(file)) !== sum) wrong.push(`the licence of ${name} is not the one listed`);
    sections.push([name, body]);
  }

  const files = OURS.flatMap((dir) => sources(at.blood, dir));
  const marked = files.filter((file) => WORDS.test(comments(read(join(at.blood, file))!)));
  both("the file", marked, Object.keys(list.files));
  const kept = new Map<string, string[]>();
  for (const file of marked) {
    const its = list.files[file];
    if (!its) continue;
    const source = read(join(at.blood, file))!, first = "notice" in its ? head(source).split("\n").length : 0;
    const beside = comments(source.split("\n").slice(first).join("\n")).split("\n").filter((line) => WORDS.test(line)).join("\n");
    if ((beside ? sha256(beside) : undefined) !== its.marked) wrong.push(`what ${file} says beside its notice is not what is listed: ${beside ? sha256(beside) : "nothing"}`);
    if ("none" in its) reason(file, its.none);
    else if ("covered" in its) { if (!list.files[its.covered] || !("notice" in list.files[its.covered])) wrong.push(`${file} is covered by ${its.covered}, which keeps no notice`); }
    else {
      const its_head = head(source);
      if (!WORDS.test(its_head)) wrong.push(`${file} has no notice at its head`);
      else if (sha256(its_head) !== its.notice) wrong.push(`the notice of ${file} is not the one listed: ${sha256(its_head)}`);
      kept.set(its_head, [...kept.get(its_head) ?? [], file]);
    }
  }
  for (const [body, where] of kept) sections.push([`Kept in ${where.join(", ")}`, body]);

  if (wrong.length) throw new Error(wrong.join("\n"));
  return ["chord is built with Blood and the packages below, and keeps the notices of code it ported. Their licences follow.",
    ...sections.map(([title, body]) => `${"-".repeat(78)}\n${title}\n\n${body}`)].join("\n\n") + "\n";
}
