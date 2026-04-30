// Installer helpers used by bin/cli.mjs. Extracted so the test suite can
// exercise them without driving the interactive inquirer prompt.

import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  renameSync,
  rmSync,
  chmodSync,
} from "node:fs";
import { join, basename } from "node:path";
import { execFileSync } from "node:child_process";
import { writeStateJSONAtomic } from "../../hooks/lib/state.mjs";

export function writeVersionMarkerFromClone(consumerRoot, pluginClonePath) {
  const pkg = JSON.parse(
    readFileSync(join(pluginClonePath, "package.json"), "utf8"),
  );
  const sha = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: pluginClonePath,
  })
    .toString()
    .trim();

  let tag = null;
  try {
    tag = execFileSync("git", ["describe", "--tags", "--exact-match"], {
      cwd: pluginClonePath,
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
  } catch {
    tag = null; // HEAD is not at a tag
  }

  const dir = join(consumerRoot, ".symbiopowers");
  mkdirSync(dir, { recursive: true });
  writeStateJSONAtomic(join(dir, "version.json"), {
    installedVersion: pkg.version,
    installedAt: new Date().toISOString(),
    sourceTag: tag,
    sourceSha: sha,
  });
}

export function createEmptyManifest(platforms) {
  return {
    schemaVersion: 1,
    installedAt: new Date().toISOString(),
    platforms: [...platforms],
    filesCreated: [],
    externalFilesCreated: [],
    jsonKeysWritten: [],
    filesReplaced: [],
    gitignoreBlock: {
      marker: "",
      lines: [],
    },
    geminiExtension: false,
  };
}

export function writeInstalledFilesManifest(consumerRoot, manifest) {
  const dir = join(consumerRoot, ".symbiopowers");
  mkdirSync(dir, { recursive: true });
  writeStateJSONAtomic(join(dir, "installed-files.json"), manifest);
}

/**
 * Check whether the consumer project's .gitignore rules would exclude
 * `.symbiopowers/version.json`. Returns { ok: true } or { ok: false, message }.
 */
export function runGitignorePreflight(consumerRoot) {
  try {
    execFileSync("git", ["check-ignore", "-q", ".symbiopowers/version.json"], {
      cwd: consumerRoot,
      stdio: ["ignore", "ignore", "ignore"],
    });
    // Exit 0 = IS ignored → fail preflight.
    return {
      ok: false,
      message:
        "Your .gitignore excludes `.symbiopowers/`. symbiopowers self-update requires " +
        "that path to be tracked. Remove the `.symbiopowers/` entry (the `.symbiopowers/backups/` " +
        "sub-dir will still be gitignored by the installer).",
    };
  } catch (err) {
    // Exit 1 = NOT ignored (happy path). Anything else = git error.
    if (err.status === 1) return { ok: true };
    return { ok: true }; // Unknown git error — fall through to install.
  }
}

/**
 * If `livePath` already exists with non-empty content, copy it to
 * `<consumerRoot>/.symbiopowers/backups/<basename>.before` and record the
 * pair in the manifest. Returns true if a backup was made.
 */
export function backupBeforeReplace(consumerRoot, livePath, manifest) {
  if (!existsSync(livePath)) return false;
  let content;
  try {
    content = readFileSync(livePath, "utf8");
  } catch {
    return false;
  }
  if (!content.trim()) return false;

  const backupsDir = join(consumerRoot, ".symbiopowers", "backups");
  mkdirSync(backupsDir, { recursive: true });
  const backupName = basename(livePath) + ".before";
  const backupPath = join(backupsDir, backupName);
  copyFileSync(livePath, backupPath);

  const relBackup = backupPath.slice(consumerRoot.length + 1);
  const relLive = livePath.slice(consumerRoot.length + 1);
  manifest.filesReplaced.push({ file: relLive, backupPath: relBackup });
  return true;
}

// ─── Uninstall helpers ───────────────────────────────────────────────────────

/** Read the ownership manifest from a consumer project. Returns null if
 *  not present or unreadable. */
export function loadManifest(consumerRoot) {
  const path = join(consumerRoot, ".symbiopowers", "installed-files.json");
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

/** Remove every path in manifest.filesCreated EXCEPT the manifest itself
 *  and .symbiopowers/version.json — those are deleted last by the caller.
 *  Also removes any absolute paths recorded in manifest.externalFilesCreated
 *  (e.g. user-level symlinks under ~/.cursor/plugins/local/). */
export function removeFilesCreated(consumerRoot, manifest) {
  const skip = new Set([
    ".symbiopowers/version.json",
    ".symbiopowers/installed-files.json",
  ]);
  for (const rel of manifest.filesCreated) {
    if (skip.has(rel)) continue;
    const abs = join(consumerRoot, rel);
    if (!existsSync(abs)) continue;
    rmSync(abs, { recursive: true, force: true });
  }
  for (const abs of manifest.externalFilesCreated ?? []) {
    if (!existsSync(abs)) continue;
    rmSync(abs, { recursive: true, force: true });
  }
}

/** Delete each recorded dotted key from the target JSON file. If the file
 *  becomes an empty object, remove it. */
export function removeJsonKeys(consumerRoot, manifest) {
  // Group by file so we only read/write each file once.
  const byFile = new Map();
  for (const entry of manifest.jsonKeysWritten) {
    if (!byFile.has(entry.file)) byFile.set(entry.file, []);
    byFile.get(entry.file).push(entry.path);
  }

  for (const [relFile, paths] of byFile) {
    const abs = join(consumerRoot, relFile);
    if (!existsSync(abs)) continue;
    let json;
    try {
      json = JSON.parse(readFileSync(abs, "utf8"));
    } catch {
      continue;
    }
    for (const dotted of paths) {
      deleteDottedKey(json, dotted);
    }
    pruneEmptyContainers(json);
    if (isEmptyObject(json)) {
      rmSync(abs);
    } else {
      writeFileSync(abs, JSON.stringify(json, null, 2) + "\n");
    }
  }
}

function pruneEmptyContainers(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return;
  for (const k of Object.keys(obj)) {
    const v = obj[k];
    if (v && typeof v === "object" && !Array.isArray(v)) {
      pruneEmptyContainers(v);
      if (Object.keys(v).length === 0) delete obj[k];
    }
  }
}

function deleteDottedKey(obj, dotted) {
  // Walk one step at a time so keys containing dots (e.g.
  // "symbiopowers@symbiopowers-marketplace") are handled correctly at the
  // leaf level. We use greedy match against current object's keys.
  let cur = obj;
  let remaining = dotted;
  while (remaining) {
    // Find the longest prefix that is a key in `cur`.
    const keys = Object.keys(cur).sort((a, b) => b.length - a.length);
    let matched = null;
    for (const k of keys) {
      if (remaining === k) {
        matched = { key: k, rest: "" };
        break;
      }
      if (remaining.startsWith(k + ".")) {
        matched = { key: k, rest: remaining.slice(k.length + 1) };
        break;
      }
    }
    if (!matched) return;
    if (matched.rest === "") {
      delete cur[matched.key];
      return;
    }
    cur = cur[matched.key];
    if (typeof cur !== "object" || cur === null) return;
    remaining = matched.rest;
  }
}

function isEmptyObject(o) {
  return o && typeof o === "object" && !Array.isArray(o) && Object.keys(o).length === 0;
}

/** For each filesReplaced entry: if a backupPath is recorded, move it back
 *  to the live location. Otherwise delete the live file. */
export function restoreBackups(consumerRoot, manifest) {
  for (const entry of manifest.filesReplaced) {
    const livePath = join(consumerRoot, entry.file);
    if (entry.backupPath) {
      const backupAbs = join(consumerRoot, entry.backupPath);
      if (existsSync(backupAbs)) {
        renameSync(backupAbs, livePath);
        continue;
      }
    }
    if (existsSync(livePath)) {
      rmSync(livePath);
    }
  }
}

// ─── Non-interactive platform resolution ────────────────────────────────────

/**
 * Pick the platform list to install for, when no user selection is possible.
 *
 * Strategy:
 *  1. If a previous manifest exists at `.symbiopowers/installed-files.json`,
 *     re-use its `platforms` list — the team already decided which
 *     platforms this project targets. Entries whose CLI is no longer
 *     available are reported in `warnings` but still attempted (the user
 *     may have deliberately uninstalled the CLI temporarily; bailing on
 *     auto-reinstall would silently drift the team's install).
 *  2. Otherwise, select every platform whose CLI is detected on PATH.
 *  3. If neither yields anything, return an empty list — caller decides
 *     whether that's a warning (auto mode) or a hard error.
 *
 * @param {string} consumerRoot
 * @param {Record<string, { present: boolean, cli: string }>} platformTools
 *    Same shape as `diagnoseEnvironment().platformTools`.
 * @param {string[]} knownPlatformKeys
 *    The installer's full list of platform keys (for filtering out keys
 *    that were removed from the plugin between installs).
 * @returns {{ source: "manifest" | "detected" | "none",
 *              platforms: string[],
 *              warnings: string[] }}
 */
export function resolveNonInteractivePlatforms(
  consumerRoot,
  platformTools,
  knownPlatformKeys,
) {
  const warnings = [];
  const manifest = loadManifest(consumerRoot);
  if (manifest && Array.isArray(manifest.platforms) && manifest.platforms.length > 0) {
    const resolved = [];
    for (const key of manifest.platforms) {
      if (!knownPlatformKeys.includes(key)) {
        warnings.push(
          `Manifest references unknown platform "${key}" — skipping.`,
        );
        continue;
      }
      const tool = platformTools[key];
      if (tool && !tool.present) {
        warnings.push(
          `Platform "${key}" was previously installed but its CLI (${tool.cli}) ` +
            `is not on PATH. Install will still attempt to set it up.`,
        );
      }
      resolved.push(key);
    }
    if (resolved.length > 0) {
      return { source: "manifest", platforms: resolved, warnings };
    }
  }

  const detected = knownPlatformKeys.filter(
    (key) => platformTools[key]?.present,
  );
  if (detected.length > 0) {
    return { source: "detected", platforms: detected, warnings };
  }

  return { source: "none", platforms: [], warnings };
}

// ─── Bootstrap hook (auto-run on clone) ─────────────────────────────────────

/**
 * Install the auto-bootstrap integration so that new clones of the consumer
 * project install symbiopowers without user interaction.
 *
 *  - Drops tracked git hooks at `.symbiopowers/git-hooks/{post-checkout,post-merge}`
 *    plus a Node shim at `.symbiopowers/git-hooks/run.mjs`. The shim does
 *    the real work, hooks are thin POSIX sh wrappers (Git for Windows ships
 *    MSYS sh, so this works cross-platform).
 *  - Points `core.hooksPath` at that directory in the local repo. (Per-repo
 *    git config, so this never leaks beyond the project.)
 *  - If a `package.json` exists, adds a `prepare` npm script that runs the
 *    same bootstrap — covers the `npm install` path (and sets
 *    `core.hooksPath` for new clones that run `npm install`).
 *  - If no `package.json` exists, writes `.symbiopowers/bootstrap.mjs` +
 *    `.symbiopowers/bootstrap.cmd` that a user can run once to opt in.
 *
 * All side effects are recorded in the manifest so `uninstall` can reverse
 * them byte-identically.
 *
 * @param {string} consumerRoot
 * @param {object} manifest
 * @returns {{ mode: "prepare" | "bootstrap-script",
 *              hooksConfigured: boolean }}
 */
export function installBootstrapHook(consumerRoot, manifest) {
  // Refuse to install bootstrap hooks inside the symbiopowers upstream repo
  // itself. The auto-bootstrap recurses forever there: npm preparing the git
  // dep runs the injected prepare → spawns `npx -y github:SYMBIO/symbiopowers
  // install` → clones again → runs prepare again. Same trap fires via the
  // post-checkout / post-merge git hooks. See
  // docs/solutions/2026-04-30-prepare-script-recursion-loop.md.
  const rootPkgPath = join(consumerRoot, "package.json");
  if (existsSync(rootPkgPath)) {
    try {
      const rootPkg = JSON.parse(readFileSync(rootPkgPath, "utf8"));
      if (rootPkg?.name === "symbiopowers") {
        return { mode: "skipped-self", hooksConfigured: false };
      }
    } catch {
      // Unparseable package.json — fall through; nothing to compare.
    }
  }

  const hooksDir = join(consumerRoot, ".symbiopowers", "git-hooks");
  mkdirSync(hooksDir, { recursive: true });

  // ── Node shim: the real logic. Pure ESM, no deps, cross-platform. ────────
  const shimPath = join(hooksDir, "run.mjs");
  writeFileSync(shimPath, renderRunShim());
  try {
    chmodSync(shimPath, 0o755);
  } catch {
    // Windows: no-op, execution bit is meaningless there.
  }
  pushUniqueFile(manifest, ".symbiopowers/git-hooks/run.mjs");

  // ── Git hook wrappers. POSIX sh, LF line endings (git hooks must be LF). ─
  for (const hook of ["post-checkout", "post-merge"]) {
    const path = join(hooksDir, hook);
    writeFileSync(path, renderHookWrapper(), { encoding: "utf8" });
    try {
      chmodSync(path, 0o755);
    } catch {
      // Windows: Git for Windows ignores mode bits on hooks.
    }
    pushUniqueFile(manifest, `.symbiopowers/git-hooks/${hook}`);
  }

  // ── Point the local repo at those hooks. ────────────────────────────────
  const hooksConfigured = setCoreHooksPath(consumerRoot, ".symbiopowers/git-hooks");
  if (hooksConfigured) {
    manifest.gitConfig = manifest.gitConfig || {};
    manifest.gitConfig.coreHooksPath = ".symbiopowers/git-hooks";
  }

  // ── package.json prepare / bootstrap script. ────────────────────────────
  const pkgJsonPath = join(consumerRoot, "package.json");
  if (existsSync(pkgJsonPath)) {
    injectPrepareScript(pkgJsonPath, manifest);
    return { mode: "prepare", hooksConfigured };
  }

  const bootstrapShPath = join(consumerRoot, ".symbiopowers", "bootstrap.mjs");
  writeFileSync(bootstrapShPath, renderBootstrapNode());
  try {
    chmodSync(bootstrapShPath, 0o755);
  } catch {}
  pushUniqueFile(manifest, ".symbiopowers/bootstrap.mjs");

  const bootstrapCmdPath = join(consumerRoot, ".symbiopowers", "bootstrap.cmd");
  writeFileSync(bootstrapCmdPath, renderBootstrapCmd(), { encoding: "utf8" });
  pushUniqueFile(manifest, ".symbiopowers/bootstrap.cmd");

  return { mode: "bootstrap-script", hooksConfigured };
}

/**
 * Reverse {@link installBootstrapHook}: unset `core.hooksPath` if we set it,
 * and restore the pre-install `package.json` by removing the prepare script
 * we injected (or the whole `scripts` object if we created it).
 */
export function uninstallBootstrapHook(consumerRoot, manifest) {
  // 1. git config.
  if (manifest.gitConfig?.coreHooksPath) {
    try {
      // Only unset if the current value is still ours — the user may have
      // deliberately pointed hooksPath elsewhere since install.
      const current = execFileSync(
        "git",
        ["config", "--local", "--get", "core.hooksPath"],
        { cwd: consumerRoot, stdio: ["ignore", "pipe", "ignore"] },
      ).toString().trim();
      if (current === manifest.gitConfig.coreHooksPath) {
        execFileSync("git", ["config", "--local", "--unset", "core.hooksPath"], {
          cwd: consumerRoot,
          stdio: "ignore",
        });
      }
    } catch {
      // No local git config, or key already gone — fine.
    }
  }

  // 2. package.json prepare script.
  if (manifest.packageJsonPrepare) {
    const pkgJsonPath = join(consumerRoot, "package.json");
    if (existsSync(pkgJsonPath)) {
      try {
        const pkg = JSON.parse(readFileSync(pkgJsonPath, "utf8"));
        const record = manifest.packageJsonPrepare;
        if (record.createdScripts) {
          // We created the whole scripts block. Remove it if still only our key.
          if (
            pkg.scripts &&
            Object.keys(pkg.scripts).length === 1 &&
            pkg.scripts.prepare === record.injectedValue
          ) {
            delete pkg.scripts;
          } else if (pkg.scripts?.prepare === record.injectedValue) {
            delete pkg.scripts.prepare;
          }
        } else {
          // scripts existed before; only remove our prepare entry if it
          // still byte-matches what we injected (user may have edited it).
          if (pkg.scripts?.prepare === record.injectedValue) {
            if (record.previousValue === null || record.previousValue === undefined) {
              delete pkg.scripts.prepare;
            } else {
              pkg.scripts.prepare = record.previousValue;
            }
          }
        }
        writeFileSync(pkgJsonPath, JSON.stringify(pkg, null, 2) + "\n");
      } catch {
        // Malformed or gone — skip.
      }
    }
  }
}

// Marker embedded in the injected prepare script so uninstall (and repeated
// installs) can detect our entry without relying on exact byte-equality.
// Marker lives inside a JS block comment so it's safe on POSIX sh AND
// Windows cmd.exe — bare `#` is a comment on sh but not on cmd.
const PREPARE_SCRIPT_MARKER = "symbiopowers-auto-bootstrap";
// Skip when the plugin clone is already present so routine `npm install`
// calls aren't penalized by a full npx resolve. Only bootstrap on fresh
// clones (manifest present, plugin clone missing).
const PREPARE_SCRIPT =
  `node -e "const f=require('node:fs');if(!f.existsSync('.symbiopowers/installed-files.json'))process.exit(0);if(f.existsSync('plugins/symbiopowers/package.json'))process.exit(0);try{require('node:child_process').execSync('npx -y github:SYMBIO/symbiopowers install --non-interactive',{stdio:'inherit'})}catch(e){}/*${PREPARE_SCRIPT_MARKER}*/"`;

export function isSymbioPrepareScript(value) {
  return typeof value === "string" && value.includes(PREPARE_SCRIPT_MARKER);
}

function injectPrepareScript(pkgJsonPath, manifest) {
  let raw;
  try {
    raw = readFileSync(pkgJsonPath, "utf8");
  } catch {
    return;
  }
  let pkg;
  try {
    pkg = JSON.parse(raw);
  } catch {
    // Unparseable package.json — skip, don't clobber.
    return;
  }

  // Refuse to inject into the symbiopowers upstream repo itself. Otherwise the
  // self-bootstrap recurses forever: npm preparing the git dep runs the
  // injected prepare, which spawns `npx -y github:SYMBIO/symbiopowers install`,
  // which clones again and runs prepare again, and so on.
  if (pkg.name === "symbiopowers") return;

  const hadScripts = Boolean(pkg.scripts);
  const previousValue = hadScripts ? pkg.scripts.prepare ?? null : null;

  // Idempotency: if the current prepare already contains our marker
  // (bare or chained), leave it alone. This prevents successive re-installs
  // from turning "husky install && <ours>" into just "<ours>".
  if (isSymbioPrepareScript(previousValue)) return;

  // If the user already has a prepare that isn't ours, chain ours after it
  // with `&&` — we must not silently drop their existing setup.
  const injected = previousValue
    ? `${previousValue} && ${PREPARE_SCRIPT}`
    : PREPARE_SCRIPT;

  pkg.scripts = pkg.scripts || {};
  pkg.scripts.prepare = injected;
  writeFileSync(pkgJsonPath, JSON.stringify(pkg, null, 2) + "\n");

  manifest.packageJsonPrepare = {
    file: "package.json",
    previousValue,
    injectedValue: injected,
    createdScripts: !hadScripts,
  };
}

function setCoreHooksPath(consumerRoot, relPath) {
  try {
    execFileSync("git", ["config", "--local", "core.hooksPath", relPath], {
      cwd: consumerRoot,
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

function pushUniqueFile(manifest, relPath) {
  if (!manifest.filesCreated.includes(relPath)) {
    manifest.filesCreated.push(relPath);
  }
}

function renderRunShim() {
  // The shim runs the non-interactive installer only when:
  //  1. the consumer project already carries a committed manifest (i.e.
  //     the team ran `install` at least once and committed the result), and
  //  2. the local plugin clone is missing — so we only kick in on a fresh
  //     clone, not on every `git checkout` or `git pull`. Updates to an
  //     existing install are handled by the separate session-start
  //     check-update hook.
  //
  // Cross-platform: uses Node APIs only, avoids shell. We never fail the
  // parent git operation (always exit 0), so a broken install environment
  // won't block a developer's `git pull`.
  return `#!/usr/bin/env node
// Auto-generated by symbiopowers. See docs/runbooks/team-onboarding.md.
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const consumerRoot = process.cwd();
const marker = resolve(consumerRoot, ".symbiopowers", "installed-files.json");
if (!existsSync(marker)) process.exit(0);

// Already installed locally → nothing to do. Update cadence is handled by
// the session-start hook, not by git-operation hooks.
const pluginPkg = resolve(consumerRoot, "plugins", "symbiopowers", "package.json");
if (existsSync(pluginPkg)) process.exit(0);

console.log("[symbiopowers] manifest detected but plugin clone missing — bootstrapping…");
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
spawnSync(npx, ["-y", "github:SYMBIO/symbiopowers", "install", "--non-interactive"], {
  cwd: consumerRoot,
  stdio: "inherit",
});
process.exit(0);
`;
}

function renderHookWrapper() {
  return `#!/bin/sh
# Auto-generated by symbiopowers. Runs the non-interactive installer when
# the consumer project already carries a symbiopowers manifest. Safe to
# delete; symbiopowers will recreate it on next install.
exec node "$(dirname "$0")/run.mjs" "$@"
`;
}

function renderBootstrapNode() {
  return `#!/usr/bin/env node
// Bootstrap symbiopowers into this project. Run once per fresh clone:
//   node .symbiopowers/bootstrap.mjs
// or
//   .\\\\.symbiopowers\\\\bootstrap.cmd  (on Windows)
import { spawnSync } from "node:child_process";

const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const r = spawnSync(
  npx,
  ["-y", "github:SYMBIO/symbiopowers", "install", "--non-interactive"],
  { stdio: "inherit" },
);
process.exit(r.status ?? 0);
`;
}

function renderBootstrapCmd() {
  // Windows batch wrapper — CRLF line endings matter on older cmd.exe
  // versions, but plain LF works on current Windows 10+.
  return [
    "@echo off",
    "REM Bootstrap symbiopowers into this project. Run once per fresh clone.",
    "node \"%~dp0bootstrap.mjs\"",
    "",
  ].join("\r\n");
}

// ─── Gitignore ──────────────────────────────────────────────────────────────

/**
 * Remove the recorded gitignore block from the user's .gitignore. Defensive:
 * if the lines immediately following the marker do not byte-match the
 * recorded lines, abort removal so we don't clobber user edits.
 * Returns { removed: true } or { removed: false, reason }.
 */
export function removeGitignoreBlock(consumerRoot, manifest) {
  const gi = join(consumerRoot, ".gitignore");
  if (!existsSync(gi)) return { removed: false, reason: "no-gitignore-file" };

  const content = readFileSync(gi, "utf8");
  const lines = content.split("\n");
  const marker = manifest.gitignoreBlock.marker;
  const expected = manifest.gitignoreBlock.lines ?? [];

  const markerIdx = lines.indexOf(marker);
  if (markerIdx === -1) return { removed: false, reason: "marker-missing" };

  // The block is expected to be: marker + expected lines, contiguous.
  for (let i = 0; i < expected.length; i++) {
    if (lines[markerIdx + 1 + i] !== expected[i]) {
      return { removed: false, reason: "block-modified" };
    }
  }

  // Remove marker + N lines. Also eat a leading blank line for tidiness.
  const start = markerIdx > 0 && lines[markerIdx - 1] === "" ? markerIdx - 1 : markerIdx;
  const end = markerIdx + 1 + expected.length; // exclusive
  lines.splice(start, end - start);
  writeFileSync(gi, lines.join("\n"));
  return { removed: true };
}
