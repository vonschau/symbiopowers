// Update flow for the self-update hook.
// Each exported function is independently testable against a scratch git
// repo. No module-level state. All external commands route through git/gh.

import { execSync, execFileSync } from "node:child_process";
import { existsSync, rmSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { resolveWorktreeDir } from "./paths.mjs";
import { writeStateJSONAtomic } from "./state.mjs";

const FEATURE_BRANCH = "chore/symbiopowers-update";

/**
 * Run preflight safety checks. Returns `{ ok: true, baseline }` or
 * `{ ok: false, reason, userMessage }`.
 */
export function runPreflight({ consumerRoot, pluginRoot, env = process.env }) {
  // 1. Origin exists?
  // Read the raw configured URL, bypassing insteadOf rewrites, so we
  // classify the forge from what the user actually configured.
  const originUrl = tryGit(consumerRoot, ["config", "--get", "remote.origin.url"]);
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

/**
 * Create or reuse the update worktree at <consumerRoot>/.git/symbiopowers-worktree,
 * with `chore/symbiopowers-update` checked out from origin/<baseline>. If an
 * orphan directory exists from a previous crashed run, it is removed and
 * replaced.
 */
export function createOrReuseWorktree({ consumerRoot, baseline }) {
  const worktreePath = resolveWorktreeDir(consumerRoot);

  // Fetch baseline so we have an up-to-date reference to base from.
  execFileSync("git", ["fetch", "origin", baseline], {
    cwd: consumerRoot,
    stdio: ["ignore", "pipe", "pipe"],
  });

  // If git already tracks a worktree at this path (result of a previous
  // clean run), `git worktree list` will mention it.
  const list = execFileSync("git", ["worktree", "list", "--porcelain"], {
    cwd: consumerRoot,
  })
    .toString();
  const worktreeKnown = list.includes(worktreePath);

  if (worktreeKnown) {
    if (existsSync(worktreePath)) {
      try {
        // Reuse: reset branch to baseline HEAD so we start clean.
        execFileSync("git", ["-C", worktreePath, "reset", "--hard", `origin/${baseline}`], {
          stdio: ["ignore", "pipe", "pipe"],
        });
        return { worktreePath };
      } catch {
        removeWorktree({ consumerRoot, worktreePath });
      }
    } else {
      // Older cleanup deleted the directory without removing Git metadata.
      removeWorktree({ consumerRoot, worktreePath });
    }
  }

  // Not known to git. Remove any orphan dir so worktree-add succeeds.
  if (existsSync(worktreePath)) {
    // Prune first in case git has stale metadata referring to it.
    try {
      execFileSync("git", ["worktree", "prune"], {
        cwd: consumerRoot,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch {}
    rmSync(worktreePath, { recursive: true, force: true });
  }

  execFileSync(
    "git",
    [
      "worktree",
      "add",
      "-B",
      FEATURE_BRANCH,
      worktreePath,
      `origin/${baseline}`,
    ],
    { cwd: consumerRoot, stdio: ["ignore", "pipe", "pipe"] },
  );

  return { worktreePath };
}

/** Remove the update worktree through Git so metadata does not go stale. */
export function removeWorktree({ consumerRoot, worktreePath }) {
  try {
    execFileSync("git", ["worktree", "remove", "--force", worktreePath], {
      cwd: consumerRoot,
      stdio: ["ignore", "pipe", "pipe"],
    });
    return;
  } catch {
    try {
      execFileSync("git", ["worktree", "prune"], {
        cwd: consumerRoot,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch {}
    if (existsSync(worktreePath)) {
      rmSync(worktreePath, { recursive: true, force: true });
    }
  }
}

/** Fetch --tags and checkout the new tag on the plugin clone (detached HEAD). */
export function updatePluginClone({ pluginRoot, tag }) {
  execFileSync("git", ["fetch", "--tags", "origin"], {
    cwd: pluginRoot,
    stdio: ["ignore", "pipe", "pipe"],
  });
  execFileSync("git", ["checkout", tag], {
    cwd: pluginRoot,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

/** Commit version.json bump inside the worktree with a machine identity. */
export function commitVersionBump({ worktreePath, old, newVer }) {
  execFileSync("git", ["add", ".symbiopowers/version.json"], {
    cwd: worktreePath,
    stdio: ["ignore", "pipe", "pipe"],
  });
  execFileSync(
    "git",
    [
      "-c", "user.name=symbiopowers",
      "-c", "user.email=symbiopowers@local",
      "commit",
      "-m", `chore(symbiopowers): update ${old} → ${newVer}`,
    ],
    { cwd: worktreePath, stdio: ["ignore", "pipe", "pipe"] },
  );
}

/**
 * Push the update branch and open (or leave alone) the PR. Force-with-lease
 * is used on push so concurrent runs fail fast instead of clobbering each
 * other.
 */
export function pushAndOpenPR({
  worktreePath,
  consumerRoot,
  tag,
  old,
  newVer,
  releaseBody,
  baseline,
}) {
  execFileSync(
    "git",
    ["push", "-u", "origin", FEATURE_BRANCH, "--force-with-lease"],
    { cwd: worktreePath, stdio: ["ignore", "pipe", "pipe"] },
  );

  // Check whether a PR is already open for this branch. `gh pr list` prints
  // either [] or a JSON array — we only care about non-empty.
  const listOut = execFileSync(
    "gh",
    ["pr", "list", "--state", "open", "--head", FEATURE_BRANCH, "--json", "number"],
    { cwd: consumerRoot, stdio: ["ignore", "pipe", "pipe"] },
  ).toString();
  const hasOpenPr = (() => {
    try {
      const arr = JSON.parse(listOut);
      return Array.isArray(arr) && arr.length > 0;
    } catch {
      return false;
    }
  })();

  if (hasOpenPr) return { created: false };

  execFileSync(
    "gh",
    [
      "pr", "create",
      "--title", `chore(symbiopowers): update ${old} → ${newVer}`,
      "--body", releaseBody || "",
      "--base", baseline,
      "--head", FEATURE_BRANCH,
    ],
    { cwd: consumerRoot, stdio: ["ignore", "pipe", "pipe"] },
  );

  return { created: true };
}

/** Write .symbiopowers/version.json inside the worktree atomically. */
export function writeVersionMarker({ worktreePath, tag, sha, installedAt }) {
  const dir = join(worktreePath, ".symbiopowers");
  mkdirSync(dir, { recursive: true });
  const markerPath = join(dir, "version.json");
  writeStateJSONAtomic(markerPath, {
    installedVersion: tag.replace(/^v/, ""),
    installedAt: installedAt ?? new Date().toISOString(),
    sourceTag: tag,
    sourceSha: sha,
  });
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
