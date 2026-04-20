// Installer helpers used by bin/cli.mjs. Extracted so the test suite can
// exercise them without driving the interactive inquirer prompt.

import { existsSync, mkdirSync, readFileSync, copyFileSync } from "node:fs";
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
