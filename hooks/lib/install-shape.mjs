// Install shape detection.
// All path comparisons are done against the realpath'd canonical location
// of the input, so symlinks resolve transparently.

import { existsSync, realpathSync, readFileSync, statSync } from "node:fs";
import { dirname, basename, join, sep } from "node:path";
import { homedir } from "node:os";

/**
 * @param {string} rawPluginRoot
 * @param {{ homeDir?: string }} [options]
 */
export function detectShape(rawPluginRoot, options = {}) {
  const rawHome = options.homeDir ?? homedir();
  const homeDir = safeRealpath(rawHome);
  const canonicalPluginRoot = realpathSync(rawPluginRoot);

  // Marketplace-cache detection: anywhere under <home>/.claude/plugins/cache/
  const cacheRoot = join(homeDir, ".claude", "plugins", "cache") + sep;
  if ((canonicalPluginRoot + sep).startsWith(cacheRoot)) {
    return {
      kind: "marketplace-cache",
      canonicalPluginRoot,
      consumerRoot: null,
    };
  }

  // Walk up looking for an enclosing .git that is NOT the plugin's own clone.
  const consumerRoot = findConsumerRoot(canonicalPluginRoot);
  if (!consumerRoot) {
    return { kind: "unknown", canonicalPluginRoot, consumerRoot: null };
  }

  // Determine relative path from consumerRoot to pluginRoot using canonical
  // locations only — this is why symlinks to plugins/symbiopowers classify
  // correctly as local-clone.
  const rel = relativeSegments(consumerRoot, canonicalPluginRoot);
  if (rel.length === 2 && rel[0] === "plugins" && rel[1] === "symbiopowers") {
    return { kind: "local-clone", canonicalPluginRoot, consumerRoot };
  }
  if (rel.length === 3 && rel[0] === ".cursor" && rel[1] === "plugins" && rel[2] === "symbiopowers") {
    return { kind: "cursor-fallback-clone", canonicalPluginRoot, consumerRoot };
  }

  return { kind: "unknown", canonicalPluginRoot, consumerRoot: null };
}

function isPluginClone(dir) {
  const pkg = join(dir, "package.json");
  if (!existsSync(pkg)) return false;
  try {
    const parsed = JSON.parse(readFileSync(pkg, "utf8"));
    return parsed?.name === "symbiopowers";
  } catch {
    return false;
  }
}

function findConsumerRoot(pluginRoot) {
  // Walk up from pluginRoot until we find a .git/ dir that belongs to a
  // directory whose package.json is NOT symbiopowers. The pluginRoot itself
  // is the plugin clone; we must step OUT of it first.
  let cur = dirname(pluginRoot);
  while (cur && cur !== dirname(cur)) {
    const gitPath = join(cur, ".git");
    if (existsSync(gitPath)) {
      const gitStat = statSync(gitPath);
      if ((gitStat.isDirectory() || gitStat.isFile()) && !isPluginClone(cur)) {
        return cur;
      }
    }
    cur = dirname(cur);
  }
  return null;
}

function relativeSegments(from, to) {
  if (!to.startsWith(from + sep)) return [];
  return to.slice(from.length + 1).split(sep);
}

function safeRealpath(p) {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
}
