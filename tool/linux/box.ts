// The Linux machines of the port, in Docker, from the root:
//   deno run -A tool/linux/box.ts up [x64]          makes the machine, or starts it again, and fetches the packages
//   deno run -A tool/linux/box.ts sync [x64]        copies this tree in, with what is not committed; its build/ and .blood/ stay
//   deno run -A tool/linux/box.ts run [x64] WORD... syncs, then runs the command in the copy
//   deno run -A tool/linux/box.ts build ENTRY...    syncs, then builds chord.main and the like as they are shipped, into build/linux-arm64/ here
//   deno run -A tool/linux/box.ts cross ENTRY...    the same for x64, on arm64, into build/linux-x64/
//   deno run -A tool/linux/box.ts live [x64] WORD... runs a script of tool/live in a second machine, which is one half of their wall
//   deno run -A tool/linux/box.ts down [x64]        removes both machines
// Nothing of this Mac is mounted in the first, and it has no network but its own loopback once the packages are fetched. The second has none ever and nobody can write its root; it sees this folder, to read alone, and has its files in /tmp, which go with it.
import { LABEL, RIGHTS, strange, TMP } from "./machine.ts";
const [verb, ...rest] = Deno.args;
const cpu = rest[0] === "x64" ? "x64" : "arm64";
if (rest[0] === cpu) rest.shift();
const NAME = `chord-blood-${cpu}`, IMAGE = `chord-blood:${cpu}`, PLATFORM = cpu === "x64" ? "linux/amd64" : "linux/arm64";
const HERE = new URL(".", import.meta.url).pathname, ROOT = new URL("../..", import.meta.url).pathname;

async function did(command: string, args: string[], stdin?: Uint8Array<ArrayBuffer>): Promise<number> {
  const child = new Deno.Command(command, { args, cwd: ROOT, stdin: stdin ? "piped" : "inherit" }).spawn();
  if (stdin) await new Response(stdin).body!.pipeTo(child.stdin);
  return (await child.status).code;
}
async function must(...given: Parameters<typeof did>) {
  const code = await did(...given);
  if (code !== 0) Deno.exit(code);
}
const said = (command: string, args: string[]) => new TextDecoder().decode(new Deno.Command(command, { args, cwd: ROOT, stderr: "null" }).outputSync().stdout);

const refuse = (why: string): never => { console.error(`${NAME}: ${why}`); Deno.exit(1); };

/** The machine by its id, once it is known for one that `up` made: nothing is copied into, run in or removed by a name alone. */
function machine(): { id: string; networks: string[] } | undefined {
  const [it] = JSON.parse(said("docker", ["container", "inspect", NAME]) || "[]");
  if (!it) return;
  const { Labels, User, WorkingDir } = it.Config, { Binds, Privileged, NetworkMode, VolumesFrom, PidMode } = it.HostConfig;
  if (Labels?.[LABEL] !== cpu || User !== "dev" || WorkingDir !== "/home/dev/chord" || it.Mounts.length || Binds?.length || VolumesFrom?.length || Privileged || NetworkMode !== "bridge" || PidMode) refuse("this container is not one that box.ts made; it is left alone");
  return { id: it.Id, networks: Object.keys(it.NetworkSettings.Networks ?? {}) };
}

const LIVE = `${NAME}-live`;
/** The machine of the live scripts, if it is there, once it is known for one that `live` made, with all that makes it a wall. */
function living(): { id: string; running: boolean } | undefined {
  const [it] = JSON.parse(said("docker", ["container", "inspect", LIVE]) || "[]");
  if (!it) return;
  const wrong = strange(it, cpu, Deno.realPathSync(ROOT));
  if (wrong.length) refuse(`${LIVE} is not one that box.ts made of this folder, by its ${wrong.join(", ")}; it is left alone`);
  return { id: it.Id, running: it.State.Running };
}

/** The same, ready to be used: with its packages, and so without a network. */
function ready(): string {
  const it = machine() ?? refuse("there is none yet; run `up`");
  if (it.networks.length) refuse("its making was cut short, and it has a network still; run `up` again");
  return it.id;
}

async function sync(id: string) {
  const names = [...new Set(said("git", ["ls-files", "-co", "--exclude-standard", "-z"]).split("\0"))].filter((name) => {
    try { return name !== "" && !!Deno.lstatSync(ROOT + name); } catch { return false; }
  });
  const list = new TextEncoder().encode(names.join("\0") + "\0");
  const tar = new Deno.Command("tar", { args: ["--no-xattrs", "--no-mac-metadata", "--null", "-T", "-", "-cf", "-"], cwd: ROOT, stdin: "piped", stdout: "piped" }).spawn();
  const packed = new Response(tar.stdout).arrayBuffer();
  await new Response(list).body!.pipeTo(tar.stdin);
  const bytes = new Uint8Array(await packed);
  if (!(await tar.status).success) Deno.exit(1);
  // Unpacked beside the copy first: a file that has not changed keeps its time, and one that is gone here goes there.
  await must("docker", ["exec", "-i", id, "sh", "-c", `set -e
    rm -rf ../next; mkdir ../next; tar -xf - -C ../next
    rsync -rlpc --delete --exclude=/build --exclude=/.blood ../next/ ./; rm -rf ../next`], bytes);
}

switch (verb) {
  case "up": {
    machine();
    await must("docker", ["build", "--platform", PLATFORM, "-t", IMAGE, HERE]);
    if (!machine()) await must("docker", ["create", "--platform", PLATFORM, "--name", NAME, "--label", `${LABEL}=${cpu}`, "--hostname", "box", "--init", "--cpus", "6", "--memory", "10g", IMAGE, "sleep", "infinity"]);
    const { id, networks } = machine()!;
    await must("docker", ["start", id]);
    // Also where an earlier `up` was cut short: the network goes last.
    if (networks.length) {
      await sync(id);
      await must("docker", ["exec", id, "blood", "pkg", "fetch"]);
      for (const network of networks) await must("docker", ["network", "disconnect", network, id]);
    }
    ready();
    break;
  }
  case "sync": await sync(ready()); break;
  case "run": {
    const id = ready(), tty = Deno.stdin.isTerminal() && Deno.stdout.isTerminal() ? ["-it"] : [];
    await sync(id);
    // Docker starts it with a umask of 0.
    Deno.exit(await did("docker", ["exec", ...tty, id, "sh", "-c", 'umask 022; exec nice "$@"', "sh", ...rest]));
    break;
  }
  case "live": {
    if (!rest.length) refuse("live [x64] WORD...");
    if (!said("docker", ["images", "-q", IMAGE]).trim()) await must("docker", ["build", "--platform", PLATFORM, "-t", IMAGE, HERE]);
    if (!living()) await must("docker", ["create", "--platform", PLATFORM, "--name", LIVE, "--label", `${LABEL}=${cpu}-live`, "--hostname", "box", "--init", "--cpus", "6", "--memory", "10g", "--user", "0",
      "--network", "none", "--ipc", "none", "--read-only", "--cap-drop", "ALL", ...RIGHTS.flatMap((r) => ["--cap-add", r]),
      "--tmpfs", `/tmp:${TMP}`, "--mount", `type=bind,source=${Deno.realPathSync(ROOT)},target=/chord,readonly`, "--workdir", "/chord", IMAGE, "sleep", "infinity"]);
    const { id, running } = living()!, tty = Deno.stdin.isTerminal() && Deno.stdout.isTerminal() ? ["-it"] : [];
    if (!running) await must("docker", ["start", id]);
    Deno.exit(await did("docker", ["exec", ...tty, "-e", "HOME=/tmp", "-e", "DENO_DIR=/tmp/deno", id, "sh", "-c", 'umask 022; exec nice "$@"', "sh", ...rest]));
    break;
  }
  case "build":
  case "cross": {
    if (cpu !== "arm64" || !rest.length || rest.some((entry) => !/^[a-z]+\.main$/.test(entry))) refuse(`${verb} ENTRY..., as in chord.main; it builds on arm64`);
    const made = verb === "build" ? "arm64" : "x64", dir = `build/linux-${made}`;
    const id = ready();
    await sync(id);
    Deno.mkdirSync(ROOT + dir, { recursive: true });
    for (const entry of rest) {
      const file = `${dir}/${entry.slice(0, -5)}`;
      // As it is shipped: for every processor of its kind, and without the packed relocations that only glibc 2.36 and later start.
      // A store of its own: one holds what is built for one processor setting.
      await must("docker", ["exec", "-e", "BLOOD_CPU=generic", "-e", "BLOOD_NO_RELR=1", id, "sh", "-c", 'umask 022; mkdir -p "$1"; exec nice blood build --db "$2" --target "$3" -o "$4" "$5"', "sh",
        dir, `/tmp/store-generic-${made}`, `${made === "x64" ? "x86_64" : "aarch64"}-unknown-linux-gnu`, file, entry]);
      await must("docker", ["cp", `${id}:/home/dev/chord/${file}`, ROOT + file]);
    }
    break;
  }
  case "down": {
    const all = [machine()?.id, living()?.id].filter((id) => id !== undefined);
    if (!all.length) refuse("there is none");
    await must("docker", ["rm", "-f", ...all]);
    break;
  }
  default:
    console.error("up, sync, run, build, cross, live or down");
    Deno.exit(2);
}
