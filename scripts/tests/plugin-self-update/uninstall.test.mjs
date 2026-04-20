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
import {
  createEmptyManifest,
  writeInstalledFilesManifest,
  removeFilesCreated,
  removeJsonKeys,
  restoreBackups,
  removeGitignoreBlock,
  loadManifest,
} from "../../../bin/lib/installer.mjs";

let consumerRoot;

beforeEach(() => {
  consumerRoot = mkdtempSync(join(tmpdir(), "symbio-uninst-"));
});

afterEach(() => {
  rmSync(consumerRoot, { recursive: true, force: true });
});

describe("loadManifest", () => {
  it("returns the parsed manifest when it exists", () => {
    const manifest = createEmptyManifest(["claude-code"]);
    writeInstalledFilesManifest(consumerRoot, manifest);
    const loaded = loadManifest(consumerRoot);
    expect(loaded.schemaVersion).toBe(1);
    expect(loaded.platforms).toEqual(["claude-code"]);
  });

  it("returns null when the manifest is missing", () => {
    expect(loadManifest(consumerRoot)).toBeNull();
  });
});

describe("removeFilesCreated", () => {
  it("removes files and recursively removes directories, skipping the manifest files", () => {
    mkdirSync(join(consumerRoot, "plugins", "symbiopowers"), { recursive: true });
    writeFileSync(join(consumerRoot, "plugins", "symbiopowers", "foo.md"), "x");
    mkdirSync(join(consumerRoot, ".cursor", "plugins"), { recursive: true });
    writeFileSync(join(consumerRoot, ".cursor", "plugins", "symbiopowers"), "stub");
    mkdirSync(join(consumerRoot, ".symbiopowers"), { recursive: true });
    writeFileSync(join(consumerRoot, ".symbiopowers", "version.json"), "{}");
    writeFileSync(join(consumerRoot, ".symbiopowers", "installed-files.json"), "{}");

    const manifest = createEmptyManifest(["claude-code", "cursor"]);
    manifest.filesCreated.push("plugins/symbiopowers");
    manifest.filesCreated.push(".cursor/plugins/symbiopowers");
    manifest.filesCreated.push(".symbiopowers/version.json");
    manifest.filesCreated.push(".symbiopowers/installed-files.json");

    removeFilesCreated(consumerRoot, manifest);

    expect(existsSync(join(consumerRoot, "plugins", "symbiopowers"))).toBe(false);
    expect(existsSync(join(consumerRoot, ".cursor", "plugins", "symbiopowers"))).toBe(false);
    // Manifest + version.json survive this step — caller removes them last.
    expect(existsSync(join(consumerRoot, ".symbiopowers", "version.json"))).toBe(true);
    expect(existsSync(join(consumerRoot, ".symbiopowers", "installed-files.json"))).toBe(true);
  });
});

describe("removeJsonKeys", () => {
  it("deletes the recorded dotted keys and leaves unrelated keys intact", () => {
    const settingsPath = join(consumerRoot, ".claude", "settings.local.json");
    mkdirSync(join(consumerRoot, ".claude"), { recursive: true });
    writeFileSync(
      settingsPath,
      JSON.stringify(
        {
          extraKnownMarketplaces: {
            "symbiopowers-marketplace": { source: { path: "/abs" } },
            "other-market": { source: { path: "keep-me" } },
          },
          enabledPlugins: {
            "symbiopowers@symbiopowers-marketplace": true,
            "other-plugin": true,
          },
        },
        null,
        2,
      ),
    );

    const manifest = createEmptyManifest(["claude-code"]);
    manifest.jsonKeysWritten.push({
      file: ".claude/settings.local.json",
      path: "extraKnownMarketplaces.symbiopowers-marketplace",
    });
    manifest.jsonKeysWritten.push({
      file: ".claude/settings.local.json",
      path: "enabledPlugins.symbiopowers@symbiopowers-marketplace",
    });

    removeJsonKeys(consumerRoot, manifest);

    const after = JSON.parse(readFileSync(settingsPath, "utf8"));
    expect(after.extraKnownMarketplaces["symbiopowers-marketplace"]).toBeUndefined();
    expect(after.extraKnownMarketplaces["other-market"]).toBeTruthy();
    expect(after.enabledPlugins["symbiopowers@symbiopowers-marketplace"]).toBeUndefined();
    expect(after.enabledPlugins["other-plugin"]).toBe(true);
  });

  it("deletes the file entirely when all remaining keys are removed", () => {
    const settingsPath = join(consumerRoot, ".claude", "settings.local.json");
    mkdirSync(join(consumerRoot, ".claude"), { recursive: true });
    writeFileSync(
      settingsPath,
      JSON.stringify({
        extraKnownMarketplaces: { "symbiopowers-marketplace": { source: {} } },
      }),
    );
    const manifest = createEmptyManifest(["claude-code"]);
    manifest.jsonKeysWritten.push({
      file: ".claude/settings.local.json",
      path: "extraKnownMarketplaces.symbiopowers-marketplace",
    });

    removeJsonKeys(consumerRoot, manifest);
    expect(existsSync(settingsPath)).toBe(false);
  });
});

describe("restoreBackups", () => {
  it("moves a backup back over the live file", () => {
    const codexDir = join(consumerRoot, ".codex");
    mkdirSync(codexDir);
    writeFileSync(join(codexDir, "hooks.json"), "plugin-overwrote-this");
    const backupDir = join(consumerRoot, ".symbiopowers", "backups");
    mkdirSync(backupDir, { recursive: true });
    writeFileSync(join(backupDir, "hooks.json.before"), "user-original");

    const manifest = createEmptyManifest(["codex"]);
    manifest.filesReplaced.push({
      file: ".codex/hooks.json",
      backupPath: ".symbiopowers/backups/hooks.json.before",
    });

    restoreBackups(consumerRoot, manifest);
    expect(readFileSync(join(codexDir, "hooks.json"), "utf8")).toBe("user-original");
    // Backup file is consumed (moved, not copied).
    expect(existsSync(join(backupDir, "hooks.json.before"))).toBe(false);
  });

  it("deletes the live file when no backup exists", () => {
    const codexDir = join(consumerRoot, ".codex");
    mkdirSync(codexDir);
    writeFileSync(join(codexDir, "hooks.json"), "plugin-wrote-this");

    const manifest = createEmptyManifest(["codex"]);
    manifest.filesReplaced.push({
      file: ".codex/hooks.json",
      backupPath: null,
    });

    restoreBackups(consumerRoot, manifest);
    expect(existsSync(join(codexDir, "hooks.json"))).toBe(false);
  });
});

describe("removeGitignoreBlock", () => {
  const marker = "# symbiopowers (local plugin clone + per-user settings)";

  it("removes the recorded block when it matches exactly", () => {
    const gi = join(consumerRoot, ".gitignore");
    writeFileSync(
      gi,
      `node_modules/\n\n${marker}\nplugins/symbiopowers/\n.claude/settings.local.json\n.symbiopowers/backups/\n\nother-user-entry/\n`,
    );

    const manifest = createEmptyManifest([]);
    manifest.gitignoreBlock.marker = marker;
    manifest.gitignoreBlock.lines = [
      "plugins/symbiopowers/",
      ".claude/settings.local.json",
      ".symbiopowers/backups/",
    ];

    const result = removeGitignoreBlock(consumerRoot, manifest);
    expect(result.removed).toBe(true);

    const after = readFileSync(gi, "utf8");
    expect(after).not.toContain(marker);
    expect(after).toContain("node_modules/");
    expect(after).toContain("other-user-entry/");
  });

  it("aborts removal when a block line was modified", () => {
    const gi = join(consumerRoot, ".gitignore");
    writeFileSync(
      gi,
      `${marker}\nplugins/symbiopowers/\n# user added this comment\n.claude/settings.local.json\n.symbiopowers/backups/\n`,
    );

    const manifest = createEmptyManifest([]);
    manifest.gitignoreBlock.marker = marker;
    manifest.gitignoreBlock.lines = [
      "plugins/symbiopowers/",
      ".claude/settings.local.json",
      ".symbiopowers/backups/",
    ];

    const result = removeGitignoreBlock(consumerRoot, manifest);
    expect(result.removed).toBe(false);
    expect(result.reason).toMatch(/modified/i);

    const after = readFileSync(gi, "utf8");
    expect(after).toContain(marker); // unchanged
    expect(after).toContain("# user added this comment");
  });

  it("no-ops when the marker is missing (user removed it)", () => {
    const gi = join(consumerRoot, ".gitignore");
    writeFileSync(gi, "node_modules/\nother/\n");
    const manifest = createEmptyManifest([]);
    manifest.gitignoreBlock.marker = marker;
    manifest.gitignoreBlock.lines = ["plugins/symbiopowers/"];
    const result = removeGitignoreBlock(consumerRoot, manifest);
    expect(result.removed).toBe(false);
    expect(result.reason).toMatch(/marker/i);
  });
});
