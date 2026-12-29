// What is left of the site's space after a run that goes well and one that does not, with a stand-in for ego-browser. From the root:
// deno test -A site/tool/space_tests.ts
import { deepStrictEqual as same, rejects, strictEqual as is } from "node:assert";
import { type Page, withPage } from "./browser.ts";

/** Stands before the script: one space, whose steps go into a file. `HOW` says what goes wrong. */
const EGO = `const how = "HOW", log = (step) => Deno.writeTextFileSync("LOG", step + "\\n", { append: true });
let holds = Deno.readTextFileSync("LOG").includes("open");
const ego = { spaceId: 7, page: () => ({ goto: async () => {}, evaluate: async () => {}, cdp: async (method) => {
  if (how === "end" && method === "Emulation.clearDeviceMetricsOverride") throw new Error("no way back");
  if (how === "taken" && method === "Runtime.evaluate") throw new Error("the person took over");
  return { identifier: "1", result: { value: 5 } };
} }), finish: async () => { if (how === "finish") throw new Error("it stays open"); log("finish"); } };
const listTaskSpaces = async () => holds ? [{ id: how === "other" ? 8 : 7, name: "chord blood site", ownership: how === "theirs" ? "user" : "agent" }] : [];
const createTaskSpace = async () => { log("open"); return ego; };
const useTaskSpace = async () => ego;
`;

/** Runs with a stand-in that goes wrong at `how`, and gives what became of it and the steps taken. */
async function ran(how: string, use: (page: Page) => Promise<unknown>): Promise<[string, string[]]> {
  const dir = Deno.makeTempDirSync({ prefix: "chord-site-ego-" });
  try {
    Deno.writeTextFileSync(`${dir}/log`, "");
    Deno.writeTextFileSync(`${dir}/ego.js`, EGO.replace("HOW", how).replaceAll("LOG", `${dir}/log`));
    Deno.writeTextFileSync(`${dir}/ego`, `#!/bin/sh\ncat '${dir}/ego.js' - | '${Deno.execPath()}' run --no-remote --no-lock -A -\n`, { mode: 0o755 });
    const what = await withPage(80, 60, use, `${dir}/ego`).then(String, (error) => error.message.split("\n")[0]);
    return [what, Deno.readTextFileSync(`${dir}/log`).trim().split("\n")];
  } finally { Deno.removeSync(dir, { recursive: true }); }
}

Deno.test("a run that goes well closes the space, and gives what it found", async () => {
  same(await ran("", (page) => page.evaluate("5")), ["5", ["open", "finish"]]);
});

Deno.test("after a failure the space is left alone, and the failure is told", async () => {
  same(await ran("", () => Promise.reject(new Error("not as expected"))), ["not as expected", ["open"]]);
  same(await ran("taken", (page) => page.evaluate("5")), ["the person took over", ["open"]]);
  same(await ran("end", (page) => page.evaluate("5")), ["no way back", ["open"]]);
});

Deno.test("a space that is not the site's any more is not closed, and one that cannot be is told of", async () => {
  for (const how of ["theirs", "other", "finish"]) {
    const [what, steps] = await ran(how, (page) => page.evaluate("5"));
    is(what.startsWith("ego-browser stopped with 1"), true, what);
    same(steps, ["open"]);
  }
});

Deno.test("an ego-browser that is missing, or that ends before it asks for anything, fails the call that waits", async () => {
  await rejects(withPage(80, 60, (page) => page.evaluate("5"), "/none/ego-browser"), /entity not found|No such file/i);
  await rejects(withPage(80, 60, (page) => page.evaluate("5"), "/usr/bin/false"), /stopped with 1/);
});
