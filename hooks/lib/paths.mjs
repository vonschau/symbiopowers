// Path resolvers for the self-update hook. All pure functions over a
// `shape` object produced by detectShape().

import { join } from "node:path";
import { homedir } from "node:os";

export function resolveStateDir(shape) {
  if (shape.kind === "local-clone" || shape.kind === "cursor-fallback-clone") {
    return join(shape.canonicalPluginRoot, ".state");
  }
  return join(homedir(), ".claude", "plugins", "symbiopowers-state");
}

export function resolveWorktreeDir(consumerRoot) {
  return join(consumerRoot, ".git", "symbiopowers-worktree");
}

export function resolveVersionMarkerPath(consumerRoot) {
  return join(consumerRoot, ".symbiopowers", "version.json");
}

export function resolveManifestPath(consumerRoot) {
  return join(consumerRoot, ".symbiopowers", "installed-files.json");
}
