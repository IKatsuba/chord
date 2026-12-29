// The secret of the settings that a shot is given: does it stand in anything that the run left, but the settings files that the run made itself?   shoot.ts asks this of every shot that has it.
export const SECRET = "shot-secret-9f3c71";
function* files(d: string): Generator<string> { for (const e of Deno.readDirSync(d)) { const f = `${d}/${e.name}`; if (e.isDirectory) yield* files(f); else if (e.isFile) yield f; } }
/** What is wrong: none if every file was read, the secret was found where it belongs, and nowhere else. `shots` are the files of this run beside its home. */
export function leaked(home: string, shots: string[]) {
  const own = [`${home}/config/chord/settings.json`, `${home}/work/.chord/settings.json`, ...shots.filter((f) => f.endsWith(".saved"))], wrong: string[] = [];
  let there = 0, looked = 0;
  for (const f of [...files(home), ...shots]) {
    // As it is, without the terminal's codes, and with nothing between the letters, where a row was wrapped.
    const s = new TextDecoder("latin1").decode(Deno.readFileSync(f)), bare = s.replace(/\x1b\[[0-9;:?]*[A-Za-z]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "");
    looked++;
    if (![s, bare, bare.replace(/[^\x21-\x7e]+/g, "")].some((t) => t.includes(SECRET))) continue;
    if (own.includes(f)) there++; else wrong.push(`the secret stands in ${f.replace(home, "HOME")}`);
  }
  if (!there) wrong.push(`the secret is not in the settings either: ${looked} files were not read as they are`);
  return wrong;
}
