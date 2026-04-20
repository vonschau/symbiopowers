// Notification marker files for the self-update hook.
// queueNotification appends a line to update-notification.txt atomically.
// consumeNotification reads, rename-then-deletes; crash-recovers a
// prior consumed-* file so the user sees the notification on the next
// session after a crash.

import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";

const LIVE = "update-notification.txt";
const CONSUMED_PREFIX = "update-notification.consumed-";

function livePath(stateDir) {
  return join(stateDir, LIVE);
}

function consumedFiles(stateDir) {
  try {
    return readdirSync(stateDir).filter((n) => n.startsWith(CONSUMED_PREFIX));
  } catch {
    return [];
  }
}

export function queueNotification(stateDir, msg) {
  const path = livePath(stateDir);
  const prior = existsSync(path) ? readFileSync(path, "utf8") : "";
  const joined = prior ? prior.replace(/\n?$/, "\n---\n") + msg : msg;
  const tmp = path + ".tmp";
  writeFileSync(tmp, joined);
  renameSync(tmp, path);
}

export function consumeNotification(stateDir) {
  // Prefer a live notification. If present, rename-then-unlink and ALSO
  // clean up any stale consumed-* files from prior crashes.
  const live = livePath(stateDir);
  if (existsSync(live)) {
    const content = readFileSync(live, "utf8");
    const consumed = join(
      stateDir,
      CONSUMED_PREFIX + new Date().toISOString().replace(/[:.]/g, "-") + ".txt",
    );
    try {
      renameSync(live, consumed);
      unlinkSync(consumed);
    } catch {
      // If anything fails mid-sequence, at least try to unlink the live file.
      try {
        unlinkSync(live);
      } catch {}
    }
    // Sweep any pre-existing consumed files too.
    for (const name of consumedFiles(stateDir)) {
      try {
        unlinkSync(join(stateDir, name));
      } catch {}
    }
    return content;
  }

  // No live file — reclaim from a prior crash if a consumed-* exists.
  const stale = consumedFiles(stateDir);
  if (stale.length === 0) return null;
  const first = join(stateDir, stale[0]);
  const content = readFileSync(first, "utf8");
  for (const name of stale) {
    try {
      unlinkSync(join(stateDir, name));
    } catch {}
  }
  return content;
}
