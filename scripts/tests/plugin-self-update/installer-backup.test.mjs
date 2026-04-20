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
  backupBeforeReplace,
  createEmptyManifest,
} from "../../../bin/lib/installer.mjs";

let consumerRoot;

beforeEach(() => {
  consumerRoot = mkdtempSync(join(tmpdir(), "symbio-backup-"));
});

afterEach(() => {
  rmSync(consumerRoot, { recursive: true, force: true });
});

describe("backupBeforeReplace", () => {
  it("copies an existing non-empty file into .symbiopowers/backups and records the pair", () => {
    const codexDir = join(consumerRoot, ".codex");
    mkdirSync(codexDir);
    writeFileSync(join(codexDir, "hooks.json"), '{"user": "custom hooks"}');
    const manifest = createEmptyManifest(["codex"]);

    const backedUp = backupBeforeReplace(
      consumerRoot,
      join(codexDir, "hooks.json"),
      manifest,
    );
    expect(backedUp).toBe(true);

    const backupPath = join(
      consumerRoot,
      ".symbiopowers",
      "backups",
      "hooks.json.before",
    );
    expect(existsSync(backupPath)).toBe(true);
    expect(readFileSync(backupPath, "utf8")).toBe('{"user": "custom hooks"}');

    expect(manifest.filesReplaced).toEqual([
      {
        file: ".codex/hooks.json",
        backupPath: ".symbiopowers/backups/hooks.json.before",
      },
    ]);
  });

  it("does nothing when the file does not exist", () => {
    const manifest = createEmptyManifest(["codex"]);
    const backedUp = backupBeforeReplace(
      consumerRoot,
      join(consumerRoot, ".codex", "hooks.json"),
      manifest,
    );
    expect(backedUp).toBe(false);
    expect(manifest.filesReplaced).toEqual([]);
  });

  it("does nothing when the file is empty/whitespace", () => {
    const codexDir = join(consumerRoot, ".codex");
    mkdirSync(codexDir);
    writeFileSync(join(codexDir, "hooks.json"), "   \n\t");
    const manifest = createEmptyManifest(["codex"]);
    const backedUp = backupBeforeReplace(
      consumerRoot,
      join(codexDir, "hooks.json"),
      manifest,
    );
    expect(backedUp).toBe(false);
    expect(manifest.filesReplaced).toEqual([]);
  });
});
