// Update flow for the self-update hook.
// Each exported function is independently testable against a scratch git
// repo. No module-level state. All external commands route through git/gh.

import { execSync, execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

/**
 * Run preflight safety checks. Returns `{ ok: true, baseline }` or
 * `{ ok: false, reason, userMessage }`.
 */
export function runPreflight({ consumerRoot, pluginRoot, env = process.env }) {
  // 1. Origin exists?
  const originUrl = tryGit(consumerRoot, ["remote", "get-url", "origin"]);
  if (originUrl == null) {
    return fail("no-origin", "Consumer project has no `origin` remote.");
  }
  // 2. Origin is github.com?
  if (!/(^|@|:\/\/)github\.com[:/]/.test(originUrl)) {
    return fail(
      "non-github-origin",
      `symbiopowers self-update only supports GitHub origins. Detected: ${originUrl}`,
    );
  }
  // 3. gh CLI on PATH?
  if (!which("gh", env)) {
    return fail("no-gh", "`gh` CLI not found on PATH. Install from https://cli.github.com/.");
  }
  // 4. gh auth status?
  if (!tryGhAuth(env)) {
    return fail("gh-not-authed", "`gh auth status` failed. Run `gh auth login` first.");
  }
  // 5. Version marker exists?
  const markerPath = join(consumerRoot, ".symbiopowers", "version.json");
  if (!existsSync(markerPath)) {
    return fail(
      "marker-missing",
      "`.symbiopowers/version.json` is missing. Re-run `npx symbiopowers install` to regenerate it.",
    );
  }
  // 6. Version marker tracked (not gitignored)?
  if (isIgnored(consumerRoot, ".symbiopowers/version.json")) {
    return fail(
      "marker-gitignored",
      "`.symbiopowers/version.json` is gitignored; self-update needs it tracked. Fix your .gitignore.",
    );
  }
  // 7. Baseline resolvable?
  const baseline = resolveBaseline(consumerRoot);
  if (!baseline) {
    return fail(
      "no-baseline",
      "Could not resolve a baseline branch (tried orchestrator-manifest.yaml then main/master/test).",
    );
  }
  return { ok: true, baseline };
}

function fail(reason, userMessage) {
  return { ok: false, reason, userMessage };
}

function tryGit(cwd, args) {
  try {
    return execFileSync("git", args, { cwd, stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

function which(cmd, env) {
  const path = env.PATH ?? "";
  const sep = process.platform === "win32" ? ";" : ":";
  for (const dir of path.split(sep)) {
    if (!dir) continue;
    if (existsSync(join(dir, cmd))) return true;
    if (process.platform === "win32" && existsSync(join(dir, cmd + ".exe"))) return true;
  }
  return false;
}

function tryGhAuth(env) {
  try {
    execFileSync("gh", ["auth", "status"], {
      stdio: ["ignore", "pipe", "pipe"],
      env,
    });
    return true;
  } catch {
    return false;
  }
}

function isIgnored(cwd, relPath) {
  // `git check-ignore` exits 0 when the path IS ignored, 1 when not.
  try {
    execFileSync("git", ["check-ignore", "-q", relPath], {
      cwd,
      stdio: ["ignore", "ignore", "ignore"],
    });
    return true;
  } catch (err) {
    // exit code 1 = not ignored, anything else = git error.
    return false;
  }
}

function resolveBaseline(consumerRoot) {
  // Prefer orchestrator-manifest.yaml's baselines list if present.
  const manifestPath = join(consumerRoot, "orchestrator-manifest.yaml");
  if (existsSync(manifestPath)) {
    const candidates = parseBaselinesFromYaml(manifestPath);
    for (const b of candidates) {
      if (branchExists(consumerRoot, b)) return b;
    }
  }
  for (const b of ["main", "master", "test"]) {
    if (branchExists(consumerRoot, b)) return b;
  }
  return null;
}

function parseBaselinesFromYaml(path) {
  // Deliberately minimal YAML reader — we only need `baselines: [list]` or
  // a `baselines:\n  - ...` block. Avoids pulling in js-yaml as a runtime
  // dep of the hook.
  const lines = require_readFile(path).split(/\r?\n/);
  const out = [];
  let inBlock = false;
  for (const line of lines) {
    if (/^\s*baselines:\s*(\[.*\])?\s*$/.test(line)) {
      const inline = line.match(/\[(.+)\]/);
      if (inline) {
        for (const item of inline[1].split(",")) {
          out.push(item.trim().replace(/^["']|["']$/g, ""));
        }
        return out;
      }
      inBlock = true;
      continue;
    }
    if (inBlock) {
      const m = line.match(/^\s*-\s*(.+?)\s*$/);
      if (m) out.push(m[1].replace(/^["']|["']$/g, ""));
      else if (/^\S/.test(line)) break; // next top-level key
    }
  }
  return out;
}

function require_readFile(path) {
  // Inline to avoid importing node:fs at module top (keeps this helper
  // swappable in tests). Not a perf hotspot.
  return execFileSync("cat", [path]).toString();
}

function branchExists(consumerRoot, branch) {
  if (tryGit(consumerRoot, ["rev-parse", "--verify", `refs/heads/${branch}`]) !== null)
    return true;
  if (tryGit(consumerRoot, ["rev-parse", "--verify", `refs/remotes/origin/${branch}`]) !== null)
    return true;
  return false;
}
