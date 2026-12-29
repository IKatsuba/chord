// Pure checks on the two local package layouts. No compiler, installer or node.
import { formulaOf, mainManifest, platformManifest, sumsIn, TARGETS, tarballOf } from "./release.ts";

Deno.test("a prerelease pins every optional package to the very same version and keeps it in the tarball name", () => {
  const version = "1.2.3-next.7";
  const main = mainManifest(version);
  for (const target of TARGETS) {
    const pkg = platformManifest(target, version);
    if (main.optionalDependencies[pkg.name] !== version || pkg.version !== version) throw new Error(pkg.name);
    const expected = "chorded-chord-" + target.os + "-" + target.cpu + "-" + version + ".tgz";
    if (tarballOf(pkg.name, version) !== expected) throw new Error(expected);
  }
});

Deno.test("the formula pairs each archive with its sum under the right system and processor", () => {
  const targets = ["darwin-arm64", "darwin-x64", "linux-arm64", "linux-x64"];
  const file = targets.map((target, i) => String(i).repeat(64) + " *chord-" + target + ".tar.gz").join("\n");
  const sums = sumsIn(file);
  const formula = formulaOf("12.34.56", sums);
  const lines = formula.split("\n").map(line => line.trim()).filter(Boolean);
  const download = "https://github.com/IKatsuba/chord/releases/download/v12.34.56";
  const block = (i: number) => [
    i % 2 === 0 ? "on_arm do" : "on_intel do",
    'url "' + download + "/chord-" + targets[i] + '.tar.gz"',
    'sha256 "' + String(i).repeat(64) + '"',
    "end",
  ];
  const expected = [
    "on_macos do", "depends_on macos: :sequoia", ...block(0), ...block(1), "end",
    "on_linux do", ...block(2), ...block(3), "end",
  ];
  const start = lines.indexOf("on_macos do");
  if (sums.size !== 4 || lines.filter(line => line.startsWith("sha256 ")).length !== 4 ||
      lines.filter(line => line.startsWith("depends_on macos:")).length !== 1 ||
      expected.some((line, i) => lines[start + i] !== line) || formula.includes("libexec")) throw new Error(formula);
});
