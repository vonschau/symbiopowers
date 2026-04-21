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
