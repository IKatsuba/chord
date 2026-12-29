// What box.ts takes for the machine of the live scripts, and what not.
//   deno test --no-remote --no-lock tool/linux/machine_tests.ts   (from the root)
import { strange } from "./machine.ts";
/** As docker 29 says it of the one that `live` makes, without what is nobody's concern here. */
const good = () => ({
  Config: { User: "0", Labels: { "chord-blood": "arm64-live" }, Volumes: null },
  HostConfig: {
    Binds: null, NetworkMode: "none", PortBindings: {}, VolumesFrom: null, CapAdd: ["CAP_CHOWN", "CAP_DAC_OVERRIDE", "CAP_FOWNER", "CAP_KILL", "CAP_SETGID", "CAP_SETUID", "CAP_SYS_PTRACE"], CapDrop: ["ALL"], CgroupnsMode: "private", GroupAdd: null, IpcMode: "none", Cgroup: "", Links: null, PidMode: "", Privileged: false, ReadonlyRootfs: true, SecurityOpt: null, Tmpfs: { "/tmp": "exec,suid,mode=755" }, UTSMode: "", UsernsMode: "", Memory: 10737418240, NanoCpus: 6000000000, Devices: [], DeviceCgroupRules: null, DeviceRequests: null, MaskedPaths: ["/proc/kcore", "/proc/keys"], ReadonlyPaths: ["/proc/bus", "/proc/sys"], Init: true,
  },
  Mounts: [{ Type: "bind", Source: "/port/chord", Destination: "/chord", Mode: "", RW: false, Propagation: "rprivate" }],
  NetworkSettings: { Networks: { none: {} } },
});
const same = (a: unknown, b: unknown, of: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${of}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`); };
// deno-lint-ignore no-explicit-any
const but = (does: (it: any) => void) => { const it = good(); does(it); return strange(it, "arm64", "/port/chord"); };
Deno.test("the one that `live` makes may be used", () => same(but(() => {}), [], "it"));
const others: Record<string, Record<string, unknown[]>> = {
  HostConfig: {
    Tmpfs: [null, {}, { "/tmp": "" }, { "/tmp": "exec,suid,mode=1777" }, { "/tmp": "exec,suid,mode=755", "/run": "" }], Init: [false, null], Privileged: [true, null], PidMode: ["host", "container:other"], IpcMode: ["host", "private", "shareable", ""], NetworkMode: ["host", "bridge", "default", "container:other"],
    UTSMode: ["host"], UsernsMode: ["host"], CgroupnsMode: ["host", ""], Cgroup: ["container:other"], ReadonlyRootfs: [false, null], CapDrop: [null, [], ["NET_RAW"]], CapAdd: [null, ["ALL"], [...good().HostConfig.CapAdd, "CAP_SYS_ADMIN"], good().HostConfig.CapAdd.slice(1)],
    Binds: [["/var/run/docker.sock:/var/run/docker.sock"]], VolumesFrom: [["other"]], Devices: [[{ PathOnHost: "/dev/sda" }]], DeviceRequests: [[{ Driver: "" }]], DeviceCgroupRules: [["a *:* rwm"]], GroupAdd: [["0"]], SecurityOpt: [["seccomp=unconfined"], ["label=disable"]], PortBindings: [{ "80/tcp": [] }], Links: [["/other:/it"]],
    MaskedPaths: [null, []], ReadonlyPaths: [null, []], Memory: [0, 2 ** 30], NanoCpus: [0],
  },
  Config: { User: ["", "dev", "0:0"], Labels: [null, {}, { "chord-blood": "x64-live" }, { "chord-blood": "arm64" }], Volumes: [{ "/data": {} }] },
};
for (const [part, of] of Object.entries(others)) for (const [name, values] of Object.entries(of)) Deno.test(`not one with another ${name}, or that does not say its own`, () => {
  for (const v of values) same(but((it) => { it[part][name] = v; }), [name], JSON.stringify(v));
  same(but((it) => { delete it[part][name]; }), [name], "none");
});
Deno.test("not one with another folder, one that it may write, or more of them", () => {
  for (const [f, v] of [["RW", true], ["RW", undefined], ["Source", "/port"], ["Source", "/"], ["Destination", "/tmp"], ["Type", "volume"]] as const) same(but((it) => { it.Mounts[0][f] = v; }), ["Mounts"], `${f} ${v}`);
  same(but((it) => { it.Mounts.push({ ...it.Mounts[0], Source: "/var/run/docker.sock", Destination: "/var/run/docker.sock" }); }), ["Mounts"], "two");
  same(but((it) => { it.Mounts = []; }), ["Mounts"], "none");
  same(but((it) => { delete it.Mounts; }), ["Mounts"], "not said");
});
Deno.test("not one that was given a network later, or that does not say which it has", () => {
  same(but((it) => { it.NetworkSettings.Networks.bridge = {}; }), ["Networks"], "one more");
  for (const v of [undefined, null, {}, { bridge: {} }, []]) same(but((it) => { it.NetworkSettings.Networks = v; }), ["Networks"], JSON.stringify(v));
  for (const v of [undefined, null, {}]) same(but((it) => { it.NetworkSettings = v; }), ["Networks"], `all ${JSON.stringify(v)}`);
});
Deno.test("nothing said is no machine", () => { if (strange({}, "arm64", "/port/chord").length < 20) throw new Error("it is one"); });
