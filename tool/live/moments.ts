// What of a run's monitors lives at one moment of it, group by group: just before chord is made to go, when it has gone and nothing was ended by the harness, and after the harness has ended what was left. It only looks: monitors.ts alone ends anything.
import { living } from "./monitors.ts";
const rows = (f: string) => { try { return Deno.readTextFileSync(f).split("\n").filter(Boolean); } catch (e) { if (e instanceof Deno.errors.NotFound) return []; throw e; } };
/** Whether process `pid` lives, by a signal that is none. */
const lives = async (pid: string) => (await new Deno.Command("/bin/kill", { args: ["-0", pid], clearEnv: true, stdout: "null", stderr: "null" }).output()).success;
/** `== NAME, TIME, chord up|gone`, then each group with the word of its command, how many live in it and their pids, and at last how many of the commands that ran have a group that lives. */
export async function moment(home: string, name: string): Promise<string> {
  const at = new Date().toISOString(), chords = rows(`${home}/chords`), up = (await Promise.all(chords.map(lives))).some(Boolean), { own, other } = await living(home);
  const words = new Map(rows(`${home}/monitors`).map((l) => l.split(" ")).map(([pid, word]) => [+pid, word]));
  const line = (g: { pid: number; group: number }[], more = "") => `group ${g[0].group} ${words.get(g[0].group)}: ${g.length} live: ${g.map((p) => p.pid).join(" ")}${more}\n`;
  return `== ${name}, ${at}, chord ${up ? "up" : "gone"}\n${own.map((g) => line(g)).join("")}${other.map((g) => line(g, ", not seen with its leader")).join("")}${own.length + other.length} groups of ${words.size} commands that ran\n`;
}
