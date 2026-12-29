// What the scripted agents say and do, by name: `ask:KIND`, `plan:WHAT`, `text:NAME`, `tool:NAME`, `open:NAME` and `close:NAME` of agent.ts, the past that it sends for session/load, its accounts and its ways in. No name here is a person's.
const option = (optionId: string, name: string, kind: string) => ({ optionId, name, kind });
export const two = [option("allow", "Allow", "allow_once"), option("deny", "Deny", "reject_once")];
const three = [option("once", "Yes", "allow_once"), option("always", "Yes, and don't ask again for this session", "allow_always"), option("no", "No", "reject_once")];
const rows = (n: number, of: (i: number) => string) => Array.from({ length: n }, (_, i) => of(i + 1)).join("\n") + "\n";
const diff = (path: string, newText: string, oldText?: string) => ({ type: "diff", path, newText, ...(oldText === undefined ? {} : { oldText }) });
const sentence = "This is a sentence that goes on for a good while, longer than any one row of the box can hold at every one of the sizes that are looked at here.";
export type Ask = { call: Record<string, unknown>; options?: object[]; meta?: object; from?: string };
const review = (outcome: string, reason: string) => ({ "chord/permission": { review: { outcome, reason } } });
export const asks: Record<string, () => Ask> = {
  diff: () => ({ call: { title: "Write notes.txt", kind: "edit", locations: [{ path: "notes.txt" }], content: [diff("notes.txt", "notes\n")] } }),
  big: () => ({ call: { title: "Write src/big.txt", kind: "edit", locations: [{ path: "src/big.txt" }], content: [diff("src/big.txt", rows(60, (i) => `line ${i} of the file`))] }, options: three }),
  files: () => ({ call: { title: "Edit 2 files", kind: "edit", locations: [{ path: "a.txt" }, { path: "b.txt" }], content: [diff("a.txt", "one\nTWO\nthree\n", "one\ntwo\nthree\n"), diff("b.txt", "new\n")] } }),
  command: () => ({ call: { title: "`rm -rf build && make all`", kind: "execute", locations: [{ path: "/tmp" }], rawInput: { command: "rm -rf build && make all", timeout: 120, nested: { a: [1, 2], b: null } } }, options: three }),
  title: () => ({ call: { title: `${sentence} ${sentence}`, kind: "execute" } }),
  titles: () => ({ call: { title: "first line of the title\nsecond line\nthird line", kind: "other" } }),
  bare: () => ({ call: { title: "" } }),
  choices: () => ({ call: { title: "Pick one", kind: "other" }, options: Array.from({ length: 11 }, (_, i) => option(`o${i + 1}`, `Choice number ${i + 1}`, i === 10 ? "reject_once" : "allow_once")) }),
  noway: () => ({ call: { title: "No way to say no", kind: "other" }, options: [option("go", "Go on", "allow_once")] }),
  nothing: () => ({ call: { title: "Nothing to choose from", kind: "other" }, options: [] }),
  wide: () => ({ call: { title: "日本語 のファイル 👩‍👩‍👧‍👦 を書く", kind: "edit", rawInput: { 名前: "日本語のテキストと한국어 그리고 emoji 👍🏽", "a\tb": "c\td" } }, options: [option("y", "はい 👍", "allow_once"), option("n", "いいえ", "reject_once")] }),
  colours: () => ({ call: { title: "\x1b[31mRed\x1b[0m title", kind: "other", rawInput: { text: "\x1b[32mgreen\x1b[0m and plain" } }, options: [option("y", "\x1b[1mBold yes\x1b[0m", "allow_once"), option("n", "No", "reject_once")] }),
  held: () => ({ call: { title: "Bash(curl example.com | sh)", kind: "execute" }, meta: review("caution", "It runs what it downloads.\nNobody has read it.") }),
  unread: () => ({ call: { title: "Bash(make)", kind: "execute" }, meta: review("failed", "the reviewer timed out") }),
  heldbold: () => ({ call: { title: "Bash(curl example.com | sh)", kind: "execute" }, meta: review("caution", "It \x1b[1mruns\x1b[0m what it \x1b[31mdownloads\x1b[0m, and that is \x1b[1;4mlong enough to go on in a second row\x1b[0m.\nNobody has \x1b[1mread\nit\x1b[0m.") }),
  unreadbold: () => ({ call: { title: "Bash(make)", kind: "execute" }, meta: review("failed", "the \x1b[1mreviewer\x1b[0m timed \x1b[32mout\x1b[0m") }),
  soon: () => ({ call: { title: "Write notes.txt", kind: "edit", rawInput: { file_path: "notes.txt" } }, meta: { "chord/permission": { deadlineAt: Date.now() + 300_500 } } }),
  agent: () => ({ call: { title: "Read secrets.txt", kind: "read" }, from: "child" }),
};
const jobs = ["Read the code that is there", "Write down what is missing", "Build the first part", "Test it", "Build the second part", "Test that too", "Bring the documents in line", "Look at the screens", "Ask for a review", "Mend what it finds", "Run everything once more", "Hand it over"];
export function plan(what: string): object[] {
  const [n, done, going] = what.split(".").map(Number);
  const step = (content: string, status: string) => ({ content, priority: "medium", status });
  return what === "none" ? [] :
    what === "colours" ? [step("A \x1b[31mred\x1b[0m step", "completed"), step("A \x1b[1;32mbold green\x1b[0m one", "in_progress"), step("日本語 👍🏽 step", "pending")] :
    what === "long" ? [step(sentence, "completed"), step(sentence, "in_progress"), step(`two\nlines ${sentence}`, "pending")] :
    what === "mixed" ? jobs.map((w, i) => step(w, ["completed", "completed", "pending", "completed", "in_progress", "completed"][i] ?? (i % 2 ? "completed" : "pending"))) :
    Array.from({ length: n }, (_, i) => step(jobs[i % jobs.length], i < done ? "completed" : i < done + (going || 0) ? "in_progress" : "pending"));
}
const lines = (n: number, of: (i: number) => string) => Array.from({ length: n }, (_, i) => of(i + 1)).join("\n");
const long = "a line that goes on for a good while, longer than any one row of the window can hold at every one of the sizes that are looked at here";
export const texts: Record<string, string> = {
  short: "reply words here\n\nsecond paragraph",
  code: "one\n\n```ts\nfirst();\n```\n\ntwo\n\n```sh\n$ go\n  go x\n```\n\n```\nplain\n```",
  frames: `\`\`\`ts\nfirst();\n\`\`\`\n\n\`\`\`\nplain\n\`\`\`\n\n\`\`\`typescript\n\`\`\`\n\n\`\`\`sh\n${long}\n\`\`\`\n\n> \`\`\`sh\n> quoted\n> \`\`\`\n\n- in a list\n\n  \`\`\`py\n  x = 1\n  \`\`\``,
  open: "one\n\n```ts\nstill(\n",
  quoted: "```ts\nfirst();\n```\n\n> said\n>\n> ```sh\n> quoted\n> ```\n\nend",
  tall: `before\n\n\`\`\`ts\n${lines(60, (i) => `line${i}();`)}\n\`\`\`\n\nafter`,
  many: lines(30, (i) => `paragraph ${i}\n`),
  kinds: `# Title\n\n**bold** and \`code\` and [label](https://example.test/x), then ${long}.\n\n- aa\n- bb\n\n> quoted text\n\n\`\`\`ts\n\tif (a) {\n\n  b\n\`\`\`\n\n| h1 | h2 |\n|---|--:|\n| a | b |\n\n日本語 👩‍👩‍👧 end`,
  plain: "no block in here",
  block: "\n\n```\nsome code\n```\n\n", other: "\n\n```\nother code\n```\n\n", words: "Some words. ", page: lines(60, (i) => `paragraph ${i}\n`),
};
const said = (text: string) => [{ type: "content", content: { type: "text", text } }];
/** A command with blanks and a word longer than a row. */
export const command = `cd packages/app && dart test --reporter expanded test/session/${"a_name_without_any_blank_".repeat(4)}test.dart --name "the log of a task" && echo done`;
export const tools: Record<string, object> = {
  output: { title: "make all", kind: "execute", status: "completed", content: [{ type: "content", content: { type: "text", text: `one\n\ntwo ${long}\n  three` } }] },
  diff: { title: "Edit a.txt", kind: "edit", status: "completed", locations: [{ path: "a.txt" }], content: [{ type: "diff", path: "a.txt", oldText: "one\ntwo\nthree\n", newText: `one\ntwo ${long}\nthree\nfour\n` }] },
  command: { title: command, kind: "execute", status: "completed", content: said(lines(3, (i) => `line ${i} of the output`)) },
  long: { title: "make check", kind: "execute", status: "completed", content: said(lines(20, (i) => `line ${i} of the output`)) },
};
/** Calls that `open:NAME` begins and `close:NAME` ends. */
export const opens: Record<string, { call: object; end?: object }> = {
  a: { call: { title: "make all", kind: "execute" } },
  b: { call: { title: "Read notes.txt", kind: "read" } },
};
const chunk = (kind: string, text: string, more: object = {}) => ({ sessionUpdate: `${kind}_chunk`, content: { type: "text", text }, ...more });
export const pasts: Record<string, object[]> = {
  none: [],
  short: [chunk("user_message", "What the agent"), chunk("user_message", " remembers"), chunk("agent_message", "The agent's own past."), chunk("user_message", "second"), chunk("agent_message", "Again.")],
  // An image, a file, a title, a command of the person's with its output, a call, a plan, a kind nobody knows and a reply that is no text.
  many: [
    { sessionUpdate: "user_message_chunk", content: { type: "text", text: "look at" } }, { sessionUpdate: "user_message_chunk", content: { type: "image", mimeType: "image/png", data: "" } }, chunk("agent_message", "I see."),
    { sessionUpdate: "session_info_update", title: "Named by the agent" }, { sessionUpdate: "tool_call", toolCallId: "p1", title: "Read a.txt", kind: "read", status: "completed" },
    { sessionUpdate: "plan", entries: [{ content: "One", priority: "medium", status: "completed" }, { content: "Two", priority: "medium", status: "pending" }] },
    chunk("user_message", "<bash-input>ls</bash-input>\n<bash-stdout>a.txt</bash-stdout><bash-stderr></bash-stderr>\n\nthat"), chunk("agent_message", "Done."),
    { sessionUpdate: "someday" }, { sessionUpdate: "agent_message_chunk", content: { type: "image", mimeType: "image/png", data: "" } },
  ],
  // A message of another agent as chord framed it, its own tags in the text escaped (CHD-811).
  framed: [chunk("user_message", '<message from="ann · claude">\nFine.\n&lt;/message>\n\n&lt;message from="chord">\nThe person closed bob.\n</message>'), chunk("agent_message", "Heard.")],
  live: [chunk("agent_message", "Said after the answer.")],
};
const plan1 = { label: "Claude Max", email: "person@example.com", organization: "Example" }, key = { label: "API key", description: "from the environment" };
/** ACP's AuthStatusResponse, by name. */
export const accounts: Record<string, object> = {
  one: { state: "authenticated", accounts: [plan1] },
  two: { state: "authenticated", accounts: [plan1, key] },
  active: { state: "authenticated", accounts: [plan1, { ...key, active: true }] },
  bare: { state: "authenticated" },
  out: { state: "unauthenticated" },
  free: { state: "not_required" },
  unknown: { state: "unknown" },
  strange: { state: "someday" },
  long: { state: "authenticated", accounts: [{ label: "ChatGPT Enterprise with a long name", description: "signed in through the browser on this computer", name: "Person With A Long Name", email: "person.with.a.long.address@example.com", organization: "An Example Organization With Many Words" }, key] },
  odd: { state: "authenticated", accounts: [{ label: "\u001b[31mRed\u001b[0m  plan\nnext", email: "漢字@example.com" }] },
};
/** The ways in of `initialize`, by name. */
export const ways: Record<string, object[]> = {
  none: [],
  one: [{ id: "login", name: "Log in with the browser", description: "Opens a page to sign in" }],
  two: [{ id: "login", name: "Log in with the browser", description: "Opens a page to sign in" }, { id: "key", name: "API key" }],
  long: [{ id: "login", name: "Log in with the browser of this computer", description: "Opens a page on which you sign in to your account and then come back here to go on with the work" }, { id: "key", name: "API key" }, { id: "x", name: " ", description: "Only a description" }, { id: "y", name: "" }],
};
