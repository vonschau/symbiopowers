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

  it("non-interactive install: resolves platforms from manifest on re-run, skips prompts", () => {
    seedFakePluginClone();

    // First install — interactive, pre-selecting platforms.
    runCli("install", {
      SYMBIO_PRESELECTED_PLATFORMS: "claude-code,cursor",
    });

    // Nuke plugin clone + some side effects to simulate a fresh clone where
    // only the manifest survived.
    rmSync(join(consumerRoot, "plugins", "symbiopowers"), { recursive: true, force: true });
    rmSync(join(consumerRoot, ".claude"), { recursive: true, force: true });
    seedFakePluginClone();

    // Second install — non-interactive, no SYMBIO_PRESELECTED_PLATFORMS.
    // Should read the manifest and re-install for claude-code + cursor.
    const out = execFileSync("node", [CLI, "install", "--non-interactive"], {
      cwd: consumerRoot,
      env: {
        ...process.env,
        SYMBIO_SKIP_COMMIT: "1",
        SYMBIO_SKIP_PROJECT_INIT: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    }).toString();

    expect(out).toMatch(/source: manifest/);
    expect(out).toMatch(/claude-code/);
    expect(out).toMatch(/cursor/);
    expect(existsSync(join(consumerRoot, ".claude", "settings.local.json"))).toBe(true);

    // Manifest still advertises the original two platforms.
    const manifest = JSON.parse(
      readFileSync(join(consumerRoot, ".symbiopowers", "installed-files.json"), "utf8"),
    );
    expect(manifest.platforms).toEqual(["claude-code", "cursor"]);
  });

  it("non-interactive install with package.json: injects prepare script + sets core.hooksPath", () => {
    writeFileSync(
      join(consumerRoot, "package.json"),
      JSON.stringify({ name: "consumer", version: "0.0.1" }, null, 2),
    );
    seedFakePluginClone();

    runCli("install", {
      SYMBIO_PRESELECTED_PLATFORMS: "claude-code",
    });

    const pkg = JSON.parse(readFileSync(join(consumerRoot, "package.json"), "utf8"));
    expect(pkg.scripts?.prepare).toBeTruthy();
    expect(pkg.scripts.prepare).toMatch(/symbiopowers-auto-bootstrap/);

    const hooksPath = execFileSync(
      "git",
      ["config", "--local", "--get", "core.hooksPath"],
      { cwd: consumerRoot },
    ).toString().trim();
    expect(hooksPath).toBe(".symbiopowers/git-hooks");

    expect(existsSync(join(consumerRoot, ".symbiopowers", "git-hooks", "post-checkout"))).toBe(true);
    expect(existsSync(join(consumerRoot, ".symbiopowers", "git-hooks", "post-merge"))).toBe(true);
    expect(existsSync(join(consumerRoot, ".symbiopowers", "git-hooks", "run.mjs"))).toBe(true);

    // Uninstall should restore package.json (no prepare, no scripts block).
    runCli("uninstall");

    const pkgAfter = JSON.parse(readFileSync(join(consumerRoot, "package.json"), "utf8"));
    expect(pkgAfter.scripts).toBeUndefined();

    // core.hooksPath should be unset.
    let hookAfter = "";
    try {
      hookAfter = execFileSync(
        "git",
        ["config", "--local", "--get", "core.hooksPath"],
        { cwd: consumerRoot, stdio: ["ignore", "pipe", "ignore"] },
      ).toString().trim();
    } catch {
      // git exit 1 = key missing = success.
    }
    expect(hookAfter).toBe("");
  });

  it("non-interactive install without package.json: writes bootstrap.mjs + bootstrap.cmd", () => {
    seedFakePluginClone();

    runCli("install", {
      SYMBIO_PRESELECTED_PLATFORMS: "claude-code",
    });

    expect(existsSync(join(consumerRoot, ".symbiopowers", "bootstrap.mjs"))).toBe(true);
    expect(existsSync(join(consumerRoot, ".symbiopowers", "bootstrap.cmd"))).toBe(true);
    // No package.json was created by the installer.
    expect(existsSync(join(consumerRoot, "package.json"))).toBe(false);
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
