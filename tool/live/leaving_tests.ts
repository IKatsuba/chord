// What leaving.ts takes for the same records after two ways. It starts no chord.   (from the root)
//   deno test -A tool/live/leaving_tests.ts
import { records, same } from "./leaving.ts";
import { unblocked } from "./system.ts";
const head = (sessionId: string, name?: string, parent?: string, task?: string) => ({ type: "session", sessionId, agent: "claude", name, parent, task });
const word = (state: string) => ({ type: "update", update: { sessionUpdate: "subagent_update", sessionId: "t", state: { state } } });
const words = Array.from({ length: 12 }, (_, i) => ({ type: "update", update: { sessionUpdate: "agent_message_chunk", content: { text: `w${i + 1} ` } } }));
const ROLES = ["docs", "reader", "tester"];
/** What the records of a run say, where the word that its task is cancelled is with `cancelled` alone; `more` stands in the first of them too. */
function told(cancelled: string[], more: unknown[] = [], running = ROLES) {
  const files = new Map<string, string>();
  for (const [i, name] of ROLES.entries()) files.set(name, [head(name, name, "m"), ...(running.includes(name) ? [word("running")] : []), ...words, ...(i ? [] : more), ...(cancelled.includes(name) ? [word("cancelled")] : [])].map((l) => JSON.stringify(l) + "\n").join(""));
  files.set("m", [head("m"), ...words, ...(cancelled.includes("m") ? [word("cancelled")] : [])].map((l) => JSON.stringify(l) + "\n").join(""));
  return records(files, [...files.keys()]).told.join("\n");
}
const is = (what: string, got: boolean, want: boolean) => { if (got !== want) throw new Error(`${what}: ${got}`); };
const whole = told(ROLES), cut = told([]);

Deno.test("leaving: a forced cut may lose the three words that a task is cancelled, and no other way may", () => {
  is("whole after whole", same("stuck", whole, whole) && same("exit", whole, whole), true);
  is("cut after whole", same("stuck", whole, cut), true);
  is("whole after cut, both stuck", same("stuck", cut, whole), true);
  for (const way of ["exit", "TERM", "lost", "editor"]) is(way, same(way, whole, cut), false);
});

Deno.test("leaving: any other difference is one, after a forced cut too", () => {
  for (const [what, got] of Object.entries({
    "one is missing": told(["docs", "reader"]), "two are missing": told(["docs"]),
    "a line more": told([], [{ type: "result" }]), "a line more, and all three": told(ROLES, [{ type: "result" }]),
    "one was never told to run": told([], [], ["docs", "reader"]), "one is done": told([], [word("completed")]),
    "one stands in main's in the place of the lead's": told(["m", "reader", "tester"]), "main's has one too": told(["m", ...ROLES]), "main's has the only one": told(["m"]),
    "a record less": cut.split("\n").slice(1).join("\n"),
  })) for (const way of ["stuck", "exit"]) is(`${way}, ${what}`, same(way, whole, got) || same(way, got, whole), false);
});

Deno.test("leaving: a thread that does not block one of the three signals is named, and what cannot be read is a fault", () => {
  const masks: Record<string, string> = { all: "0000000000004003", more: "fffffffe7ffbfeff", none: "0000000000000000", hup: "0000000000004002", int: "0000000000004001", term: "0000000000000003" };
  const says = (t: string) => { if (t === "over") throw new Deno.errors.NotFound(t); return `State:\tS (sleeping)\nSigPnd:\t0000000000000000\nSigBlk:\t${masks[t] ?? "?"}\nSigIgn:\t0000000000000000\n`; };
  const got = unblocked(7, () => ["over", ...Object.keys(masks)], says).join();
  if (got !== "none,hup,int,term") throw new Error(got);
  let why = ""; try { unblocked(7, () => ["odd"], says); } catch (e) { why = (e as Error).message; }
  if (!why.includes("SigBlk cannot be read")) throw new Error(why);
});
