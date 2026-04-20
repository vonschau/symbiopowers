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
import { execSync } from "node:child_process";
import {
  writeVersionMarkerFromClone,
  createEmptyManifest,
  writeInstalledFilesManifest,
  runGitignorePreflight,
} from "../../../bin/lib/installer.mjs";

let root, consumerRoot, pluginClone;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "symbio-inst-"));
  consumerRoot = join(root, "consumer");
  mkdirSync(consumerRoot);
  execSync(`git init -q -b main`, { cwd: consumerRoot });
  execSync(`git -c user.email=t@t -c user.name=t commit -q --allow-empty -m init`, { cwd: consumerRoot });

  pluginClone = join(root, "plugin");
  mkdirSync(pluginClone);
  execSync(`git init -q -b main`, { cwd: pluginClone });
  writeFileSync(
    join(pluginClone, "package.json"),
    JSON.stringify({ name: "symbiopowers", version: "1.11.1" }),
  );
  execSync(`git -c user.email=t@t -c user.name=t add .`, { cwd: pluginClone });
  execSync(`git -c user.email=t@t -c user.name=t commit -q -m initial`, { cwd: pluginClone });
  execSync(`git tag v1.11.1`, { cwd: pluginClone });
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("writeVersionMarkerFromClone", () => {
  it("writes version.json with tag + sha from the clone's HEAD when HEAD is on a tag", () => {
    writeVersionMarkerFromClone(consumerRoot, pluginClone);
    const marker = JSON.parse(
      readFileSync(join(consumerRoot, ".symbiopowers", "version.json"), "utf8"),
    );
    expect(marker.installedVersion).toBe("1.11.1");
    expect(marker.sourceTag).toBe("v1.11.1");
    expect(marker.sourceSha).toMatch(/^[0-9a-f]{40}$/);
    expect(typeof marker.installedAt).toBe("string");
  });

  it("writes sourceTag: null when HEAD is not exactly on a tag", () => {
    // Add a commit after the tag so describe --exact-match fails.
    writeFileSync(join(pluginClone, "bump.txt"), "x");
    execSync(`git -c user.email=t@t -c user.name=t add .`, { cwd: pluginClone });
    execSync(`git -c user.email=t@t -c user.name=t commit -q -m bump`, { cwd: pluginClone });
    // Also bump package.json so fallback reads the new version.
    writeFileSync(
      join(pluginClone, "package.json"),
      JSON.stringify({ name: "symbiopowers", version: "1.12.0-dev" }),
    );
    execSync(`git -c user.email=t@t -c user.name=t add .`, { cwd: pluginClone });
    execSync(`git -c user.email=t@t -c user.name=t commit -q -m bump2`, { cwd: pluginClone });

    writeVersionMarkerFromClone(consumerRoot, pluginClone);
    const marker = JSON.parse(
      readFileSync(join(consumerRoot, ".symbiopowers", "version.json"), "utf8"),
    );
    expect(marker.sourceTag).toBeNull();
    expect(marker.sourceSha).toMatch(/^[0-9a-f]{40}$/);
    expect(marker.installedVersion).toBe("1.12.0-dev");
  });
});

describe("createEmptyManifest + writeInstalledFilesManifest", () => {
  it("writes a valid empty manifest at .symbiopowers/installed-files.json", () => {
    const manifest = createEmptyManifest(["claude-code"]);
    writeInstalledFilesManifest(consumerRoot, manifest);
    const parsed = JSON.parse(
      readFileSync(join(consumerRoot, ".symbiopowers", "installed-files.json"), "utf8"),
    );
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.platforms).toEqual(["claude-code"]);
    expect(parsed.filesCreated).toEqual([]);
    expect(parsed.jsonKeysWritten).toEqual([]);
    expect(parsed.filesReplaced).toEqual([]);
    expect(parsed.geminiExtension).toBe(false);
  });

  it("persists mutations pushed to the manifest object", () => {
    const manifest = createEmptyManifest(["claude-code", "cursor"]);
    manifest.filesCreated.push("plugins/symbiopowers");
    manifest.jsonKeysWritten.push({
      file: ".claude/settings.local.json",
      path: "extraKnownMarketplaces.symbiopowers-marketplace",
    });
    manifest.gitignoreBlock.marker = "# symbiopowers";
    manifest.gitignoreBlock.lines = ["plugins/symbiopowers/"];
    writeInstalledFilesManifest(consumerRoot, manifest);

    const parsed = JSON.parse(
      readFileSync(join(consumerRoot, ".symbiopowers", "installed-files.json"), "utf8"),
    );
    expect(parsed.filesCreated).toContain("plugins/symbiopowers");
    expect(parsed.jsonKeysWritten).toHaveLength(1);
    expect(parsed.gitignoreBlock.marker).toBe("# symbiopowers");
  });
});

describe("runGitignorePreflight", () => {
  it("returns ok when .symbiopowers/ is not gitignored", () => {
    expect(runGitignorePreflight(consumerRoot).ok).toBe(true);
  });

  it("returns a failure with remediation when .symbiopowers/ is excluded", () => {
    writeFileSync(join(consumerRoot, ".gitignore"), ".symbiopowers/\n");
    const r = runGitignorePreflight(consumerRoot);
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/\.symbiopowers/);
    expect(r.message).toMatch(/gitignore/i);
  });
});
