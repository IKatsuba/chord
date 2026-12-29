// The ten sessions that the site shows, for tool/recordings.ts: what is typed, what the scripted agents do, and when each screen is taken.
/** One frame: at `ms` after the one before something is done, or only time goes by, and the screen is taken once it shows what it is to show and stands still. */
export type Beat = {
  ms: number;
  /** Text that is typed as it is. */
  types?: string;
  /** A key as tmux names it. */
  key?: string;
  /** The agents that wait at this cue go on. */
  cue?: string;
  /** Chord has left by then, and the screen is what it leaves behind. */
  leaves?: true;
  /** The sessions so far, the latest first, were so many hours ago, and chord is started again with these words. */
  again?: { args: string[]; hours: number[] };
  /** What the screen then has. Without it any change of the screen will do, and where nothing was done none is asked for. */
  shows?: RegExp;
  /** What the agents then have in their log, a line for each: for what a small screen has no room to tell. */
  logs?: RegExp[];
  label?: string;
};
export type Scene = {
  /** What chord is started with, beside the scripted agent. Without words no agent is given and none can start. */
  args: string[];
  /** What is in the project, by path. */
  files?: Record<string, string>;
  /** What its first screen has. */
  first: RegExp;
  /** What an agent does for each text that comes to it, in the words of tool/live/agent.ts. */
  replies: Record<string, string>;
  beats: Beat[];
};

const CLAUDE = "claude-opus-5-6", CODEX = "gpt-6.3-astra";
/** What a person has chosen. */
export const settings = { theme: "dark", agent: "claude", agents: { claude: { model: CLAUDE }, codex: { model: CODEX } } };
const select = (id: string, name: string, category: string, currentValue: string, options: Record<string, string>) => ({ id, name, category, type: "select", currentValue, options: Object.entries(options).map(([value, name]) => ({ value, name })) });
/** What each scripted agent offers, whichever it stands for. */
export const options = [
  select("mode", "Mode", "mode", "default", { default: "Default", acceptEdits: "Accept edits", plan: "Plan", auto: "Auto" }),
  select("model", "Model", "model", CLAUDE, { [CLAUDE]: "Claude Opus 5.6", [CODEX]: "GPT-6.3 Astra" }),
  select("effort", "Effort", "thought_level", "medium", { low: "Low", medium: "Medium", high: "High" }),
];

/** A recorder's label, as the site shows it below the screen. */
const cut = (label: string) => label.length > 40 ? `${label.slice(0, 39)}…` : label;
const wait = (ms: number): Beat => ({ ms }), cue = (ms: number, cue: string, shows?: RegExp): Beat => ({ ms, cue, shows });
/** A line typed and, once it could be read, sent. */
const line = (ms: number, text: string, shows?: RegExp): Beat[] => [{ ms, types: text, label: cut(`typed ${text}`) }, { ms: 1500, key: "Enter", shows, label: "enter" }];
/** The tokens of a turn that is over: a hundredth of what the model holds. */
const SPENT = "spent:1000/200/800/-/-/2000", READY = /claude · Claude Opus 5\.6/, WORKING = /Working… \(/, USED = /~1% (context )?used/;

/** A call of chord's own server. A value that is no text goes as JSON. */
const call = (tool: string, args: Record<string, unknown>) => `call:${tool}?${new URLSearchParams(Object.entries(args).map(([k, v]) => typeof v === "string" ? [k, v] : [`${k}:`, JSON.stringify(v)]))}`;

const GREET = "Greet people by name with a template literal", NOTES = "Write the release notes into notes.txt";
const LOOK = "Find where session updates are routed and where tool calls are drawn, in parallel", LAND = "Walk me through landing a change";
const TEAM = "fix bugs the way we do by hand: a failing test first, then the fix on codex, then a review";
/** The team that is proposed, in short, so that the whole of it stands on a desktop's screen. */
const PROPOSED = {
  name: "bugfix", description: "Fixes a bug end to end — a failing test first, then the fix, then a review.", lead: { agent: "claude", model: CLAUDE, mode: "default" },
  members: [
    { name: "tester", role: "Writes the failing test, then proves the fix", agent: "claude", model: CLAUDE, mode: "acceptEdits", instructions: "Write the smallest test that fails for the bug's own reason." },
    { name: "coder", role: "Writes the fix, in the files the lead names", agent: "codex", model: CODEX, mode: "auto", instructions: "Make that test pass with the smallest change; never touch tests." },
    { name: "reviewer", role: "Reads the diff and edits nothing", agent: "claude", model: CLAUDE, mode: "plan", instructions: "Read the diff against the job and the test; change nothing." },
  ],
  body: "One writer per file at a time. The lead writes to main when the job is done.",
};
const HAND = "Hand issue 214 to the bugfix team", FIX = "Fix the parser, and have the README say what changed";
const says = (text: string) => `says:${encodeURIComponent(text)}`, tell = (text: string, to?: string) => call("send_message", { text, ...(to ? { to } : {}) });
const received = (from: string) => `${says(`Received the message from ${from}.`)} ${SPENT}`;
const JOB = "Issue 214: a string at the end of a line loses its closing quote. readString in src/parse/tokenize.ts stops at the newline before it consumes the quote. Add a test that fails for that reason, fix it, and have the diff reviewed. Report to me when it is done.";
/** What the lead of the team opens each member with. */
const JOBS = {
  tester: "Write a test in tests/parse/tokenize_test.ts that fails because a string at the end of a line loses its closing quote. Edit tests/ only. Tell me when it fails for that reason.",
  coder: "You will edit src/parse/tokenize.ts, and only it, once tester's test fails. Read it now; change nothing yet.",
  reviewer: "Read the diff once coder has one, and the test with it. Edit nothing.",
};
/** What the members of the team tell one another and main. */
const TOLD = {
  main: "On it. tester is writing a failing test in tests/parse/tokenize_test.ts; coder waits for it and will edit src/parse/tokenize.ts only. I will report when the test fails for the bug's own reason.",
  lead: 'It fails for that reason: "a" at the end of a line comes back as "a, with no closing quote. Only tests/parse/tokenize_test.ts changed.',
  coder: "The failing test is in tests/parse/tokenize_test.ts and stays mine. Fix readString so it passes; I will run the suite after.",
  tester: "Reading src/parse/tokenize.ts now. Tell me when your test fails.",
};
const PARSER = "Run the parser tests and fix what fails", DOCS = "Say in the README what changed", TWO_FAIL = "Ran bun dev test tests/parse: 2 failures, both in tests/parse/printer_test.ts.", ALL_PASS = "All 214 parser tests pass now.";
/** The last line of each piece of the reply that is seen to come: a blank line or the end of a block alone changes nothing on the screen. */
const PIECES = [1, 3, 4, 5, 7, 9, 10, 11, 12, 13, 15, 17, 18, 22, 23, 24, 25, 27, 28, 29, 30, 33, 35, 36, 37, 39, 41, 43, 44, 45];
/** The prompts of three sessions, and that each is over and another begun. */
const EARLIER = ["Explain src/ui/state.ts", "Add a --json flag to the agents command", "Tidy the README's install section"];
const FRESH = /^(?!.*This reply came).*claude · Claude Opus 5\.6/;
export const scenes: Record<string, Scene> = {
  start: { args: [], first: /Select agent/, replies: {}, beats: [] },
  edit: {
    args: ["claude"], first: READY,
    replies: { [GREET]: `cue:edits play:edit.1-1 cue:edited play:edit.2-3 ${SPENT}` },
    beats: [...line(800, GREET, WORKING), cue(1500, "edits", /Edit\(src\/greeting\.ts\)/), cue(800, "edited", USED)],
  },
  codeblocks: {
    args: ["claude"], first: READY,
    replies: { [LAND]: `${PIECES.map((to, i) => `cue:${i} play:markdown.${(PIECES[i - 1] ?? 0) + 1}-${to}`).join(" ")} cue:over play:markdown.46-46 ${SPENT}` },
    beats: [...line(800, LAND, WORKING), ...PIECES.map((_, i) => cue(i ? 750 : 1500, `${i}`)), cue(750, "over", USED)],
  },
  subagents: {
    args: ["claude"], first: READY,
    replies: { [LOOK]: "cue:sends play:subagent.1-7 cue:reads play:subagent.8-10 cue:never" },
    beats: [...line(800, LOOK, WORKING), cue(1500, "sends", /Running 2 agents/), cue(1000, "reads", /2 tool uses/), wait(1000)],
  },
  resume: {
    args: ["claude"], first: READY,
    replies: Object.fromEntries(EARLIER.map((text, i) => [text, `cue:${i} play:text.1-4 ${SPENT}`])),
    beats: [
      ...EARLIER.flatMap((text, i) => [...line(i ? 3000 : 800, text, WORKING), cue(1500, `${i}`, USED), ...line(3000, "/clear", FRESH)]),
      ...line(3000, "/exit").map((beat) => beat.key ? { ...beat, leaves: true as const } : beat),
      { ms: 1500, again: { args: ["claude", "--resume"], hours: [2, 26, 75] }, shows: /Resume a session.*3 days ago/, label: "started again" },
      wait(3000),
    ],
  },
  fork: {
    args: ["claude"], first: READY,
    replies: { [GREET]: `cue:edits play:edit.1-3 ${SPENT}` },
    beats: [...line(800, GREET, WORKING), cue(1500, "edits", USED), ...line(1500, "/fork arrow-function", /── forked from main/)],
  },
  proposal: {
    args: ["claude"], first: READY,
    replies: { [TEAM]: `cue:proposes ${call("propose_team", PROPOSED)}` },
    beats: [...line(800, `/team new ${TEAM}`, WORKING), cue(1500, "proposes", /Save team bugfix\?/)],
  },
  team: {
    args: ["claude"], first: READY, files: { ".chord/teams/bugfix.md": Deno.readTextFileSync(new URL("bugfix.md", import.meta.url)) },
    replies: {
      [HAND]: `cue:hands ${call("list_teams", {})} ${call("run_team", { team: "bugfix", job: JOB })} ${says("bugfix has the job. Its lead will report here; you can look in with ↓.")} ${SPENT}`,
      [JOB]: `${Object.entries(JOBS).map(([member, prompt]) => `cue:${member} ${call("open_agent", { member, prompt })}`).join(" ")} cue:reports ${tell(TOLD.main, "main")} ${says("tester, coder and reviewer are open; I wait for tester's test.")} ${SPENT}`,
      [JOBS.coder]: `cue:reads ${tell(TOLD.tester, "tester")} ${says("Waiting for tester's test.")} ${SPENT}`,
      [JOBS.reviewer]: `cue:reads ${says("Waiting for coder's diff.")} ${SPENT}`,
      [JOBS.tester]: `cue:tests ${tell(TOLD.lead, "bugfix")} ${tell(TOLD.coder, "coder")} cue:asks askt:${encodeURIComponent("`bun dev test tests/parse`")}`,
      [TOLD.main]: received("bugfix · claude"), [TOLD.lead]: `cue:asks ${received("tester · claude")}`, [TOLD.coder]: `cue:asks ${received("tester · claude")}`,
    },
    // One member after another: a phone names the one that has worked longest.
    beats: [
      ...line(800, HAND, WORKING), cue(1500, "hands", /look in with ↓/), ...["tester", "coder", "reviewer"].map((member, i) => ({ ...cue(i ? 500 : 1500, member), logs: [new RegExp(`"prompt":.*member=..${member}`)] })),
      cue(1000, "reports", /Received the message from bugfix/),
      { ...cue(1500, "reads"), logs: [/"call":"send_message".*Reading src\/parse/] },
      { ...cue(1500, "tests"), logs: [/"prompt":.*It fails for that reason/, /"prompt":.*The failing test is in/] }, cue(1500, "asks", /tester needs your permission/), wait(1000),
    ],
  },
  agents: {
    args: ["claude"], first: READY,
    replies: {
      [FIX]: `cue:opens ${says("I will open parser on the tests and docs on the README.")} ${[["parser", PARSER], ["docs", DOCS]].map(([name, prompt]) => call("open_agent", { agent: "codex", model: CODEX, prompt, name })).join(" ")} cue:waits ${says("Waiting on parser.")} ${SPENT}`,
      [PARSER]: `cue:fails ${tell(TWO_FAIL)} cue:passes ${tell(ALL_PASS)} ${says("I will run the parser tests on each change.")} ${SPENT}`,
      [DOCS]: "cue:writes play:permission.1-2",
      [TWO_FAIL]: received("parser · codex"), [ALL_PASS]: received("parser · codex"),
    },
    beats: [
      ...line(800, FIX, WORKING), cue(1500, "opens", /docs +codex/), cue(500, "waits", /Waiting on parser/), cue(800, "writes", /docs needs your permission/),
      cue(800, "fails", /Received the message from parser/), cue(1000, "passes", /All 214 parser tests pass now.*Received the message/), wait(1000),
    ],
  },
  permission: {
    args: ["claude"], first: READY,
    replies: { [NOTES]: "cue:writes play:permission.1-2" },
    beats: [...line(800, NOTES, WORKING), cue(1500, "writes", /Do you want to proceed\?/), wait(1000)],
  },
};
