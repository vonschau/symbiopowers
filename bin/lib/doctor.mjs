// Environment diagnostics for the installer.
// Required tools abort the install when missing. Per-platform CLIs disable
// their corresponding checkbox entry.

import { existsSync } from "node:fs";
import { join } from "node:path";

export const REQUIRED_TOOLS = [
  {
    name: "git",
    install:
      "macOS: xcode-select --install\n" +
      "  Linux: use your distro's package manager (apt install git / dnf install git / ...)\n" +
      "  Windows: https://git-scm.com/download/win",
    reason: "symbiopowers clones itself into the project; git is the only transport.",
  },
  {
    name: "gh",
    install:
      "macOS: brew install gh\n" +
      "  Linux: see https://github.com/cli/cli/blob/trunk/docs/install_linux.md\n" +
      "  Windows: winget install --id GitHub.cli\n" +
      "  After install, run `gh auth login` once.",
    reason:
      "symbiopowers is distributed from a private GitHub repo and auto-updates itself via gh api + gh pr commands. Without gh (and gh auth), self-update silently never runs.",
  },
];

/** Map each installer platform key to the CLI binary that is required to
 *  actually use that platform's agent (for project-init and, for Gemini,
 *  for the install command itself). Missing CLI → checkbox entry
 *  disabled. */
export const PLATFORM_TOOLS = {
  "claude-code": "claude",
  cursor: "cursor-agent",
  codex: "codex",
  gemini: "gemini",
};

/**
 * @param {string} cmd — command name (no path, no args)
 * @param {(name: string) => string | null} [whichImpl] — injectable for tests
 * @returns {{ present: boolean, path: string | null }}
 */
export function checkTool(cmd, whichImpl = defaultWhich) {
  const path = whichImpl(cmd);
  return path ? { present: true, path } : { present: false, path: null };
}

/**
 * Run the full diagnostic sweep. Returns both the hard-fail list of
 * missing required tools and a per-platform presence map for the
 * checkbox UI.
 */
export function diagnoseEnvironment(whichImpl = defaultWhich) {
  const missingRequired = [];
  for (const spec of REQUIRED_TOOLS) {
    const result = checkTool(spec.name, whichImpl);
    if (!result.present) missingRequired.push(spec);
  }
  const platformTools = {};
  for (const [platformKey, cli] of Object.entries(PLATFORM_TOOLS)) {
    platformTools[platformKey] = {
      cli,
      ...checkTool(cli, whichImpl),
    };
  }
  return {
    ok: missingRequired.length === 0,
    missingRequired,
    platformTools,
  };
}

function defaultWhich(cmd) {
  const pathEnv = process.env.PATH ?? "";
  const sep = process.platform === "win32" ? ";" : ":";
  const exts = process.platform === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];
  for (const dir of pathEnv.split(sep)) {
    if (!dir) continue;
    for (const ext of exts) {
      const p = join(dir, cmd + ext);
      if (existsSync(p)) return p;
    }
  }
  return null;
}
