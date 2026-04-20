#!/usr/bin/env node
// Self-update orchestrator. Invoked in background by hooks/session-start.
// Strict script-only flow: no LLM, no agent, only git/gh and HTTPS.

import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { detectShape } from "./lib/install-shape.mjs";
import {
  resolveStateDir,
  resolveVersionMarkerPath,
} from "./lib/paths.mjs";
import {
  readStateJSON,
  writeStateJSONAtomic,
  acquireLock,
  releaseLock,
} from "./lib/state.mjs";
import { queueNotification } from "./lib/notify.mjs";
import { fetchLatestRelease, createGhApiFetch } from "./lib/github.mjs";
import { compare as semverCompare } from "./lib/semver.mjs";
import {
  runPreflight,
  createOrReuseWorktree,
  updatePluginClone,
  writeVersionMarker,
  commitVersionBump,
  pushAndOpenPR,
} from "./lib/update-flow.mjs";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const SIX_DAYS_MS = 6 * 24 * 60 * 60 * 1000;

export async function main({
  pluginRoot = resolvePluginRoot(),
  // Default uses `gh api` via subprocess so authentication is transparent
  // — critical for private repos (symbiopowers itself is private). Tests
  // pass a mocked fetchImpl directly and bypass gh entirely.
  fetchImpl = createGhApiFetch(),
  now = Date.now,
  env = process.env,
  owner = "SYMBIO",
  repo = "symbiopowers",
} = {}) {
  const shape = detectShape(pluginRoot);
  const stateDir = resolveStateDir(shape);
  mkdirSync(stateDir, { recursive: true });

  const lockPath = join(stateDir, "check.lock");
  const lockFd = acquireLock(lockPath);
  if (lockFd === null) return { outcome: "locked" };

  try {
    const statePath = join(stateDir, "last-check.json");
    const state = readStateJSON(statePath);
    const lastCheckedAt = state.lastCheckedAt
      ? Date.parse(state.lastCheckedAt)
      : 0;
    if (Number.isFinite(lastCheckedAt) && now() - lastCheckedAt < SEVEN_DAYS_MS) {
      return { outcome: "within-cadence" };
    }

    // GitHub fetch.
    let latest;
    try {
      latest = await fetchLatestRelease({ owner, repo, fetchImpl });
    } catch (err) {
      // Graduated back-off: retry in ~24h, not 7d. No notification.
      const backoff = new Date(now() - SIX_DAYS_MS).toISOString();
      writeStateJSONAtomic(statePath, {
        ...state,
        lastCheckedAt: backoff,
        lastInstallShape: shape.kind,
      });
      return { outcome: "network-error", error: err.code || "UNKNOWN" };
    }

    const installedVersion = readInstalledVersion(shape);
    const latestVersion = latest.tag.replace(/^v/, "");

    const cmp = installedVersion
      ? semverCompare(latestVersion, installedVersion)
      : 1; // unknown installed → treat upstream as newer
    if (cmp <= 0) {
      // Up to date.
      writeStateJSONAtomic(statePath, {
        ...state,
        lastCheckedAt: new Date(now()).toISOString(),
        lastKnownLatest: latestVersion,
        lastInstallShape: shape.kind,
      });
      return { outcome: "up-to-date", installedVersion, latestVersion };
    }

    // Newer upstream exists. Behavior depends on install shape.
    if (shape.kind === "marketplace-cache" || shape.kind === "unknown") {
      queueNotification(
        stateDir,
        `symbiopowers ${installedVersion ?? "?"} → ${latestVersion} available. ` +
          (shape.kind === "marketplace-cache"
            ? "Run `npx symbiopowers install` to refresh your local clone OR restart Claude Code to refresh its cache."
            : "Auto-update not supported for this install shape."),
      );
      writeStateJSONAtomic(statePath, {
        ...state,
        lastCheckedAt: new Date(now()).toISOString(),
        lastKnownLatest: latestVersion,
        lastInstallShape: shape.kind,
      });
      return { outcome: "notified", installedVersion, latestVersion };
    }

    // local-clone or cursor-fallback-clone — attempt full update.
    const preflight = runPreflight({
      consumerRoot: shape.consumerRoot,
      pluginRoot: shape.canonicalPluginRoot,
      env,
    });
    if (!preflight.ok) {
      queueNotification(
        stateDir,
        `symbiopowers ${installedVersion ?? "?"} → ${latestVersion}: update aborted (${preflight.reason}). ${preflight.userMessage}`,
      );
      writeStateJSONAtomic(statePath, {
        ...state,
        lastCheckedAt: new Date(now()).toISOString(),
        lastKnownLatest: latestVersion,
        lastInstallShape: shape.kind,
      });
      return { outcome: "preflight-failed", reason: preflight.reason };
    }

    const { worktreePath } = createOrReuseWorktree({
      consumerRoot: shape.consumerRoot,
      baseline: preflight.baseline,
    });
    try {
      updatePluginClone({ pluginRoot: shape.canonicalPluginRoot, tag: latest.tag });
      writeVersionMarker({
        worktreePath,
        tag: latest.tag,
        sha: latest.sha,
        installedAt: new Date(now()).toISOString(),
      });
      commitVersionBump({
        worktreePath,
        old: installedVersion ?? "unknown",
        newVer: latestVersion,
      });
      pushAndOpenPR({
        worktreePath,
        consumerRoot: shape.consumerRoot,
        tag: latest.tag,
        old: installedVersion ?? "unknown",
        newVer: latestVersion,
        releaseBody: latest.bodyText,
        baseline: preflight.baseline,
      });
      queueNotification(
        stateDir,
        `symbiopowers ${installedVersion ?? "?"} → ${latestVersion}: PR opened on chore/symbiopowers-update.`,
      );
    } finally {
      // Always remove the worktree to avoid stale state.
      try {
        rmSync(worktreePath, { recursive: true, force: true });
      } catch {}
    }

    writeStateJSONAtomic(statePath, {
      ...state,
      lastCheckedAt: new Date(now()).toISOString(),
      lastKnownLatest: latestVersion,
      lastInstallShape: shape.kind,
    });
    return { outcome: "updated", installedVersion, latestVersion };
  } finally {
    releaseLock(lockFd, lockPath);
  }
}

function resolvePluginRoot() {
  // Order of preference: platform-set env, then this script's own location.
  return (
    process.env.CLAUDE_PLUGIN_ROOT ??
    process.env.CURSOR_PLUGIN_ROOT ??
    process.env.CODEX_PLUGIN_ROOT ??
    dirname(dirname(fileURLToPath(import.meta.url))) // hooks/check-update.mjs → plugin root
  );
}

function readInstalledVersion(shape) {
  if (!shape.consumerRoot) return null;
  const markerPath = resolveVersionMarkerPath(shape.consumerRoot);
  if (!existsSync(markerPath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(markerPath, "utf8"));
    return parsed.installedVersion ?? null;
  } catch {
    return null;
  }
}

// CLI entry — run `main()` if invoked directly.
const invokedAsScript = (() => {
  try {
    return import.meta.url === `file://${process.argv[1]}`;
  } catch {
    return false;
  }
})();
if (invokedAsScript) {
  main().catch((err) => {
    console.error(`[symbiopowers] check-update error: ${err.message}`);
    process.exit(0); // never fail the parent hook
  });
}
