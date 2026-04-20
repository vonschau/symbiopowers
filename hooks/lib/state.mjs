// State file I/O + lockfile for the self-update hook.
// All writes are atomic (tmp + rename).

import {
  openSync,
  closeSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  existsSync,
} from "node:fs";

const STALE_LOCK_MS = 10 * 60 * 1000; // 10 minutes

export function readStateJSON(path) {
  try {
    const raw = readFileSync(path, "utf8");
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function writeStateJSONAtomic(path, obj) {
  const tmp = path + ".tmp";
  writeFileSync(tmp, JSON.stringify(obj, null, 2) + "\n");
  renameSync(tmp, path);
}

/**
 * Exclusive-create lockfile. Returns the file descriptor on success, null
 * when the lock is already held by a live process. A lock older than
 * STALE_LOCK_MS is reclaimed (the stale file is removed and re-created).
 */
export function acquireLock(path) {
  try {
    return tryCreate(path);
  } catch (err) {
    if (err.code !== "EEXIST") throw err;
  }
  // Lock exists — inspect for staleness.
  try {
    const body = JSON.parse(readFileSync(path, "utf8"));
    const startedAt = Date.parse(body.startedAt);
    if (Number.isFinite(startedAt) && Date.now() - startedAt > STALE_LOCK_MS) {
      unlinkSync(path);
      return tryCreate(path);
    }
  } catch {
    // Malformed lock body — treat as stale.
    try {
      unlinkSync(path);
    } catch {}
    return tryCreate(path);
  }
  return null;
}

function tryCreate(path) {
  const fd = openSync(path, "wx");
  const body = JSON.stringify({
    pid: process.pid,
    startedAt: new Date().toISOString(),
  });
  writeFileSync(fd, body);
  return fd;
}

export function releaseLock(fd, path) {
  try {
    closeSync(fd);
  } catch {}
  try {
    if (existsSync(path)) unlinkSync(path);
  } catch {}
}
