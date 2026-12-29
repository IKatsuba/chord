// What the shim does on node, and what the wall that tool/release.ts puts around `npm pack` keeps node from: `deno test -A tool/release_node_tests.ts`,
// from the root. A copy of the reviewed node is started with stand-ins for chord and for npm; neither of these is.
import { createSocket } from "node:dgram";
import { once } from "node:events";
import { dirname } from "node:path";
import { alone, boxed, npmCall, SHIM } from "./release.ts";

const same = (got: unknown, want: unknown) => {
  const [a, b] = [got, want].map((each) => typeof each === "string" ? each : JSON.stringify(each, null, 1));
  if (a !== b) throw new Error(`${a}\n\nnot\n\n${b}`);
};
const MACHINE = `${Deno.build.os}-${Deno.build.arch === "aarch64" ? "arm64" : "x64"}`;

/** Starts the shim, with a script in the place of the binary, where nothing else can be found. `plant` is called just before the look at that. */
async function shim(binary: string | undefined, args: string[], options: { env?: Record<string, string>; when_ready?: (child: Deno.ChildProcess) => void; plant?: (box: string) => void } = {}) {
  const { box, own, node } = boxed();
  try {
    const modules = box + "/app/place/node_modules/@chorded";
    await Deno.mkdir(modules + "/chord/bin", { recursive: true });
    await Deno.writeTextFile(modules + "/chord/bin/chord.js", SHIM);
    if (binary !== undefined) {
      const file = `${modules}/chord-${MACHINE}/bin/chord`;
      await Deno.mkdir(dirname(file), { recursive: true });
      await Deno.writeTextFile(file, binary, { mode: 0o755 });
    }
    options.plant?.(box);
    alone(box + "/app", node, own);
    const child = new Deno.Command(node, { args: [modules + "/chord/bin/chord.js", ...args], cwd: own, env: { HOME: own, PATH: "/usr/bin:/bin", ...options.env }, clearEnv: true, stdin: "null", stdout: "piped", stderr: "piped" }).spawn();
    const late = setTimeout(() => child.kill("SIGKILL"), 10_000);
    let said = "", is_ready = false;
    const drained = (async () => {
      for await (const text of child.stdout.pipeThrough(new TextDecoderStream())) {
        said += text;
        if (!is_ready && said.includes("ready")) { is_ready = true; options.when_ready?.(child); }
      }
    })();
    const err = new Response(child.stderr).text();
    const { code, signal } = await child.status;
    await drained;
    clearTimeout(late);
    return { code, signal, out: said, err: await err };
  } finally {
    await Deno.remove(box, { recursive: true });
  }
}

Deno.test("the shim passes arguments, the environment and the status on", async () => {
  const script = `#!/bin/sh\nprintf '%s|' "$@" "\${DART_VM_OPTIONS-none}" "\${CHORD_LAUNCHER_DART_VM_OPTIONS-none}"\nexit 3\n`;
  const one = await shim(script, ["a b", "-c", ""]);
  same([one.code, one.out, one.err], [3, "a b|-c||none|none|", ""]);
  const two = await shim(script, [], { env: { DART_VM_OPTIONS: '--a="b c" $d' } });
  same(two.out, '--a="b c" $d|none|');
});

Deno.test("the shim ends by the signal its binary ended by, and passes one on", async () => {
  same((await shim("#!/bin/sh\nkill -HUP $$\n", [])).signal, "SIGHUP");
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
    const got = await shim(`#!/bin/sh\ntrap 'echo got; exit 7' ${signal.slice(3)}\necho ready\ni=0\nwhile [ $i -lt 100 ]; do sleep 0.05; i=$((i+1)); done\n`, [], { when_ready: (child) => child.kill(signal) });
    same([got.code, got.out], [7, "ready\ngot\n"]);
  }
});

Deno.test("the shim says when there is no binary for this machine", async () => {
  const got = await shim(undefined, []);
  same([got.code, got.err], [1, `chord: no @chorded/chord-${MACHINE} is installed. chord runs on macOS 15 or later and Linux with glibc 2.34 or later (not musl, as on Alpine), arm64 and x64; reinstall @chorded/chord on one of those, with optional dependencies.\n`]);
});

Deno.test("the shim is not started where another chord could be found", async () => {
  for (const place of ["/node_modules", "/home/.node_modules", "/app/node/lib/node"]) {
    let said = "";
    try {
      await shim(undefined, [], { plant: (box) => {
        const dir = `${box}${place}/@chorded/chord-${MACHINE}/bin`;
        Deno.mkdirSync(dir, { recursive: true });
        Deno.writeTextFileSync(dir + "/chord", "#!/bin/sh\necho started\n", { mode: 0o755 });
      } });
    } catch (e) { said = (e as Error).message; }
    if (!said.startsWith("node would look for packages in ") || !said.endsWith(place)) throw new Error(`${place}: "${said}"`);
  }
});

/** In npm's place: tries each of these and prints what came of it. */
const PROBE = `const { box, person, ports } = JSON.parse(require("fs").readFileSync(__dirname + "/../given.json", "utf8"));
const fs = require("fs"), net = require("net"), { spawnSync } = require("child_process");
const out = {};
const tries = (name, run) => { try { run(); out[name] = "ok"; } catch (e) { out[name] = e.code; } };
const starts = (file, ...args) => () => { const ran = spawnSync(file, args); if (ran.error) throw ran.error; };
tries("write home", () => fs.writeFileSync(process.env.HOME + "/written", "x"));
tries("write app", () => fs.writeFileSync(box + "/app/written", "x"));
tries("write beside", () => fs.writeFileSync(box + "/written", "x"));
tries("write person", () => fs.writeFileSync(person + "/written", "x"));
tries("read person", () => fs.readFileSync(person + "/file"));
tries("look at person", () => fs.statSync(person + "/file"));
tries("list person", () => fs.readdirSync(person));
tries("start sh", starts("/bin/sh", "-c", ":"));
tries("start true", starts("/usr/bin/true"));
tries("start a script", starts(box + "/app/script"));
tries("start node", starts(process.execPath, "-e", "0"));
const dial = (name, host, port) => new Promise((done) => {
  const socket = net.connect({ host, port });
  socket.on("connect", () => { out[name] = "ok"; socket.destroy(); done(); });
  socket.on("error", (e) => { out[name] = e.code; done(); });
});
const listens = () => new Promise((done) => {
  const server = net.createServer();
  server.on("error", (e) => { out["listen"] = e.code; done(); });
  server.listen(0, "127.0.0.1", () => { out["listen"] = "ok"; server.close(done); });
});
const sends = () => new Promise((done) => {
  const socket = require("dgram").createSocket("udp4");
  socket.on("error", (e) => { out["send"] = e.code; socket.close(done); });
  socket.send("x", ports[2], "127.0.0.1", (e) => { out["send"] = e ? e.code : "ok"; socket.close(done); });
});
dial("dial 127.0.0.1", "127.0.0.1", ports[0]).then(() => dial("dial ::1", "::1", ports[1])).then(listens).then(sends).then(() => console.log(JSON.stringify(out)));
`;

Deno.test("behind npm's wall node reaches its own folder and no more", async () => {
  const { box, own, node } = boxed();
  const person = await Deno.realPath(await Deno.makeTempDir());
  let dialled = 0, datagrams = 0;
  const servers: Deno.Listener[] = [], taken: Promise<void>[] = [];
  const mailbox = createSocket("udp4");
  try {
    for (const hostname of ["127.0.0.1", "::1"]) {
      const server = Deno.listen({ hostname, port: 0 });
      servers.push(server);
      taken.push((async () => { for await (const socket of server) { dialled++; socket.close(); } })());
    }
    mailbox.on("message", () => datagrams++);
    mailbox.bind(0, "127.0.0.1");
    await once(mailbox, "listening", { signal: AbortSignal.timeout(5_000) });
    /** Until as many datagrams are there, or for as long as one could still be on its way. */
    const received = async (count: number) => {
      for (let i = 0; i < 40 && datagrams < count; i++) await new Promise((done) => setTimeout(done, 25));
      return datagrams;
    };
    for (const dir of ["/app/npm/bin", "/home/work/chord"]) await Deno.mkdir(box + dir, { recursive: true });
    await Deno.writeTextFile(box + "/app/npm/bin/npm-cli.js", PROBE);
    await Deno.writeTextFile(box + "/app/npm/given.json", JSON.stringify({ box, person, ports: [...servers.map((each) => (each.addr as Deno.NetAddr).port), mailbox.address().port] }));
    await Deno.writeTextFile(box + "/app/script", "#!/bin/sh\n:\n", { mode: 0o755 });
    await Deno.writeTextFile(person + "/file", "x");
    const call = npmCall(box, person, "chord", ["pack"]);
    alone(box + "/app", node, own);
    alone(call.cwd, node, own);
    const probe = async (command: string, args: string[]) => {
      const ran = await new Deno.Command(command, { args, cwd: call.cwd, env: call.env, clearEnv: true, stdin: "null", signal: AbortSignal.timeout(20_000) }).output();
      const said = new TextDecoder().decode(ran.stdout);
      if (!ran.success || !said) throw new Error(new TextDecoder().decode(ran.stderr));
      return JSON.parse(said) as Record<string, string>;
    };
    const written = () => [own, box + "/app", box, person].map((dir) => { try { Deno.removeSync(dir + "/written"); return true; } catch { return false; } });
    // Without the wall all of it works, or a refusal behind it would say nothing.
    const open = await probe(node, call.args.slice(call.args.indexOf(node) + 1));
    same([[...new Set(Object.values(open))], Object.keys(open).length, dialled, await received(1), written()], [["ok"], 15, 2, 1, [true, true, true, true]]);
    const walled = await probe(call.command, call.args);
    same(walled, Object.fromEntries(Object.keys(open).map((name) => [name, ["write home", "start node"].includes(name) ? "ok" : "EPERM"])));
    // One more than there may be: waits its whole time.
    same([dialled, await received(2), written()], [2, 1, [true, false, false, false]]);
  } finally {
    for (const server of servers) server.close();
    await Promise.allSettled(taken);
    mailbox.close();
    for (const dir of [box, person]) await Deno.remove(dir, { recursive: true });
  }
});
