import { describe, it, expect } from "vitest";
import { join } from "node:path";
import { homedir } from "node:os";
import {
  resolveStateDir,
  resolveWorktreeDir,
  resolveVersionMarkerPath,
  resolveManifestPath,
} from "../../../hooks/lib/paths.mjs";

describe("resolveStateDir", () => {
  it("returns <canonicalPluginRoot>/.state for local-clone", () => {
    const shape = {
      kind: "local-clone",
      canonicalPluginRoot: "/abs/consumer/plugins/symbiopowers",
      consumerRoot: "/abs/consumer",
    };
    expect(resolveStateDir(shape)).toBe("/abs/consumer/plugins/symbiopowers/.state");
  });

  it("returns <canonicalPluginRoot>/.state for cursor-fallback-clone", () => {
    const shape = {
      kind: "cursor-fallback-clone",
      canonicalPluginRoot: "/abs/consumer/.cursor/plugins/symbiopowers",
      consumerRoot: "/abs/consumer",
    };
    expect(resolveStateDir(shape)).toBe("/abs/consumer/.cursor/plugins/symbiopowers/.state");
  });

  it("returns per-user ~/.claude/plugins/symbiopowers-state for marketplace-cache", () => {
    const shape = { kind: "marketplace-cache", canonicalPluginRoot: "/x", consumerRoot: null };
    expect(resolveStateDir(shape)).toBe(join(homedir(), ".claude", "plugins", "symbiopowers-state"));
  });

  it("returns per-user fallback for unknown shape", () => {
    const shape = { kind: "unknown", canonicalPluginRoot: "/x", consumerRoot: null };
    expect(resolveStateDir(shape)).toBe(join(homedir(), ".claude", "plugins", "symbiopowers-state"));
  });
});

describe("resolveWorktreeDir", () => {
  it("returns <consumerRoot>/.git/symbiopowers-worktree", () => {
    expect(resolveWorktreeDir("/abs/consumer")).toBe("/abs/consumer/.git/symbiopowers-worktree");
  });
});

describe("resolveVersionMarkerPath", () => {
  it("returns <consumerRoot>/.symbiopowers/version.json", () => {
    expect(resolveVersionMarkerPath("/abs/consumer")).toBe("/abs/consumer/.symbiopowers/version.json");
  });
});

describe("resolveManifestPath", () => {
  it("returns <consumerRoot>/.symbiopowers/installed-files.json", () => {
    expect(resolveManifestPath("/abs/consumer")).toBe("/abs/consumer/.symbiopowers/installed-files.json");
  });
});
