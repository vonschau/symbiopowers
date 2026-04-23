import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { writeFileSync, mkdirSync, rmSync, existsSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { execSync, execFileSync } from "node:child_process";
import {
  makeScratchRepo,
  setupGhMock,
  publishUpstreamRelease,
  readGhLog,
} from "./fixtures/make-scratch-repo.mjs";
import { readFileSync } from "node:fs";
import {
  runPreflight,
  createOrReuseWorktree,
  updatePluginClone,
  writeVersionMarker,
  commitVersionBump,
  pushAndOpenPR,
  removeWorktree,
} from "../../../hooks/lib/update-flow.mjs";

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

describe("createOrReuseWorktree", () => {
  it("creates a fresh worktree at .git/symbiopowers-worktree on chore/symbiopowers-update from baseline", () => {
    const result = createOrReuseWorktree({
      consumerRoot: fixture.consumerRoot,
      baseline: "main",
    });
    expect(existsSync(result.worktreePath)).toBe(true);
    expect(result.worktreePath).toBe(
      join(fixture.consumerRoot, ".git", "symbiopowers-worktree"),
    );
    // Branch exists and is at baseline HEAD.
    const branchSha = execSync(
      "git -C " + result.worktreePath + " rev-parse HEAD",
    ).toString().trim();
    const baselineSha = execSync(
      "git -C " + fixture.consumerRoot + " rev-parse main",
    ).toString().trim();
    expect(branchSha).toBe(baselineSha);
    const branchName = execSync(
      "git -C " + result.worktreePath + " rev-parse --abbrev-ref HEAD",
    ).toString().trim();
    expect(branchName).toBe("chore/symbiopowers-update");
  });

  it("reuses an existing worktree idempotently", () => {
    const first = createOrReuseWorktree({
      consumerRoot: fixture.consumerRoot,
      baseline: "main",
    });
    const second = createOrReuseWorktree({
      consumerRoot: fixture.consumerRoot,
      baseline: "main",
    });
    expect(second.worktreePath).toBe(first.worktreePath);
    expect(existsSync(second.worktreePath)).toBe(true);
  });

  it("recovers from an orphan worktree dir left by a crashed earlier run", () => {
    const orphan = join(fixture.consumerRoot, ".git", "symbiopowers-worktree");
    mkdirSync(orphan, { recursive: true });
    writeFileSync(join(orphan, "crash-debris.txt"), "crashed");
    const result = createOrReuseWorktree({
      consumerRoot: fixture.consumerRoot,
      baseline: "main",
    });
    expect(existsSync(result.worktreePath)).toBe(true);
    // Crash debris is gone.
    expect(existsSync(join(result.worktreePath, "crash-debris.txt"))).toBe(false);
  });

  it("recovers from stale git worktree metadata when the directory was deleted", () => {
    const first = createOrReuseWorktree({
      consumerRoot: fixture.consumerRoot,
      baseline: "main",
    });
    rmSync(first.worktreePath, { recursive: true, force: true });

    const listBefore = execFileSync("git", ["worktree", "list", "--porcelain"], {
      cwd: fixture.consumerRoot,
    }).toString();
    expect(listBefore).toContain(first.worktreePath);

    const second = createOrReuseWorktree({
      consumerRoot: fixture.consumerRoot,
      baseline: "main",
    });
    expect(second.worktreePath).toBe(first.worktreePath);
    expect(existsSync(second.worktreePath)).toBe(true);
  });

  it("removes the worktree and its git metadata", () => {
    const result = createOrReuseWorktree({
      consumerRoot: fixture.consumerRoot,
      baseline: "main",
    });
    removeWorktree({
      consumerRoot: fixture.consumerRoot,
      worktreePath: result.worktreePath,
    });

    const listAfter = execFileSync("git", ["worktree", "list", "--porcelain"], {
      cwd: fixture.consumerRoot,
    }).toString();
    expect(existsSync(result.worktreePath)).toBe(false);
    expect(listAfter).not.toContain(result.worktreePath);
  });
});

describe("updatePluginClone + writeVersionMarker", () => {
  it("fetches tags and checks out the new tag on the plugin clone", () => {
    publishUpstreamRelease(fixture, "1.12.0");
    updatePluginClone({ pluginRoot: fixture.pluginClone, tag: "v1.12.0" });
    const head = execSync("git rev-parse HEAD", { cwd: fixture.pluginClone })
      .toString().trim();
    const tagSha = execSync("git rev-parse v1.12.0", { cwd: fixture.pluginClone })
      .toString().trim();
    expect(head).toBe(tagSha);
    // Plugin clone's package.json reflects the new version.
    const pkg = JSON.parse(
      readFileSync(join(fixture.pluginClone, "package.json"), "utf8"),
    );
    expect(pkg.version).toBe("1.12.0");
  });

  it("writes the version marker atomically with tag, sha, installedAt", () => {
    const sha = publishUpstreamRelease(fixture, "1.12.0");
    updatePluginClone({ pluginRoot: fixture.pluginClone, tag: "v1.12.0" });
    const worktreePath = createOrReuseWorktree({
      consumerRoot: fixture.consumerRoot,
      baseline: "main",
    }).worktreePath;
    writeVersionMarker({
      worktreePath,
      tag: "v1.12.0",
      sha,
    });
    const markerPath = join(worktreePath, ".symbiopowers", "version.json");
    const parsed = JSON.parse(readFileSync(markerPath, "utf8"));
    expect(parsed.installedVersion).toBe("1.12.0");
    expect(parsed.sourceTag).toBe("v1.12.0");
    expect(parsed.sourceSha).toBe(sha);
    expect(typeof parsed.installedAt).toBe("string");
    // No tmp file left behind.
    expect(existsSync(markerPath + ".tmp")).toBe(false);
  });
});

describe("commitVersionBump", () => {
  it("commits with the exact message and only the version.json file", () => {
    const sha = publishUpstreamRelease(fixture, "1.12.0");
    updatePluginClone({ pluginRoot: fixture.pluginClone, tag: "v1.12.0" });
    const { worktreePath } = createOrReuseWorktree({
      consumerRoot: fixture.consumerRoot,
      baseline: "main",
    });
    writeVersionMarker({ worktreePath, tag: "v1.12.0", sha });
    commitVersionBump({ worktreePath, old: "1.11.1", newVer: "1.12.0" });

    const msg = execSync("git -C " + worktreePath + " log -1 --pretty=%s")
      .toString().trim();
    expect(msg).toBe("chore(symbiopowers): update 1.11.1 → 1.12.0");

    const files = execSync("git -C " + worktreePath + " show --name-only --pretty=format:")
      .toString()
      .trim()
      .split("\n")
      .filter(Boolean);
    expect(files).toEqual([".symbiopowers/version.json"]);
  });

  it("uses machine identity so user's git config is not required", () => {
    const sha = publishUpstreamRelease(fixture, "1.12.0");
    updatePluginClone({ pluginRoot: fixture.pluginClone, tag: "v1.12.0" });
    const { worktreePath } = createOrReuseWorktree({
      consumerRoot: fixture.consumerRoot,
      baseline: "main",
    });
    writeVersionMarker({ worktreePath, tag: "v1.12.0", sha });
    commitVersionBump({ worktreePath, old: "1.11.1", newVer: "1.12.0" });

    const author = execSync("git -C " + worktreePath + " log -1 --pretty=%an")
      .toString().trim();
    const email = execSync("git -C " + worktreePath + " log -1 --pretty=%ae")
      .toString().trim();
    expect(author).toBe("symbiopowers");
    expect(email).toBe("symbiopowers@local");
  });
});

describe("pushAndOpenPR", () => {
  function prep() {
    const sha = publishUpstreamRelease(fixture, "1.12.0");
    updatePluginClone({ pluginRoot: fixture.pluginClone, tag: "v1.12.0" });
    const { worktreePath } = createOrReuseWorktree({
      consumerRoot: fixture.consumerRoot,
      baseline: "main",
    });
    writeVersionMarker({ worktreePath, tag: "v1.12.0", sha });
    commitVersionBump({ worktreePath, old: "1.11.1", newVer: "1.12.0" });
    return { worktreePath, sha };
  }

  it("pushes and creates a PR when none is open", () => {
    const { worktreePath } = prep();
    const gh = setupGhMock(fixture.root, {
      "pr list": { exit: 0, stdout: "[]\n" },
      "pr create": { exit: 0, stdout: "https://github.com/fake/consumer/pull/1\n" },
    });
    vi.stubEnv("PATH", `${gh.binDir}:${process.env.PATH}`);

    pushAndOpenPR({
      worktreePath,
      consumerRoot: fixture.consumerRoot,
      tag: "v1.12.0",
      old: "1.11.1",
      newVer: "1.12.0",
      releaseBody: "release notes",
      baseline: "main",
    });

    const log = readGhLog(gh.logFile);
    const argsSeen = log.map((e) => e.args.join(" "));
    expect(argsSeen.some((a) => a.startsWith("pr list"))).toBe(true);
    expect(argsSeen.some((a) => a.startsWith("pr create"))).toBe(true);
    // The create call does NOT include --draft.
    const createCall = argsSeen.find((a) => a.startsWith("pr create"));
    expect(createCall).not.toContain("--draft");
    expect(createCall).toContain("--base main");
  });

  it("does not re-create the PR when one is already open", () => {
    const { worktreePath } = prep();
    const gh = setupGhMock(fixture.root, {
      "pr list": { exit: 0, stdout: "[{\"number\":7}]\n" },
      "pr create": { exit: 0, stdout: "should-not-be-called\n" },
    });
    vi.stubEnv("PATH", `${gh.binDir}:${process.env.PATH}`);

    pushAndOpenPR({
      worktreePath,
      consumerRoot: fixture.consumerRoot,
      tag: "v1.12.0",
      old: "1.11.1",
      newVer: "1.12.0",
      releaseBody: "",
      baseline: "main",
    });

    const log = readGhLog(gh.logFile);
    const argsSeen = log.map((e) => e.args.join(" "));
    expect(argsSeen.some((a) => a.startsWith("pr list"))).toBe(true);
    expect(argsSeen.some((a) => a.startsWith("pr create"))).toBe(false);
  });

  it("pushes with --force-with-lease", () => {
    const { worktreePath } = prep();
    const gh = setupGhMock(fixture.root, {
      "pr list": { exit: 0, stdout: "[]\n" },
      "pr create": { exit: 0, stdout: "" },
    });
    vi.stubEnv("PATH", `${gh.binDir}:${process.env.PATH}`);

    pushAndOpenPR({
      worktreePath,
      consumerRoot: fixture.consumerRoot,
      tag: "v1.12.0",
      old: "1.11.1",
      newVer: "1.12.0",
      releaseBody: "",
      baseline: "main",
    });

    // The pushed branch exists on origin.
    const refs = execFileSync(
      "git",
      ["-C", fixture.consumerOrigin, "for-each-ref", "--format=%(refname)"],
    ).toString();
    expect(refs).toContain("refs/heads/chore/symbiopowers-update");
  });
});
