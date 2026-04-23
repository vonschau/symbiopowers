// Unit tests for the non-interactive install surface:
//  - resolveNonInteractivePlatforms: manifest > CLI detection > none
//  - installBootstrapHook: git hooks, core.hooksPath, prepare script injection,
//    bootstrap.mjs fallback when no package.json
//  - uninstallBootstrapHook: reversal

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
  existsSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import {
  createEmptyManifest,
  writeInstalledFilesManifest,
  resolveNonInteractivePlatforms,
  installBootstrapHook,
  uninstallBootstrapHook,
  isSymbioPrepareScript,
} from "../../../bin/lib/installer.mjs";

let consumerRoot;

function initGit(dir) {
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: dir });
  execFileSync(
    "git",
    ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "init"],
    { cwd: dir },
  );
}

beforeEach(() => {
  consumerRoot = mkdtempSync(join(tmpdir(), "symbio-ni-"));
  initGit(consumerRoot);
});

afterEach(() => {
  rmSync(consumerRoot, { recursive: true, force: true });
});

const KNOWN_PLATFORMS = ["claude-code", "cursor", "codex", "gemini"];

function toolMap({ claudePresent = true, cursorPresent = true, codexPresent = true, geminiPresent = true } = {}) {
  return {
    "claude-code": { cli: "claude", present: claudePresent, path: claudePresent ? "/usr/bin/claude" : null },
    cursor: { cli: "cursor-agent", present: cursorPresent, path: cursorPresent ? "/usr/bin/cursor-agent" : null },
    codex: { cli: "codex", present: codexPresent, path: codexPresent ? "/usr/bin/codex" : null },
    gemini: { cli: "gemini", present: geminiPresent, path: geminiPresent ? "/usr/bin/gemini" : null },
  };
}

describe("resolveNonInteractivePlatforms", () => {
  it("prefers the manifest's platforms when it exists", () => {
    const existing = createEmptyManifest(["claude-code", "cursor"]);
    writeInstalledFilesManifest(consumerRoot, existing);

    const r = resolveNonInteractivePlatforms(consumerRoot, toolMap(), KNOWN_PLATFORMS);
    expect(r.source).toBe("manifest");
    expect(r.platforms).toEqual(["claude-code", "cursor"]);
    expect(r.warnings).toEqual([]);
  });

  it("warns (but still returns) a manifest platform whose CLI is now missing", () => {
    const existing = createEmptyManifest(["claude-code", "cursor"]);
    writeInstalledFilesManifest(consumerRoot, existing);

    const r = resolveNonInteractivePlatforms(
      consumerRoot,
      toolMap({ cursorPresent: false }),
      KNOWN_PLATFORMS,
    );
    expect(r.platforms).toEqual(["claude-code", "cursor"]);
    expect(r.warnings.length).toBe(1);
    expect(r.warnings[0]).toMatch(/cursor/);
    expect(r.warnings[0]).toMatch(/cursor-agent/);
  });

  it("filters out manifest entries whose platform key is no longer known", () => {
    const existing = createEmptyManifest(["claude-code", "deprecated-platform"]);
    writeInstalledFilesManifest(consumerRoot, existing);

    const r = resolveNonInteractivePlatforms(consumerRoot, toolMap(), KNOWN_PLATFORMS);
    expect(r.platforms).toEqual(["claude-code"]);
    expect(r.warnings[0]).toMatch(/deprecated-platform/);
  });

  it("falls back to detected CLIs when no manifest exists", () => {
    const r = resolveNonInteractivePlatforms(
      consumerRoot,
      toolMap({ geminiPresent: false }),
      KNOWN_PLATFORMS,
    );
    expect(r.source).toBe("detected");
    expect(r.platforms).toEqual(["claude-code", "cursor", "codex"]);
  });

  it("returns 'none' when no manifest and no CLIs detected", () => {
    const r = resolveNonInteractivePlatforms(
      consumerRoot,
      toolMap({
        claudePresent: false,
        cursorPresent: false,
        codexPresent: false,
        geminiPresent: false,
      }),
      KNOWN_PLATFORMS,
    );
    expect(r.source).toBe("none");
    expect(r.platforms).toEqual([]);
  });

  it("treats an empty manifest.platforms as 'no manifest' and falls through to detection", () => {
    const existing = createEmptyManifest([]);
    writeInstalledFilesManifest(consumerRoot, existing);

    const r = resolveNonInteractivePlatforms(consumerRoot, toolMap(), KNOWN_PLATFORMS);
    expect(r.source).toBe("detected");
    expect(r.platforms.length).toBe(4);
  });
});

describe("installBootstrapHook — package.json path", () => {
  it("injects a prepare script and records the previous value", () => {
    const pkgPath = join(consumerRoot, "package.json");
    writeFileSync(
      pkgPath,
      JSON.stringify({ name: "consumer", version: "0.0.1", scripts: { test: "echo ok" } }, null, 2),
    );

    const manifest = createEmptyManifest(["claude-code"]);
    const r = installBootstrapHook(consumerRoot, manifest);

    expect(r.mode).toBe("prepare");
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    expect(isSymbioPrepareScript(pkg.scripts.prepare)).toBe(true);
    expect(pkg.scripts.test).toBe("echo ok"); // preserved
    expect(manifest.packageJsonPrepare.previousValue).toBeNull();
    expect(manifest.packageJsonPrepare.createdScripts).toBe(false);
  });

  it("chains after an existing prepare script instead of replacing it", () => {
    const pkgPath = join(consumerRoot, "package.json");
    writeFileSync(
      pkgPath,
      JSON.stringify({ scripts: { prepare: "husky install" } }, null, 2),
    );

    const manifest = createEmptyManifest(["claude-code"]);
    installBootstrapHook(consumerRoot, manifest);

    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    expect(pkg.scripts.prepare.startsWith("husky install && ")).toBe(true);
    expect(isSymbioPrepareScript(pkg.scripts.prepare)).toBe(true);
    expect(manifest.packageJsonPrepare.previousValue).toBe("husky install");
  });

  it("is idempotent: running twice does not duplicate the chain", () => {
    const pkgPath = join(consumerRoot, "package.json");
    writeFileSync(
      pkgPath,
      JSON.stringify({ scripts: { prepare: "husky install" } }, null, 2),
    );

    const manifest1 = createEmptyManifest(["claude-code"]);
    installBootstrapHook(consumerRoot, manifest1);
    const firstValue = JSON.parse(readFileSync(pkgPath, "utf8")).scripts.prepare;

    // Simulate a fresh manifest (the real CLI always creates one per run).
    const manifest2 = createEmptyManifest(["claude-code"]);
    installBootstrapHook(consumerRoot, manifest2);
    const secondValue = JSON.parse(readFileSync(pkgPath, "utf8")).scripts.prepare;

    expect(secondValue).toBe(firstValue);
  });

  it("creates the scripts block when package.json has none", () => {
    const pkgPath = join(consumerRoot, "package.json");
    writeFileSync(pkgPath, JSON.stringify({ name: "consumer" }, null, 2));

    const manifest = createEmptyManifest(["claude-code"]);
    installBootstrapHook(consumerRoot, manifest);

    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    expect(isSymbioPrepareScript(pkg.scripts.prepare)).toBe(true);
    expect(manifest.packageJsonPrepare.createdScripts).toBe(true);
  });

  it("writes git hooks and sets core.hooksPath", () => {
    writeFileSync(
      join(consumerRoot, "package.json"),
      JSON.stringify({ name: "consumer" }, null, 2),
    );

    const manifest = createEmptyManifest(["claude-code"]);
    const r = installBootstrapHook(consumerRoot, manifest);

    expect(r.hooksConfigured).toBe(true);
    expect(existsSync(join(consumerRoot, ".symbiopowers", "git-hooks", "run.mjs"))).toBe(true);
    expect(existsSync(join(consumerRoot, ".symbiopowers", "git-hooks", "post-checkout"))).toBe(true);
    expect(existsSync(join(consumerRoot, ".symbiopowers", "git-hooks", "post-merge"))).toBe(true);

    const hooksPath = execFileSync(
      "git",
      ["config", "--local", "--get", "core.hooksPath"],
      { cwd: consumerRoot },
    ).toString().trim();
    expect(hooksPath).toBe(".symbiopowers/git-hooks");
    expect(manifest.gitConfig.coreHooksPath).toBe(".symbiopowers/git-hooks");

    // Manifest should track the hook files for uninstall.
    expect(manifest.filesCreated).toContain(".symbiopowers/git-hooks/run.mjs");
    expect(manifest.filesCreated).toContain(".symbiopowers/git-hooks/post-checkout");
    expect(manifest.filesCreated).toContain(".symbiopowers/git-hooks/post-merge");
  });
});

describe("installBootstrapHook — no package.json", () => {
  it("falls back to bootstrap.mjs + bootstrap.cmd", () => {
    const manifest = createEmptyManifest(["claude-code"]);
    const r = installBootstrapHook(consumerRoot, manifest);

    expect(r.mode).toBe("bootstrap-script");
    expect(existsSync(join(consumerRoot, ".symbiopowers", "bootstrap.mjs"))).toBe(true);
    expect(existsSync(join(consumerRoot, ".symbiopowers", "bootstrap.cmd"))).toBe(true);
    expect(manifest.packageJsonPrepare).toBeUndefined();
  });
});

describe("uninstallBootstrapHook", () => {
  it("unsets core.hooksPath when it still points at our dir", () => {
    writeFileSync(
      join(consumerRoot, "package.json"),
      JSON.stringify({ name: "consumer" }, null, 2),
    );

    const manifest = createEmptyManifest(["claude-code"]);
    installBootstrapHook(consumerRoot, manifest);

    uninstallBootstrapHook(consumerRoot, manifest);

    let hooksPath = "";
    try {
      hooksPath = execFileSync(
        "git",
        ["config", "--local", "--get", "core.hooksPath"],
        { cwd: consumerRoot, stdio: ["ignore", "pipe", "ignore"] },
      ).toString().trim();
    } catch (err) {
      // git returns exit 1 when the key doesn't exist — that's success.
      expect(err.status).toBe(1);
    }
    expect(hooksPath).toBe("");
  });

  it("leaves core.hooksPath alone when the user has since pointed it elsewhere", () => {
    writeFileSync(
      join(consumerRoot, "package.json"),
      JSON.stringify({ name: "consumer" }, null, 2),
    );

    const manifest = createEmptyManifest(["claude-code"]);
    installBootstrapHook(consumerRoot, manifest);

    execFileSync("git", ["config", "--local", "core.hooksPath", ".other-hooks"], {
      cwd: consumerRoot,
    });

    uninstallBootstrapHook(consumerRoot, manifest);

    const hooksPath = execFileSync(
      "git",
      ["config", "--local", "--get", "core.hooksPath"],
      { cwd: consumerRoot },
    ).toString().trim();
    expect(hooksPath).toBe(".other-hooks");
  });

  it("restores the previous prepare script value", () => {
    const pkgPath = join(consumerRoot, "package.json");
    writeFileSync(
      pkgPath,
      JSON.stringify({ scripts: { prepare: "husky install" } }, null, 2),
    );

    const manifest = createEmptyManifest(["claude-code"]);
    installBootstrapHook(consumerRoot, manifest);
    uninstallBootstrapHook(consumerRoot, manifest);

    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    expect(pkg.scripts.prepare).toBe("husky install");
  });

  it("removes the prepare key entirely when we created it", () => {
    const pkgPath = join(consumerRoot, "package.json");
    writeFileSync(pkgPath, JSON.stringify({ name: "c", scripts: { test: "t" } }, null, 2));

    const manifest = createEmptyManifest(["claude-code"]);
    installBootstrapHook(consumerRoot, manifest);
    uninstallBootstrapHook(consumerRoot, manifest);

    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    expect(pkg.scripts.prepare).toBeUndefined();
    expect(pkg.scripts.test).toBe("t");
  });

  it("removes the whole scripts block when we created it", () => {
    const pkgPath = join(consumerRoot, "package.json");
    writeFileSync(pkgPath, JSON.stringify({ name: "c" }, null, 2));

    const manifest = createEmptyManifest(["claude-code"]);
    installBootstrapHook(consumerRoot, manifest);
    uninstallBootstrapHook(consumerRoot, manifest);

    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    expect(pkg.scripts).toBeUndefined();
  });

  it("leaves a user-edited prepare script untouched", () => {
    const pkgPath = join(consumerRoot, "package.json");
    writeFileSync(pkgPath, JSON.stringify({ name: "c" }, null, 2));

    const manifest = createEmptyManifest(["claude-code"]);
    installBootstrapHook(consumerRoot, manifest);

    // User edits the prepare script after install.
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    pkg.scripts.prepare = "my-custom-command";
    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");

    uninstallBootstrapHook(consumerRoot, manifest);

    const after = JSON.parse(readFileSync(pkgPath, "utf8"));
    expect(after.scripts.prepare).toBe("my-custom-command");
  });
});
