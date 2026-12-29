// A tmux server of its own for a run, on a socket under DIR and never attached, that neither takes nor hands on what an app copies; and stand-ins for what would.
import { desktop } from "./runtimes.ts";
const STANDINS = [...desktop, "vi", "editor"];
/** The few programs of the system that the scripts of a run use. PATH is `home/bin` and links to these, never /usr/bin or /bin, where a search that goes past a stand-in would find the real one. */
const FEW = "sh bash env cat sed tr cut head tail ls sleep mv cp rm mkdir touch chmod ps pgrep kill stty clear seq date wc sort grep printf true false".split(" ");
export async function tools(dir: string) {
  const to = `${dir}/tools`;
  await Deno.mkdir(to, { recursive: true });
  for (const e of Deno.readDirSync(to)) if (!FEW.includes(e.name)) throw new Error(`${to}/${e.name} is none of the few`);
  for (const n of FEW) for (const from of ["/bin", "/usr/bin"]) if (await Deno.stat(`${from}/${n}`).then(() => true, () => false)) await Deno.symlink(`${from}/${n}`, `${to}/${n}`).catch((e) => { if (!(e instanceof Deno.errors.AlreadyExists)) throw e; });
  return to;
}
let runs = 0;
export const socket = (dir: string, app: string) => `${dir}/${app[0]}${Deno.pid}.${++runs}`;
/** Goes before `new-session`. */
export const closed = ["start-server", ";", "set", "-s", "set-clipboard", "off", ";", "set", "-gw", "allow-passthrough", "off", ";"];
export async function standins(home: string) {
  await Deno.mkdir(`${home}/bin`, { recursive: true });
  for (const s of STANDINS) await Deno.writeTextFile(`${home}/bin/${s}`, `#!/bin/sh\necho ${s} >> ${home}/ran\n`, { mode: 0o755 });
}
/** Says when something got through: what tmux holds, and which stand-ins ran. */
export async function clean(id: string, home: string, held: string) {
  const ran = await Deno.readTextFile(`${home}/ran`).catch(() => "");
  if (held || ran) console.log(`${id}: NOT CLEAN: tmux holds [${held}], ran [${ran}]`);
}
