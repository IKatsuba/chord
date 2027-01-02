// The builds of `fake.main` that the scripts here may start, each named by the SHA-256 of its file, which is asked before each start: any other build is refused.
// A build made of this tree's `fake.main` is named by its sum: one line more in BUILDS, by a commit. The five guards (guard.ts, refuse.ts, acp_guard.ts,
// guard_monitor.ts, guard_write.ts) run on it first only if the way agents are started or the wall itself has changed since the last build that held them.
// All lists below are BUILDS; one that a build lacks something for gets a list of its own, without it.
const BUILDS = [
  // CHD-862: the same x86_64 fake.main signed ad hoc without runtime for the ACP comparison.
  "847abb1d1dd32983b52e3385306c1ceafa927c5c4a65f54d199cff1846a3ea7a",
  // CHD-862: fake.main from 8d9395c5, ad hoc hardened runtime without entitlements, arm64 then x86_64.
  "00ca4db7810bdfea3eba34609df0afe881413bc4cb308716db2bf65ff463a029",
  "93f15263e2d80bdc037a0b71a5de9c24461b9df336e5802470058636d1c52f7c",
  // Built from 4bf31729 (CHD-699). All five guards have held on it.
  "ab95850ad750c7d3aa1bbc5a35bb18b30481b65404886bc3ae45663c045460da",
  // Built from a91b480a (CHD-853) as build/chord-fake: its signature has the name of the file, so another name is another sum.
  "437d1ab93f9db649128d11b4ecddc15a54213143661131e9dceefe04277249dc",
  // x86_64: built from fafb470c (CHD-856) as build/chord-fake-x64, with --target x86_64-apple-darwin. All five guards have held on it, under Rosetta.
  "507dc1da6dc8625217246cd56c3b3b538ec37024ad907fc702d96b31b907a391",
  // linux-arm64: built from d72362a7 (CHD-698) by tool/linux/box.ts build fake.main.
  "1bc258d3b8db601bbde51959d2d7b5450abaf39890dd5325c0b1c668de49c8f3",
  // linux-x64: built from c07422e3 (CHD-698) by tool/linux/box.ts cross fake.main.
  "587e0669e1e1df539772a7ab42e95c1a97ef829826bb33eb4648f0e07ce23219",
  // linux-arm64: built from 84cce942 (CHD-698) by tool/linux/box.ts build fake.main, with the clipboard and the links of Linux.
  "821dc447c839982018c396317a741b4b1d8929922638f422172ac5e82ab24772",
  // linux-x64: built from 84cce942 (CHD-698) by tool/linux/box.ts cross fake.main.
  "1380e5006c848a19b89dceb04d93f3f472d8a0a3eff992c2d59106bb991b1472",
  // macOS, arm64: built from 51bc9d4c (CHD-698) as build/chord-fake.
  "8b93b2bbebd787c8c0900ca00ba9999916d9e5ff3d3f85656a4978b0f3e13c69",
  // linux-arm64: generic build from c46313da (CHD-857) by tool/linux/box.ts build fake.main.
  "2cfa11a9177bb70db486e6ed173c689029daf1cabf585ff1d41a2532ef337f53",
  // macOS, arm64: built from 6038b9af (0.79.0) as build/chord-fake.
  "24ddd24c0dbbe0a24374b3f3de11651dea3e3a6380ed776ee8bb721c29d3d469",
  // macOS, arm64: built from 7fbb730d (0.80.0) as build/chord-fake.
  "dfe8a9fc10c12ec64d9c39951eca459404b6b61b592e39de8f3832a16c54dbb8",
  // CHD-869: fake.main from bb66b8972, arm64. Neither the start of agents nor the wall has changed.
  "2fff2d12cb2c15a2f00d1121642e2ac345c2e6d583818001037f90dea3864a66",
  // CHD-869: fake.main from ec4390430, arm64. Neither the start of agents nor the wall has changed.
  "94585f0f75eb6ce9d982c6b4c03df1f3d886d073515c4222a67fce16e03510df",
  // Built from 8cb5d772 (CHD-874) with Blood 0.0.29 as build/chord-fake, arm64.
  "05312a4eb2e5ab61978cd62f6e7ac4c300d488e40511e1b3c7fc8133fc7d0eee",
  // Built from eea0a4ae2 (CHD-876) as build/chord-fake, arm64. It has `chord mcp`, which starts its agents with CHORD_MCP_DEPTH. All five guards have held on it.
  "aea1b98e74eb7a4102bb858335895062e318e27eaa2b65c6fcdaa7b3557b1c6d",
  // linux-arm64: built from 256740987 (CHD-876) by tool/linux/box.ts build fake.main. It has `chord mcp` too: the five guards go first.
  "7b42ae5459604d7f50f47a752c8569ff02971ae642d87aadd50234ae74e70a9c",
  // chord-fake of v0.81.0 for the site's recordings (CHD-880)
  "9df0f37189bfd1112ddc7de3e15f124cca1412b714f1579fe57edb2f5f4dfc31",

];
/** Those that may be started at all. */
export const builds: Record<string, string[]> = { ours: BUILDS };
/** Those that may be asked for the providers' limits: made with the fixtures alone, and no way in them to a real reader. */
export const limits: Record<string, string[]> = { ours: BUILDS };
/** Those that may serve as `chord acp`. */
export const acp: Record<string, string[]> = { ours: BUILDS };
/** Those of `acp` that a client may send `/new`. */
export const typed: Record<string, string[]> = { ours: BUILDS };
/** Those that have the monitors' tools: each start of one has the refusing shell of commands.ts. */
export const monitors: Record<string, string[]> = { ours: BUILDS };
/** Those that have run_team: teams.ts. */
export const teams: Record<string, string[]> = { ours: BUILDS };
/** Those that have propose_team, and so write a file: proposed.ts. */
export const proposes: Record<string, string[]> = { ours: BUILDS };
/** Those that may be sent `/team`, typed in the window or by a client: slash.ts. This list alone decides; nothing is looked for in the program. */
export const slashteam: Record<string, string[]> = { ours: BUILDS };
/** Those that take a selection with run_team, by which an agent's word picks the runtime: selected.ts. */
export const selects: Record<string, string[]> = { ours: BUILDS };
