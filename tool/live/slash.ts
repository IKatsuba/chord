// May a build be sent `/team`, typed in its window or by a client of `chord acp`? Asked by every script here that types or sends, before anything is started, and by the client of acp_home.ts once more at each message.
// THE LIST DECIDES: `slashteam` of ./builds.ts. It is not looked for in the program, as it is not seen from outside.
import { createHash } from "node:crypto";
import { slashteam } from "./builds.ts";
export const maySlash = (dir: string, app: string) => (slashteam[app] ?? []).includes(createHash("sha256").update(Deno.readFileSync(`${dir}/bin/${app}`)).digest("hex"));
/** Every text in it, whatever holds it. */
export const texts = (x: unknown): string[] => typeof x === "string" ? [x] : x && typeof x === "object" ? Object.values(x).flatMap(texts) : [];
/** More than chord takes for the command: anywhere in a text, in any case of its letters, but not `/teams`, `/team-x` or a path that goes on. */
export const hasTeam = (x: unknown) => texts(x).some((t) => /\/team(?![\w\/-])/i.test(t));
/** The same of a shot. What is typed key by key, with a pause or a key between, is looked at as one text too, and so is a pick in the palette by its name, which has no stroke; a pick by a few of its letters or by the arrows is not seen here. */
export function typesTeam(shot: { steps: unknown[] }) {
  const raw = (shot.steps as { type?: string }[]).map((s) => s.type ?? "").join("");
  // deno-lint-ignore no-control-regex
  if (/\x10[^\r\x1b]*team/i.test(raw)) return true;
  // deno-lint-ignore no-control-regex
  const keys = raw.replace(/\x1b\[[\d;]*[A-Za-z~]/g, "").replace(/[\x00-\x1f\x7f]/g, "\n"), whole = keys.replace(/\n/g, "");
  return hasTeam(shot) || hasTeam([keys]) || /\/team(?!s|-)/i.test(whole);
}
/** Throws unless this build is on the list, where any of these has it. Named by `what`. */
export function gate(dir: string, app: string, has: string[]) {
  if (has.length && !maySlash(dir, app)) throw new Error(`${app} (${createHash("sha256").update(Deno.readFileSync(`${dir}/bin/${app}`)).digest("hex")}) is not named in slashteam of builds.ts, and /team is typed or sent in: ${has.join(" ")}; nothing was started`);
}
