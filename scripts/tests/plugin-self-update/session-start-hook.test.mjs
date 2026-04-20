import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  existsSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";

// Path to the real hook script in the repo under test.
const HOOK = resolve(
  new URL(import.meta.url).pathname,
  "../../../../hooks/session-start",
);

let sandbox;

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "symbio-hook-"));
});

afterEach(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

function runHook({ pluginRoot, cwd, env = {}, notification = null }) {
  if (notification != null) {
    mkdirSync(join(pluginRoot, ".state"), { recursive: true });
    writeFileSync(
      join(pluginRoot, ".state", "update-notification.txt"),
      notification,
    );
  }
  const fullEnv = { ...process.env, ...env };
  // Execute the COPY inside pluginRoot/hooks so SCRIPT_DIR resolves to the
  // fake plugin, not the real repo.
  const hookCopy = join(pluginRoot, "hooks", "session-start");
  const result = execFileSync(hookCopy, {
    cwd,
    env: fullEnv,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return result.toString();
}

function buildFakePlugin() {
  const pluginRoot = join(sandbox, "plugin");
  mkdirSync(join(pluginRoot, "skills", "project-init"), { recursive: true });
  writeFileSync(
    join(pluginRoot, "skills", "project-init", "SKILL.md"),
    "# project-init\nHello.",
  );
  mkdirSync(join(pluginRoot, "skills", "using-symbiopowers"), { recursive: true });
  writeFileSync(
    join(pluginRoot, "skills", "using-symbiopowers", "SKILL.md"),
    "# using-symbiopowers\nDocs.",
  );
  mkdirSync(join(pluginRoot, "hooks"), { recursive: true });
  execFileSync("cp", [HOOK, join(pluginRoot, "hooks", "session-start")]);
  return pluginRoot;
}

describe("session-start hook — notification consumption", () => {
  it.skipIf(process.platform === "win32")(
    "surfaces a queued update notification in the JSON output and removes the marker",
    () => {
      const pluginRoot = buildFakePlugin();

      // Consumer project without docs/_index.md (uninitialized branch).
      const consumerRoot = join(sandbox, "consumer");
      mkdirSync(consumerRoot);

      const out = runHook({
        pluginRoot,
        cwd: consumerRoot,
        env: { CLAUDE_PLUGIN_ROOT: pluginRoot, HOME: sandbox },
        notification: "symbiopowers 1.11.1 → 1.12.0: PR opened",
      });

      expect(out).toContain("[symbiopowers update]");
      expect(out).toContain("1.11.1");
      expect(out).toContain("1.12.0");

      // Marker file is gone.
      expect(existsSync(join(pluginRoot, ".state", "update-notification.txt"))).toBe(false);
      // No consumed-* leftovers.
      expect(
        readdirSync(join(pluginRoot, ".state")).filter((n) =>
          n.startsWith("update-notification"),
        ),
      ).toEqual([]);
    },
  );

  it.skipIf(process.platform === "win32")(
    "works without a notification (no-op mode)",
    () => {
      const pluginRoot = buildFakePlugin();
      const consumerRoot = join(sandbox, "consumer");
      mkdirSync(consumerRoot);

      const out = runHook({
        pluginRoot,
        cwd: consumerRoot,
        env: { CLAUDE_PLUGIN_ROOT: pluginRoot, HOME: sandbox },
      });

      expect(out).not.toContain("[symbiopowers update]");
      expect(out).toContain("hookSpecificOutput"); // Claude Code channel
    },
  );
});
