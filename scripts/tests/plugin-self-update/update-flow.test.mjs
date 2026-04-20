import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { writeFileSync, mkdirSync, rmSync, existsSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { execSync, execFileSync } from "node:child_process";
import { makeScratchRepo, setupGhMock } from "./fixtures/make-scratch-repo.mjs";
import { runPreflight } from "../../../hooks/lib/update-flow.mjs";

/** Make a minimal PATH dir that has only `git` (by symlinking the real
 *  git binary) and lacks `gh` entirely. */
function makePathWithGitButNoGh(root) {
  const dir = join(root, "path-git-only");
  mkdirSync(dir);
  const gitPath = execFileSync("which", ["git"]).toString().trim();
  symlinkSync(gitPath, join(dir, "git"));
  return dir;
}

let fixture;

beforeEach(() => {
  fixture = makeScratchRepo();
});

afterEach(() => {
  fixture.teardown();
  vi.unstubAllEnvs();
});

function setupGoodEnv() {
  const { binDir } = setupGhMock(fixture.root, {
    "auth status": { exit: 0 },
  });
  vi.stubEnv("PATH", `${binDir}:${process.env.PATH}`);
}

describe("runPreflight", () => {
  it("passes when gh is available + authed, origin is github.com, version.json tracked, baseline resolvable", () => {
    setupGoodEnv();
    // Make origin look like github.com for the test (rewrite url).
    execSync(`git remote set-url origin https://github.com/fake/consumer.git`, {
      cwd: fixture.consumerRoot,
    });
    const result = runPreflight({
      consumerRoot: fixture.consumerRoot,
      pluginRoot: fixture.pluginClone,
    });
    expect(result.ok).toBe(true);
    expect(result.baseline).toBe("main");
  });

  it("fails when origin is missing", () => {
    setupGoodEnv();
    execSync(`git remote remove origin`, { cwd: fixture.consumerRoot });
    const result = runPreflight({
      consumerRoot: fixture.consumerRoot,
      pluginRoot: fixture.pluginClone,
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("no-origin");
  });

  it("fails when origin is not github.com", () => {
    setupGoodEnv();
    execSync(`git remote set-url origin https://gitlab.com/fake/consumer.git`, {
      cwd: fixture.consumerRoot,
    });
    const result = runPreflight({
      consumerRoot: fixture.consumerRoot,
      pluginRoot: fixture.pluginClone,
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("non-github-origin");
  });

  it("fails when gh CLI is missing", () => {
    // Setup: rewrite origin first (needs real git on PATH), THEN strip gh.
    execSync(`git remote set-url origin https://github.com/fake/consumer.git`, {
      cwd: fixture.consumerRoot,
    });
    const gitOnlyPath = makePathWithGitButNoGh(fixture.root);
    vi.stubEnv("PATH", gitOnlyPath);
    const result = runPreflight({
      consumerRoot: fixture.consumerRoot,
      pluginRoot: fixture.pluginClone,
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("no-gh");
  });

  it("fails when gh is present but not authenticated", () => {
    const { binDir } = setupGhMock(fixture.root, {
      "auth status": { exit: 1, stderr: "You are not logged into any GitHub hosts.\n" },
    });
    vi.stubEnv("PATH", `${binDir}:${process.env.PATH}`);
    execSync(`git remote set-url origin https://github.com/fake/consumer.git`, {
      cwd: fixture.consumerRoot,
    });
    const result = runPreflight({
      consumerRoot: fixture.consumerRoot,
      pluginRoot: fixture.pluginClone,
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("gh-not-authed");
  });

  it("fails when version.json is missing", () => {
    setupGoodEnv();
    execSync(`git remote set-url origin https://github.com/fake/consumer.git`, {
      cwd: fixture.consumerRoot,
    });
    rmSync(join(fixture.consumerRoot, ".symbiopowers", "version.json"));
    const result = runPreflight({
      consumerRoot: fixture.consumerRoot,
      pluginRoot: fixture.pluginClone,
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("marker-missing");
  });

  it("fails when version.json is gitignored (user untracked + ignored)", () => {
    setupGoodEnv();
    execSync(`git remote set-url origin https://github.com/fake/consumer.git`, {
      cwd: fixture.consumerRoot,
    });
    // Simulate the user manually untracking the marker + adding gitignore.
    writeFileSync(join(fixture.consumerRoot, ".gitignore"), ".symbiopowers/\n");
    execSync(`git rm --cached -q .symbiopowers/version.json`, {
      cwd: fixture.consumerRoot,
    });
    const result = runPreflight({
      consumerRoot: fixture.consumerRoot,
      pluginRoot: fixture.pluginClone,
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("marker-gitignored");
  });
});
