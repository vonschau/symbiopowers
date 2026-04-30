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
  installBootstrapHook,
  createEmptyManifest,
  isSymbioPrepareScript,
} from "../../../bin/lib/installer.mjs";

// Regression for the v1.14.8 → 1.14.9 infinite-recursion bug. When `symbiopowers
// install` runs inside the upstream symbiopowers repo itself, it must NOT
// inject the auto-bootstrap prepare script or write git-hooks. Otherwise every
// `npx github:SYMBIO/symbiopowers install` recurses forever during npm's
// git-dep preparation.
// See docs/solutions/2026-04-30-prepare-script-recursion-loop.md.

let root;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "symbio-self-guard-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("installBootstrapHook — self-guard", () => {
  it("returns skipped-self and writes nothing when target package.json name is 'symbiopowers'", () => {
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ name: "symbiopowers", version: "1.14.9" }),
    );

    const manifest = createEmptyManifest(["claude-code"]);
    const result = installBootstrapHook(root, manifest);

    expect(result).toEqual({ mode: "skipped-self", hooksConfigured: false });
    expect(existsSync(join(root, ".symbiopowers"))).toBe(false);
    expect(existsSync(join(root, ".symbiopowers", "git-hooks"))).toBe(false);
    expect(manifest.filesCreated).toEqual([]);
    expect(manifest.packageJsonPrepare).toBeUndefined();
    expect(manifest.gitConfig?.coreHooksPath).toBeUndefined();

    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    expect(pkg.scripts?.prepare).toBeUndefined();
  });

  it("proceeds with prepare injection when target is a normal consumer", () => {
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ name: "some-consumer-app", version: "0.1.0" }),
    );

    const manifest = createEmptyManifest(["claude-code"]);
    const result = installBootstrapHook(root, manifest);

    expect(result.mode).toBe("prepare");
    expect(existsSync(join(root, ".symbiopowers", "git-hooks"))).toBe(true);
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    expect(isSymbioPrepareScript(pkg.scripts?.prepare)).toBe(true);
  });

  it("falls through to the normal path when package.json is unparseable (no false-positive self-skip)", () => {
    writeFileSync(join(root, "package.json"), "{ this is not json");

    const manifest = createEmptyManifest(["claude-code"]);
    const result = installBootstrapHook(root, manifest);

    // Unparseable pkg → can't compare name; we should NOT short-circuit as
    // skipped-self. The existing prepare-injection path also handles
    // unparseable JSON safely (it skips just the prepare write), so we end
    // up in mode "prepare" with no prepare actually injected.
    expect(result.mode).toBe("prepare");
    expect(existsSync(join(root, ".symbiopowers", "git-hooks"))).toBe(true);
  });
});
