// Which of the two programs holds the real reader of the providers' limits, and which the fixtures? By their files alone: neither is run.   (from the root)
//   deno run --allow-read tool/live/readers.ts FAKE SHIPPED
// `fake.main` must hold the fixtures and no word of the real reader, `chord.main` all its words and none of the fixtures. A word looked for in one is found in the other, so that none is missed for being written otherwise.
const real = [
  "Official native provider executable is missing from PATH.", "The isolated usage read exceeded its deadline.", "The collector process failed to start.", "The provider refused the existing authentication.",
  "skip_behaviors", "account/rateLimits/read", "chord-resource-reader", "--strict-mcp-config", "app-server",
];
/** The word that no build for Linux has: the limits are refused there, as the owner decided on 29 December 2026 (Q551), and the compiler leaves out what then nobody can be told. */
const onMacOS = real[0];
const fixtures = ["Scripted unavailable provider.", "CHORD_FAKE_RESOURCE_CASE"];
const [fake, shipped, ...rest] = Deno.args;
if (!fake || !shipped || rest.length) throw new Error("two files: FAKE SHIPPED");
let faults = 0;
for (const [name, file, has, hasNot] of [["fake", fake, fixtures, real], ["shipped", shipped, real, fixtures]] as const) {
  const bytes = await Deno.readFile(file), text = new TextDecoder("latin1").decode(bytes), sum = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
  console.log(`${name}: sha256 ${sum}`);
  const isLinux = text.startsWith("\x7fELF"), wanted = has.filter((word) => !(isLinux && word === onMacOS));
  if (isLinux && has === real && text.includes(onMacOS)) { faults++; console.log(`NOT SO: ${name}, for Linux, has "${onMacOS}"`); }
  for (const word of wanted) if (!text.includes(word)) { faults++; console.log(`NOT SO: ${name} has no "${word}"`); }
  for (const word of hasNot) if (text.includes(word)) { faults++; console.log(`NOT SO: ${name} has "${word}"`); }
}
console.log(faults ? `${faults} faults` : "the real reader is in the shipped program alone, the fixtures in the fake one alone");
Deno.exit(faults ? 1 : 0);
