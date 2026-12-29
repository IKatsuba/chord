// What makes the second machine of box.ts a wall, judged by what `docker container inspect` says of it. Nothing is taken for granted: what docker does not say is as wrong as what differs.
/** What the scripts need to hand a home to a user of no right, to look at that one's processes and to end them. That user has none of them: tool/live/wall.ts asks for it at every start. */
export const RIGHTS = ["SETUID", "SETGID", "CHOWN", "KILL", "DAC_OVERRIDE", "FOWNER", "SYS_PTRACE"];
/** Nobody but root makes anything there; a file with root's right means something, as the wall tries one. */
export const TMP = "exec,suid,mode=755";
export const LABEL = "chord-blood";
// deno-lint-ignore no-explicit-any
type Said = any;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Docker says that there is none of something in all these ways, but it says it. */
const none = (v: unknown) => v !== undefined && (v === null || v === "" || same(v, []) || same(v, {}));
/** What of it is not as `live` makes it; nothing for the one that may be used. `root` is the folder of the port, with no slash at its end. */
export function strange(it: Said, cpu: string, root: string): string[] {
  const c = it?.Config ?? {}, h = it?.HostConfig ?? {}, mounts: Said[] = Array.isArray(it?.Mounts) ? it.Mounts : [], [m] = mounts, wrong: string[] = [];
  const is = (name: string, ok: boolean) => { if (!ok) wrong.push(name); };
  is("Labels", c.Labels?.[LABEL] === `${cpu}-live`);
  is("User", c.User === "0");
  is("Volumes", none(c.Volumes));
  // In place of these docker says nothing where it was asked for nothing: a namespace of its own.
  for (const n of ["PidMode", "UTSMode", "UsernsMode", "Cgroup"]) is(n, h[n] === "");
  is("CgroupnsMode", h.CgroupnsMode === "private");
  is("IpcMode", h.IpcMode === "none");
  is("NetworkMode", h.NetworkMode === "none");
  is("Privileged", h.Privileged === false);
  is("ReadonlyRootfs", h.ReadonlyRootfs === true);
  is("Init", h.Init === true);
  is("CapDrop", same(h.CapDrop, ["ALL"]));
  is("CapAdd", Array.isArray(h.CapAdd) && same(h.CapAdd.map((r: string) => r.replace(/^CAP_/, "")).sort(), [...RIGHTS].sort()));
  is("Tmpfs", same(h.Tmpfs, { "/tmp": TMP }));
  is("Memory", h.Memory === 10 * 2 ** 30);
  is("NanoCpus", h.NanoCpus === 6e9);
  for (const n of ["Binds", "VolumesFrom", "Devices", "DeviceRequests", "DeviceCgroupRules", "GroupAdd", "SecurityOpt", "PortBindings", "Links"]) is(n, none(h[n]));
  // `--security-opt systempaths=unconfined` stands here alone.
  is("MaskedPaths", !!h.MaskedPaths?.includes?.("/proc/kcore"));
  is("ReadonlyPaths", !!h.ReadonlyPaths?.includes?.("/proc/sys"));
  is("Networks", same(Object.keys(it?.NetworkSettings?.Networks ?? {}), ["none"]));
  is("Mounts", mounts.length === 1 && m.Type === "bind" && m.Destination === "/blood" && m.RW === false && m.Source === root);
  return wrong;
}
