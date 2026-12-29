// What the agent of the shots asks the person for, by name: `form:KIND` and `put:KIND` of agent.ts. The forms of the adapters are taken from the adapters' sources.
type Schema = Record<string, unknown>;
const form = (message: string, properties: Schema, required: string[] = [], more: Schema = {}, meta?: Schema) => ({ mode: "form", message, requestedSchema: { type: "object", ...more, properties, ...(required.length ? { required } : {}) }, ...(meta ? { _meta: meta } : {}) });
const link = (url: string, message = "Sign in to Example to continue") => ({ mode: "url", elicitationId: "link", message, url });
const pick = (...of: (string | [string, string] | [string, string, string])[]) => of.map((o) => typeof o === "string" ? { const: o, title: o } : { const: o[0], title: o[1], ...(o[2] ? { description: o[2] } : {}) });
const str = (title: string, more: Schema = {}) => ({ type: "string", title, ...more });
const long = "This is a sentence that goes on for a good while, longer than any one row of the box can hold at every one of the sizes that are looked at here.";
const all = {
  name: str("Project name", { description: "Lowercase, dashes allowed", minLength: 3, maxLength: 20 }), email: str("Contact email", { format: "email" }),
  replicas: { type: "integer", title: "Replicas", minimum: 1, maximum: 9, default: 2 }, ratio: { type: "number", title: "Traffic share", description: "Share of traffic sent here, from 0 to 1", minimum: 0, maximum: 1 },
  public: { type: "boolean", title: "Public", default: false }, region: str("Region", { oneOf: pick(["eu", "Europe"], ["us", "United States"], ["ap", "Asia Pacific"]) }), tags: { type: "array", title: "Tags", items: { type: "string", enum: ["web", "api", "worker"] } },
};
const other = str("Other", { description: "Type your own answer, or add a note to the option you chose above (optional)." });
const claude = (questions: [string, string, unknown[], boolean?][]) => form("Please answer the following questions.", Object.fromEntries(questions.flatMap(([title, description, options, multi], i) => [[`question_${i}`, multi ? { type: "array", title, description, items: { anyOf: options } } : { type: "string", title, description, oneOf: options }], [`question_${i}_custom`, other]])));
const codex = (ms?: number) => form("Codex needs your input to continue.", {
  next: str("What would you like to focus on next?", { description: "Next step", _meta: { codex: { isOther: true, isSecret: false } }, oneOf: pick("Plan a change (Recommended)", ["Review existing work", "Review existing work", "Read what is there first"], ["None of the above", "None of the above", "Provide a different answer in the note field."]) }),
  next_note: str("Additional answer or note", { _meta: { codex: { questionId: "next", role: "user_note", isSecret: false } } }), token: str("Paste the API token for the staging deploy.", { description: "Token", _meta: { codex: { isOther: false, isSecret: true } } }),
}, ["next", "token"], {}, { codex: ms === undefined ? {} : { autoResolutionMs: ms } });
const language: [string, string, unknown[]] = ["Language", "Which language should helper scripts use?", pick(["Deno (TypeScript) (Recommended)", "Deno (TypeScript) (Recommended)", "Runs from source with inline npm: and jsr: imports, no package manager"], ["Python", "Python", "Only where a library has no JS or TS equivalent"])];
const wide: Record<string, () => Record<string, unknown>> = {
  all: () => form("Set up the deploy target", all, ["name", "replicas", "region"]),
  one: () => form("Name the branch", { branch: str("Branch") }),
  must: () => form("Name the branch", { branch: str("Branch") }, ["branch"]),
  filled: () => form("Name the branch", { branch: str("Branch", { default: "main" }) }, ["branch"]),
  yes: () => form("Is it fine to go on?", { go: { type: "boolean", title: "Go on" } }),
  none: () => form("Nothing to fill in here", {}),
  named: () => form(`${long} ${long}`, { ...all }, ["name"], { title: "Deploy target", description: `What it is for. ${long}` }),
  many: () => form("A good many fields", Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`f${i + 1}`, str(`Field ${i + 1}`, i % 3 ? {} : { description: `What field ${i + 1} is for` })])), ["f1", "f9"]),
  options: () => form("Pick a word", { word: str("Word", { enum: Array.from({ length: 40 }, (_, i) => `word ${i + 1}`) }), more: { type: "array", title: "More", description: "As many as you like", items: { enum: Array.from({ length: 40 }, (_, i) => `word ${i + 1}`) } } }),
  odd: () => form("What chord cannot ask for", { obj: { type: "object", title: "An object" }, list: { type: "array", title: "Free list", items: { type: "string" } }, name: str("Name"), bare: {} }, ["obj"]),
  colours: () => form("\x1b[31mRed\x1b[0m message\nin two rows 日本語", { "日本語": str("日本語 👩‍👩‍👧‍👦", { description: "\x1b[32mgreen\x1b[0m and\nmore" }), tab: str("a\tb") }),
  // Two words of a session's own: a form with a token in it, which no mark says is one.
  token: () => form("Sign in", { token: str("Token") }, ["token"]),
  claude: () => claude([language, ["Checks", "Which checks should run before a commit?", pick("Types", "Lint", "Tests"), true]]),
  claudeone: () => claude([language]),
  claudemany: () => claude([language, ["Checks", "Which checks should run before a commit?", pick("Types", "Lint", "Tests"), true], ...["Third", "Fourth"].map((n): [string, string, unknown[]] => [n, `${n}: ${long}`, pick(...Array.from({ length: 12 }, (_, i): [string, string, string] => [`o${i}`, `Option ${i + 1}`, `What option ${i + 1} is for`]))])]),
  // What may break the rows: escapes, a tab, wide letters, more rows than one, a step's name and an option longer than the box.
  claudeodd: () => claude([
    ["\x1b[31mRed\x1b[0m\ttab", `${long}\nIn two rows 日本語 👩‍👩‍👧‍👦`, pick(["a", `\x1b[32mgreen\x1b[0m\nand more`, "Of\ttwo\nrows"], ["b", long, `${long} ${long}`], ["c", "日本語".repeat(30), "日本語".repeat(40)])],
    ...["A name as long as a sentence", "日本語の名前がここにあります", "Fourth", "Fifth", "Sixth"].map((n): [string, string, unknown[], boolean] => [n, "Which of these?", pick("One", "Two"), true]),
  ]),
  claudetab: () => claude([["A long\tname", "Which?", pick("One", "Two")], ["Short", "Which of these?", pick("One", "Two")]]),
  codex: () => codex(300_000), codexsoon: () => codex(6_000), codexfree: () => codex(),
  droid: () => form("Droid needs your answers to continue.", {
    question_0: str("Storage", { description: "Where should uploads be kept?", oneOf: pick(["option_0", "Local disk"], ["option_1", "S3 bucket"], ["other", "Other answer"]) }), question_0_other: str("Storage: Other answer"),
    question_1: { type: "array", title: "Formats", description: "Which formats should be accepted?", minItems: 1, uniqueItems: true, items: { anyOf: pick(["option_0", "PNG"], ["option_1", "JPEG"], ["other", "Other answer"]) } }, question_1_other: str("Formats: Other answer"),
    question_2: str("Bucket", { description: "What should the bucket be called?", minLength: 1 }),
  }, ["question_0", "question_1", "question_2"]),
  opencode: () => form("Questions", { q0: str("Tests", { description: "Where should the new tests go?", oneOf: pick(["Beside the module", "Beside the module", "tests/ mirrors src/"], "In one file") }), q0_custom: str("(other)") }),
  dimcode: () => form("Please answer the following questions.", { deploy: str("Deploy", { description: "Where should it deploy?", oneOf: pick("Staging", "Production") }), __custom_0: str("Deploy: custom answer", { _meta: { lody: { elicitation: { customAnswerFor: "deploy" } } } }) }, [], {}, { lody: { elicitation: { questions: [] } } }),
  link: () => link("https://ask.invalid/oauth/authorize?client=abc&state=9f2c"),
  linklong: () => link(`https://ask.invalid/oauth/authorize?${"client=abc&state=9f2c&".repeat(30)}`, `${long}\n${long}`),
  linkfile: () => link("file:///etc/passwd"), linkjs: () => link("javascript:alert(1)"), linknone: () => link("not a link"),
  linklike: () => link("https://аsk.invalid/login"), linkuser: () => link("https://ask.invalid@evil.test/login"), linksix: () => link("http://[::1]:8080/x"), linkspace: () => link("  https://ask.invalid/a b  "), linkcolour: () => link("https://ask.invalid/\x1b[31mred"),
};
export const forms = wide;
/** Kinds that an adapter asks under a call of its own. */
export const called = /^claude/;
const plan = "# Route updates by session\n\n1. Read src/acp/connection.ts.\n2. Move the routing into src/session/session.ts.\n3. Run the tests.";
const todos = [{ id: "read", content: "Read the connection", status: "completed" }, { id: "move", content: "Move the routing", status: "in_progress" }, { id: "test", content: "Run the tests", status: "pending" }, { id: "gone", content: "Left out", status: "cancelled" }];
const cursor = (more: Schema) => (toolCallId: string) => ({ method: "cursor/create_plan", params: { toolCallId, plan, todos: [], ...more } });
const grok = (more: Schema) => (toolCallId: string, sessionId: string) => ({ method: "x.ai/exit_plan_mode", params: { sessionId, toolCallId, ...more } });
const pages = Array.from({ length: 60 }, (_, i) => `${i + 1}. Step ${i + 1} of it`).join("\n");
export const puts: Record<string, (toolCallId: string, sessionId: string) => { method: string; params: object }> = {
  cursor: cursor({ name: "Route updates by session", overview: "Split the session routing out of the connection.", todos, phases: [{ name: "Move", todos: todos.slice(1, 3) }] }),
  cursorbare: cursor({}), cursorempty: cursor({ plan: "" }), cursorlong: cursor({ plan: pages }), cursorbad: cursor({ todos: "three" }),
  grok: grok({ planContent: plan }), grokempty: grok({}), groklong: grok({ planContent: pages }), grokwrong: (toolCallId) => ({ method: "x.ai/exit_plan_mode", params: { sessionId: "another", toolCallId, planContent: plan } }),
};
