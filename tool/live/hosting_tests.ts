// What chord asks of the system itself, macOS or Linux, asked by a build for this machine or for another that runs here, as x86_64 does under Rosetta.
//   blood build hosting.main [--target x86_64-apple-darwin] -o FILE && deno test --allow-run=FILE --allow-read=FILE tool/live/hosting_tests.ts -- FILE
// FILE is tool/hosting, which is no chord. It starts /bin/sleep and itself, which answers in the place of Claude, and signals those alone; on Linux it is chord's gate too. It has a folder of its own in /tmp for a moment.
const file = Deno.args[0];

Deno.test("hosting: the system answers as chord takes it to", async () => {
  const o = await new Deno.Command(file, { clearEnv: true, stdin: "null", stdout: "piped", stderr: "piped" }).output(), text = new TextDecoder();
  const said = text.decode(o.stdout), lines = said.trim().split("\n");
  // The processor that the file itself names, in the header of an ELF or a Mach-O.
  const head = new DataView(Deno.readFileSync(file).buffer), is = head.getUint32(0) === 0x7f454c46 ? `ELF ${head.getUint16(18, true)}` : head.getUint32(4, true).toString(16);
  const machine = ({ "1000007": "darwin-x64", "100000c": "darwin-arm64", "ELF 62": "linux-x64", "ELF 183": "linux-arm64" })[is];
  if (!machine) throw new Error(`the processor ${is}`);
  const upgrade = lines.pop() ?? "";
  if (!upgrade.startsWith("upgrade: ") || !upgrade.includes(`chord-${machine}.tar.gz`)) throw new Error(`${machine}: ${upgrade}`);
  if (!o.success || lines.length !== 16 || !lines.every((l) => l.startsWith("ok: "))) throw new Error(`${o.code} ${o.signal ?? ""}\n${said}${text.decode(o.stderr)}`);
});
