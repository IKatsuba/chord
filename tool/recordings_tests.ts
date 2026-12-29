// What tool/recordings.ts makes of a screen, what it takes for a change, and what it never writes: `deno test -A tool/recordings_tests.ts`, from
// the root. No chord is started.
import { alone, difference, fileOf, type Frame, isSame, lengthOf, type Recording, rowsOf, secrets, SIZES, told } from "./recordings/frames.ts";
import { put, settled } from "./recordings.ts";
import { scenes } from "./recordings/scenes.ts";

const same = (got: unknown, want: unknown) => { const [a, b] = [got, want].map((each) => JSON.stringify(each)); if (a !== b) throw new Error(`${a}\n\nnot\n\n${b}`); };
const fails = (does: () => unknown, why: string) => { let said = "nothing"; try { does(); } catch (e) { said = (e as Error).message; } if (!said.includes(why)) throw new Error(`${said}, not ${why}`); };
const frame = (at: number, rows: string[], label: string | null = null): Frame => ({ at, rows, label });
const of = (...frames: Frame[]): Recording => ({ version: 1, cols: 40, rows: frames[0].rows.length, frames });

Deno.test("a screen has its rows, none wider than the terminal, and nothing but text and colours", () => {
  same(rowsOf("\x1b[1mab\x1b[0m\n\n", 2, 2), ["\x1b[1mab\x1b[0m", ""]);
  fails(() => rowsOf("a\nb\n", 2, 3), "2 rows, not 3");
  fails(() => rowsOf("\x1b[1mabc\x1b[0m\n", 2, 1), "wider than 2");
  for (const each of ["a\tb", "\x1b]8;;x\x07a"]) fails(() => rowsOf(`${each}\n`, 40, 1), "more in it than text and colours");
});

Deno.test("blanks may have been drawn over anything, and all that can be seen of a row counts", () => {
  // Dim blanks, a colour given twice, one that goes on from the row before, blanks at the end.
  for (const [a, b] of [["\x1b[2m a  b", "\x1b[2m a\x1b[0m  \x1b[2mb"], ["\x1b[1m\x1b[31ma", "\x1b[31;1ma"], ["a  ", "a"], ["\x1b[2m \x1b[0m", ""], ["\x1b[4ma\x1b[0m  \x1b[2m \x1b[0m", "\x1b[4ma\x1b[0m"]]) if (!isSame([a], [b])) throw new Error(`${JSON.stringify(a)} is not ${JSON.stringify(b)}`);
  if (isSame(["\x1b[31ma", "b"], ["\x1b[31ma", "\x1b[31mb"])) throw new Error("a row is taken for one with the colour of the row above, which the player does not give it");
  for (const [a, b] of [["a b", "ab"], ["\x1b[31ma", "\x1b[32ma"], ["\x1b[38;2;1;2;3ma", "\x1b[38;2;1;2;4ma"], ["\x1b[1ma", "a"], ["\x1b[48;5;3m \x1b[0m", " "], ["a\x1b[4m b", "a b"], ["\x1b[4ma \x1b[0m", "\x1b[4ma\x1b[0m"], ["\x1b[48;5;3ma \x1b[0mb", "\x1b[48;5;3ma\x1b[0m b"], ["\x1b[48;5;3ma  \x1b[0m", "\x1b[48;5;3ma \x1b[0m"]]) if (isSame([a], [b])) throw new Error(`${JSON.stringify(a)} is taken for ${JSON.stringify(b)}`);
});

Deno.test("each row can be drawn alone: it says again what is on from the rows above, and leaves nothing on", () => {
  same(alone(["\x1b[2ma", "b", "\x1b[38;2;1;2;3mc", "d\x1b[22m", "\x1b[1;48;5;7;4:3me", "\x1b[24;49mf\x1b[0m", "g"]), [
    "\x1b[2ma\x1b[0m", "\x1b[2mb\x1b[0m", "\x1b[2m\x1b[38;2;1;2;3mc\x1b[0m", "\x1b[2;38;2;1;2;3md\x1b[22m\x1b[0m", "\x1b[38;2;1;2;3m\x1b[1;48;5;7;4:3me\x1b[0m", "\x1b[38;2;1;2;3;1;48;5;7;4:3m\x1b[24;49mf\x1b[0m", "g",
  ]);
  same(rowsOf("\x1b[2ma\nb\n", 1, 2), ["\x1b[2ma\x1b[0m", "\x1b[2mb\x1b[0m"]);
  // Said once, there is no more to say.
  const once = alone(["\x1b[31;4ma", "b\x1b[24m c", ""]);
  same(alone(once), once);
});

const LIT = "\x1b[38;2;9;9;9m", UNLIT = "\x1b[38;2;1;1;1m", WORK = "\x1b[38;2;5;5;5m";
Deno.test("a clock, the lit mark and the minute of a fork are no change, and nothing beside them is let through", () => {
  const alike = [
    [` ${LIT}›${UNLIT}›› ${WORK}Working… \x1b[0;2m(9s · esc to interrupt)`, ` ${UNLIT}››${LIT}› ${WORK}Working… \x1b[0;2m(1m 10s · esc to interrupt)`],
    [` ${UNLIT}››› ${WORK}Waiting for permission… \x1b[0;2m(0s)`, ` ${LIT}›${UNLIT}›› ${WORK}Waiting for permission… \x1b[0;2m(12s)`],
    ["    main  claude  ◦ idle 0s", "    main  claude  ◦ idle 2m"], ["      ● tester: permission 0s  ✓", "      ● tester: permission 1s  ✓"], ["      ✻ tester: working 9s  ←", "      ✻ tester: working 12s  ←"],
    [" twig · claude · forked from main 0s ago", " twig · claude · forked from main 1s ago"], [" ── forked from main · 19:13 ──", " ── forked from main · 07:02 ──"],
  ];
  for (const [a, b] of alike) if (!isSame([a], [b])) throw new Error(`${a} is not ${b}`);
  const other = [
    [` ${UNLIT}››› ${WORK}Working… (9s · esc to interrupt)`, ` ${UNLIT}››› ${WORK}Working… (9s · ctrl+c to interrupt)`], [` ${UNLIT}››› ${WORK}Working… (9s)`, ` ${UNLIT}››› ${LIT}Working… (9s)`], [` ${UNLIT}››› Working… (9s)`, ` ${UNLIT}›› Working… (9s)`],
    ["    docs  ● permission 9s", "    docs  ◦ idle 9s"], ["      ✻ tester: working 0s  ✓", "      ✻ reviewer: working 0s  ✓"], ["    docs  ✻ working 9s  ← new message", "    docs  ✻ working 9s  ✓ new reply"], ["    main  ◦ idle 0s", "     main  ◦ idle 0s"],
    ["1. 2 hours ago", "1. 3 hours ago"], ["it took 3s", "it took 4s"], ["at 19:13", "at 19:14"], ["~1% context used", "~2% context used"], ["v0.78.0", "v0.79.0"], ["Claude Opus 5.6", "Claude Opus 5.7"],
  ];
  for (const [a, b] of other) if (isSame([a], [b])) throw new Error(`${a} is taken for ${b}`);
});

Deno.test("the mark of what runs is lit or dim, and that of anything else has its one colour", () => {
  const lit = "\x1b[38;2;71;231;165m", dim = "\x1b[2m", done = "\x1b[38;2;78;186;101m", failed = "\x1b[38;2;255;107;128m";
  // The rows as the recordings have them.
  const group = (mark: string, says = "Running 2 agents…") => [` ${mark}⏺ \x1b[0m${says} \x1b[2m(ctrl+o to expand)\x1b[0m`, "\x1b[2m   ├─ \x1b[0;1mAgent\x1b[0m(Find the session layer) \x1b[2m·\x1b[0m"];
  const edit = (mark: string, says = "Running…") => [` ${mark}⏺ \x1b[0;1mEdit\x1b[0m(src/greeting.ts)`, `   \x1b[2m⎿  ${says}\x1b[0m`];
  const write = (mark: string) => [` ${mark}⏺ \x1b[0;1mWrite\x1b[0m(notes.txt)`, "   \x1b[2m⎿  Waiting…\x1b[0m"];
  const team = (mark: string) => [` ${mark}⏺ \x1b[0;1mTeam\x1b[0m(bugfix) \x1b[2m· proposal\x1b[0m`, "   \x1b[2m⎿  Fixes a bug end to end\x1b[0m"];
  for (const runs of [group, edit]) {
    if (!isSame(runs(lit), runs(dim))) throw new Error(`the beat is a change: ${JSON.stringify(runs(lit))}`);
    for (const mark of [done, failed, ""]) for (const beat of [lit, dim]) if (isSame(runs(beat), runs(mark))) throw new Error(`${JSON.stringify(mark)} is taken for the beat`);
  }
  for (const [a, b] of [[write(dim), write(lit)], [team(dim), team(lit)], [group(dim, "Ran 2 agents"), group(lit, "Ran 2 agents")], [edit(dim, "Updated"), edit(lit, "Updated")], [edit(dim).slice(0, 1), edit(lit).slice(0, 1)], [edit(dim), edit(lit).map((r) => ` ${r}`)], [edit(lit), edit(lit, "Updated")]]) if (isSame(a, b)) throw new Error(`${JSON.stringify(a)} is taken for ${JSON.stringify(b)}`);
});

Deno.test("what is new of an agent keeps its place behind the longest of the clocks, which may grow", () => {
  const list = (a: string, b: string) => [`    docs    ● permission ${a}← new message`, `    parser  ◦ idle ${b}✓ new reply`];
  // The longest grows from 9 s to 10 s and moves the column; one that is not the longest does not.
  for (const [a, b] of [[list("9s  ", "3s        "), list("10s  ", "4s         ")], [list("12s  ", "9s         "), list("13s  ", "10s        ")]]) if (!isSame(a, b)) throw new Error(`${a.join("\n")}\nis not\n${b.join("\n")}`);
  for (const b of [list("9s", "3s        "), list("9s ", "3s        "), list("9s    ", "3s          "), list("9s  ", "3s         "), list("10s  ", "3s        ")]) if (isSame(list("9s  ", "3s        "), b)) throw new Error(`moved, and taken for the same:\n${b.join("\n")}`);
});

Deno.test("a recording is another by its size, its frames, their times and labels, their words and colours", () => {
  const was = of(frame(0, ["a", "  ◦ idle 1s"]), frame(900, ["b", ""], "enter"));
  same(difference(was, of(frame(0, ["a", "  ◦ idle 7s"]), frame(900, ["b", ""], "enter"))), undefined);
  same(difference(was, { ...was, cols: 41 }), "1 40x2, 2 frames before, now 1 41x2, 2 frames");
  same(difference(was, of(was.frames[0])), "1 40x2, 2 frames before, now 1 40x2, 1 frames");
  same(difference(was, of(was.frames[0], frame(901, ["b", ""], "enter"))), "frame 1 was at 900 (enter) and is at 901 (enter)");
  same(difference(was, of(was.frames[0], frame(900, ["b", ""]))), "frame 1 was at 900 (enter) and is at 900 (null)");
  same(difference(was, of(was.frames[0], frame(900, ["b", "c"], "enter"))), "frame 1, row 1: blank -> c");
  same(difference(was, of(was.frames[0], frame(900, ["\x1b[1mb\x1b[0m", ""], "enter"))), "frame 1, row 0: b -> b (its colours)");
});

Deno.test("nothing of a machine, a person or a run is written, also where a row breaks it", () => {
  const says = (rows: string[], own: Record<string, string> = {}, label: string | null = null) => secrets(of(frame(0, rows, label)), own);
  same(says([" ~/src/app", " ~/.config/chord/teams/bugfix.md", " src/parse/tokenize.ts:12", " Issue 214, claude-opus-5-6, 1200000 tokens, https://agentclientprotocol.com"], { home: "/Users/somebody" }), []);
  for (const at of ["/Users/x/y", "/private/var/folders/1", "/tmp/chord.1", "/home/x/y"]) same(says([` ${at}`]), ["a folder of a machine"]);
  same(says([" write to some.body@example.org"]), ["an address of a person"]);
  for (const at of ["127.0.0.1:4711", "localhost"]) same(says([` http://${at}/mcp`]), ["an address of a machine"]);
  for (const key of ["Authorization: Bearer x", "sk-abcdefghijklmnop", "ghp_abcdefghijklmnop1234"]) same(says([key]), ["a key"]);
  for (const id of ["437d1ab93f9d", "0f8c2b1e-9d6a-4c1f-8a55-6f2f0c9d7e10", "1735400000000"]) same(says([` ${id} `]), ["an id or a sum"]);
  same(says(["│ \x1b[1mwritten by some\x1b[0m │", "│ body at last │"], { "who runs this": "somebody" }), ["who runs this"]);
  same(says(["a"], { "who runs this": "SOMEBODY" }, "typed for somebody"), ["who runs this"]);
});

Deno.test("a key, an address, an id and a folder are found where a narrow screen breaks them", () => {
  const box = (...rows: string[]) => secrets(of(frame(0, rows.map((row) => `│ ${row.padEnd(14)} │`))));
  same(box("sk-abcdefgh", "ijklmnop"), ["a key"]);
  same(box("the key is sk-abc", "defgh", "ijklmnop", "and more"), ["a key"]);
  same(box("somebody@", "example.org"), ["an address of a person"]);
  same(box("437d1a", "b93f9d"), ["an id or a sum"]);
  same(box("http://127.0.", "0.1:4711/mcp"), ["an address of a machine"]);
  same(box("in /Us", "ers/x/y"), ["a folder of a machine"]);
  same(secrets(of(frame(0, ["   ⎿  \x1b[1msomebody@\x1b[0m", "      example.org"]))), ["an address of a person"]);
  // Two things with a blank row between them are not one.
  same(box("437d1a", "", "b93f9d"), []);
  same(box("Yes, for every", "project ~/.conf", "ig/chord/teams/", "bugfix.md", "src/parse/toke", "nize.ts"), []);
});

Deno.test("what is said on a terminal has no control character but its line ends", () => {
  same(told("a\x1b[31mb\r\n\tc\x9b1m\u202e"), "a\\u{1b}[31mb\\u{d}\n\\u{9}c\\u{9b}1m\\u{202e}");
});

Deno.test("a file is written through no link, and nothing is left beside it when that fails", async () => {
  const dir = await Deno.makeTempDir();
  try {
    Deno.writeTextFileSync(`${dir}/other`, "not ours");
    for (const name of ["a.json", "a.json.new"]) Deno.symlinkSync(`${dir}/other`, `${dir}/${name}`);
    put(`${dir}/a.json`, "ours");
    same([Deno.readTextFileSync(`${dir}/other`), Deno.readTextFileSync(`${dir}/a.json`), Deno.lstatSync(`${dir}/a.json`).isFile], ["not ours", "ours", true]);
    Deno.mkdirSync(`${dir}/full/x`, { recursive: true });
    fails(() => put(`${dir}/full`, "ours"), "directory");
    same([...Deno.readDirSync(dir)].map((e) => e.name).sort(), ["a.json", "a.json.new", "full", "other"]);
  } finally { await Deno.remove(dir, { recursive: true }); }
});

Deno.test("a screen counts as still only from when the agents have said so, and may then be the one of before", async () => {
  const wait = (screens: string[], readyAt: number, limit = 5000) => {
    let looks = 0;
    return settled(() => Promise.resolve([screens[Math.min(looks++, screens.length - 1)]]), { isReady: () => looks >= readyAt, is: () => Promise.resolve(true), late: ([row]) => new Error(`late, at ${row}`), limit, pause: 1 }).then(([row]) => ({ row, looks }));
  };
  same(await wait(["a"], 0), { row: "a", looks: 3 });
  // Four that stood still before the agents were ready are none of the three, whether the screen then changes at once, one look later, or never.
  same(await wait(["a", "a", "a", "a", "b"], 4), { row: "b", looks: 7 });
  same(await wait(["a", "a", "a", "a", "a", "b"], 4), { row: "b", looks: 8 });
  same(await wait(["a"], 4), { row: "a", looks: 7 });
  same(await wait(["a"], Infinity, 20).catch((e) => e.message), "late, at a");
});

Deno.test("a length is what the site's player makes of it: each labelled frame is held for a second and a half", () => {
  same(lengthOf(of(frame(0, ["a"]))), "STILL");
  same(lengthOf(of(frame(0, ["a"]), frame(200, ["b"], "typed b"), frame(400, ["c"], "enter"), frame(1000, ["d"]))), "0:03");
  same(lengthOf(of(frame(0, ["a"]), frame(61_000, ["b"], "enter"), frame(63_000, ["c"]))), "1:03");
});

const tool = async (...args: string[]) => {
  const { code, stdout, stderr } = await new Deno.Command(Deno.execPath(), { args: ["run", "-A", "--no-remote", "--no-lock", new URL("recordings.ts", import.meta.url).pathname, ...args] }).output();
  return { code, said: new TextDecoder().decode(stdout) + new TextDecoder().decode(stderr) };
};
Deno.test("a build that builds.ts does not name is not started, and the line for it is said", async () => {
  const dir = await Deno.makeTempDir();
  try {
    await Deno.writeTextFile(`${dir}/other`, "no chord");
    const { code, said } = await tool(`--build=${dir}/other`, `--out=${dir}/out`, "start");
    if (code !== 1 || !/nothing was started\..*\n {2}"[0-9a-f]{64}",\n/.test(said)) throw new Error(`${code}: ${said}`);
    same([...Deno.readDirSync(dir)].map((e) => e.name), ["other"]);
  } finally { await Deno.remove(dir, { recursive: true }); }
});
Deno.test("a name that no recording has is told before anything is built", async () => {
  const { code, said } = await tool("str\x1b[31mat");
  if (code !== 1 || !said.startsWith("what is str\\u{1b}[31mat? The recordings are start ")) throw new Error(`${code}: ${said}`);
});

Deno.test("what is shipped is every scene at every size, each frame a whole screen, and it says nothing of a machine, a person or a run", () => {
  const dir = new URL("../site/recordings/", import.meta.url), files = Object.keys(scenes).flatMap((name) => SIZES.map(([cols, rows]) => ({ file: fileOf(name, cols, rows), cols, rows })));
  same([...Deno.readDirSync(dir)].map((e) => e.name).sort(), files.map((f) => f.file).sort());
  const own = { "the home of this machine": Deno.env.get("HOME") ?? "", "the name of this machine": Deno.hostname().replace(/\.local$/, "") };
  for (const { file, cols, rows } of files) {
    const r: Recording = JSON.parse(Deno.readTextFileSync(new URL(file, dir)));
    same([file, r.version, r.cols, r.rows, r.frames[0].at], [file, 1, cols, rows, 0]);
    for (const [i, { at, rows: screen }] of r.frames.entries()) {
      // It would give a row that leans on the ones above another beginning.
      same([file, i, rowsOf(screen.join("\n") + "\n", cols, rows)], [file, i, screen]);
      if (i && at <= r.frames[i - 1].at) throw new Error(`${file}: frame ${i} is not after the one before`);
    }
    same([file, ...secrets(r, own)], [file]);
  }
});
