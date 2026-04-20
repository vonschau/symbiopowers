// AC8 + AC9: round-trip install → uninstall leaves no residue (AC8); when
// .codex/hooks.json was pre-existing, uninstall restores it byte-identical
// (AC9).
//
// We invoke the CLI via `node bin/cli.mjs install|uninstall` with env guards:
//   SYMBIO_PRESELECTED_PLATFORMS — bypass the platform checkbox
//   SYMBIO_SKIP_COMMIT           — don't do the final git commit
//   SYMBIO_SKIP_PROJECT_INIT     — don't spawn claude/cursor/codex/gemini
//   SYMBIO_AUTO_CONFIRM          — auto-yes the uninstall confirmation
//
// The installer clones the real plugin repo from GitHub. To keep the test
// hermetic, we pre-create a local fake clone in plugins/symbiopowers/ with
// a .git + package.json {"name":"symbiopowers"} so ensurePluginClone()'s
// existsSync short-circuit returns early.

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  rmSync,
  existsSync,
  statSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { execSync, execFileSync } from "node:child_process";

const CLI = resolve(
  new URL(import.meta.url).pathname,
  "../../../../bin/cli.mjs",
);

let sandbox;
let consumerRoot;

function seedFakePluginClone() {
  const clonePath = join(consumerRoot, "plugins", "symbiopowers");
  mkdirSync(clonePath, { recursive: true });
  execSync("git init -q -b main", { cwd: clonePath });
  writeFileSync(
    join(clonePath, "package.json"),
    JSON.stringify({ name: "symbiopowers", version: "1.11.1" }, null, 2),
  );
  // Mimic the real plugin enough that writeVersionMarkerFromClone works
  // and the codex hooks-copy step finds a source (it's in the fake clone).
  mkdirSync(join(clonePath, "hooks"), { recursive: true });
  writeFileSync(join(clonePath, "hooks", "hooks-codex.json"), "{}\n");
  execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "add", "."], { cwd: clonePath });
  execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "init"], { cwd: clonePath });
  execFileSync("git", ["tag", "v1.11.1"], { cwd: clonePath });
}

function runCli(subcommand, env = {}) {
  return execFileSync("node", [CLI, subcommand], {
    cwd: consumerRoot,
    env: {
      ...process.env,
      SYMBIO_SKIP_COMMIT: "1",
      SYMBIO_SKIP_PROJECT_INIT: "1",
      SYMBIO_AUTO_CONFIRM: "1",
      ...env,
    },
    stdio: ["ignore", "pipe", "pipe"],
  }).toString();
}

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "symbio-rt-"));
  consumerRoot = join(sandbox, "consumer");
  mkdirSync(consumerRoot);
  execSync("git init -q -b main", { cwd: consumerRoot });
  writeFileSync(join(consumerRoot, "README.md"), "# consumer\n");
  execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "add", "."], { cwd: consumerRoot });
  execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "init"], { cwd: consumerRoot });
});

afterEach(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

function listTrackedAndUntracked() {
  const tracked = execFileSync("git", ["ls-files"], { cwd: consumerRoot }).toString().trim();
  const untracked = execFileSync(
    "git",
    ["ls-files", "--others", "--exclude-standard"],
    { cwd: consumerRoot },
  ).toString().trim();
  return { tracked, untracked };
}

describe("round-trip install → uninstall", () => {
  it("AC8: install(claude-code,cursor) then uninstall leaves only the original repo state", () => {
    seedFakePluginClone();

    runCli("install", {
      SYMBIO_PRESELECTED_PLATFORMS: "claude-code,cursor",
    });

    // Sanity: post-install side effects exist.
    expect(existsSync(join(consumerRoot, ".symbiopowers", "version.json"))).toBe(true);
    expect(existsSync(join(consumerRoot, ".symbiopowers", "installed-files.json"))).toBe(true);
    expect(existsSync(join(consumerRoot, ".claude", "settings.local.json"))).toBe(true);

    runCli("uninstall");

    // Post-uninstall: no residue beyond original README + .gitignore (if
    // one was created).
    expect(existsSync(join(consumerRoot, "plugins", "symbiopowers"))).toBe(false);
    expect(existsSync(join(consumerRoot, ".cursor", "plugins", "symbiopowers"))).toBe(false);
    expect(existsSync(join(consumerRoot, ".claude", "settings.local.json"))).toBe(false);
    expect(existsSync(join(consumerRoot, ".symbiopowers"))).toBe(false);

    // .gitignore may have been created empty (all lines removed). If it
    // exists, it must not mention symbiopowers.
    const gi = join(consumerRoot, ".gitignore");
    if (existsSync(gi)) {
      const content = readFileSync(gi, "utf8");
      expect(content).not.toContain("symbiopowers");
      expect(content).not.toContain("plugins/symbiopowers/");
    }
  });

  it("AC9: uninstall restores the user's original .codex/hooks.json from backup", () => {
    // Pre-seed a non-symbiopowers .codex/hooks.json.
    mkdirSync(join(consumerRoot, ".codex"));
    const originalHooks = '{"user": "custom", "setting": 42}\n';
    writeFileSync(join(consumerRoot, ".codex", "hooks.json"), originalHooks);

    seedFakePluginClone();

    runCli("install", {
      SYMBIO_PRESELECTED_PLATFORMS: "codex",
    });

    // Installer replaced .codex/hooks.json with its own content; user's
    // original is in .symbiopowers/backups/hooks.json.before.
    const afterInstall = readFileSync(join(consumerRoot, ".codex", "hooks.json"), "utf8");
    expect(afterInstall).not.toBe(originalHooks);
    expect(
      existsSync(join(consumerRoot, ".symbiopowers", "backups", "hooks.json.before")),
    ).toBe(true);

    runCli("uninstall");

    const afterUninstall = readFileSync(join(consumerRoot, ".codex", "hooks.json"), "utf8");
    expect(afterUninstall).toBe(originalHooks);
  });
});
