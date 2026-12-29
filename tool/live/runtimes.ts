// Every name of an agent that chord knows, and every command that it would start for one, read from its own table, core/agents.blood.   (from the root)
const rows = Deno.readTextFileSync(`${import.meta.dirname}/../../core/agents.blood`).split("\n").filter((l) => l.startsWith("        KnownAgent { name: "));
const all = rows.map((l) => { const m = l.match(/ name: "([^"]+)", .* argv: \["([^"]+)".* takes_mcp: (true|false),/); if (!m) throw new Error(`core/agents.blood: what is '${l}'?`); return { name: m[1], command: m[2], takes: m[3] === "true" }; });
/** As /new takes them. */
export const runtimes = all.map((a) => a.name).sort();
/** Those that chord gives no MCP server, its own neither, unless the settings say so: they can call none of its tools. */
export const shy = all.filter((a) => !a.takes).map((a) => a.name);
/** What must never be found on the PATH of a run but as a stand-in: the names, the ids that the registry has for three of them, and the first words of the commands. */
export const commands = [...new Set([...runtimes, "claude-acp", "codex-acp", "kimi-code", ...all.map((a) => a.command), "npx", "uvx", "bunx", "uv", "bun", "npm"])].sort();
/** What would reach the person's desktop, on macOS and on Linux: a stand-in too, wherever chord runs. */
export const desktop = ["open", "osascript", "pbcopy", "pbpaste", "xdg-open", "wl-paste", "wl-copy", "xclip", "xsel", "powershell.exe"];
if (runtimes.length < 30 || !["claude", "codex", "cursor", "dimcode"].every((n) => runtimes.includes(n)) || !["agent", "npx", "uvx", "kiro-cli"].every((n) => commands.includes(n))) throw new Error("the table was not read");
if (!["cursor-cloud", "openclaw"].every((n) => shy.includes(n))) throw new Error("who is given no server was not read");
