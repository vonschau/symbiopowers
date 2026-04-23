import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  symlinkSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { execFileSync, execSync } from "node:child_process";
import {
  makeScratchRepo,
  publishUpstreamRelease,
  setupGhMock,
  readGhLog,
} from "./fixtures/make-scratch-repo.mjs";
import { main as checkUpdateMain } from "../../../hooks/check-update.mjs";

let fixture;

beforeEach(() => {
  fixture = makeScratchRepo();
});

afterEach(() => {
  fixture.teardown();
  vi.unstubAllEnvs();
});

function mockedFetch(response) {
  return async (url) => ({
    ok: true,
    status: 200,
    async json() {
      return response;
    },
  });
}

function setupGoodGh() {
  const gh = setupGhMock(fixture.root, {
    "auth status": { exit: 0 },
    "pr list": { exit: 0, stdout: "[]\n" },
    "pr create": { exit: 0, stdout: "https://github.com/fake/consumer/pull/1\n" },
  });
  vi.stubEnv("PATH", `${gh.binDir}:${process.env.PATH}`);
  return gh;
}

function rewriteConsumerOriginToGitHub() {
  execSync(`git remote set-url origin https://github.com/fake/consumer.git`, {
    cwd: fixture.consumerRoot,
  });
  // Redirect the fake github URL to the local bare repo so git fetch/push
  // actually reach the fixture origin.
  execFileSync(
    "git",
    [
      "-C", fixture.consumerRoot,
      "config", "--local",
      "url." + fixture.consumerOrigin + ".insteadOf",
      "https://github.com/fake/consumer.git",
    ],
  );
}

describe("check-update main — shape #1 happy path", () => {
  it("updates plugin, writes marker, commits, pushes, opens PR, queues notification", async () => {
    const newSha = publishUpstreamRelease(fixture, "1.12.0");
    rewriteConsumerOriginToGitHub();
    const gh = setupGoodGh();

    const result = await checkUpdateMain({
      pluginRoot: fixture.pluginClone,
      fetchImpl: mockedFetch({
        tag_name: "v1.12.0",
        target_commitish: newSha,
        body: "release notes",
        html_url: "https://github.com/SYMBIO/symbiopowers/releases/tag/v1.12.0",
      }),
      now: () => Date.parse("2026-05-01T00:00:00Z"),
    });

    expect(result.outcome).toBe("updated");
    expect(result.installedVersion).toBe("1.11.1");
    expect(result.latestVersion).toBe("1.12.0");

    // Plugin clone is now on the new tag.
    const head = execFileSync("git", ["-C", fixture.pluginClone, "describe", "--tags"])
      .toString().trim();
    expect(head).toBe("v1.12.0");

    // A PR-create call was recorded.
    const ghLog = readGhLog(gh.logFile);
    expect(ghLog.some((e) => e.args.join(" ").startsWith("pr create"))).toBe(true);

    // State file updated.
    const state = JSON.parse(
      readFileSync(join(fixture.pluginClone, ".state", "last-check.json"), "utf8"),
    );
    expect(state.lastKnownLatest).toBe("1.12.0");
    expect(state.lastInstallShape).toBe("local-clone");

    // Notification queued.
    expect(
      existsSync(join(fixture.pluginClone, ".state", "update-notification.txt")),
    ).toBe(true);

    // Worktree cleaned up.
    expect(
      existsSync(join(fixture.consumerRoot, ".git", "symbiopowers-worktree")),
    ).toBe(false);
    const worktrees = execFileSync("git", ["worktree", "list", "--porcelain"], {
      cwd: fixture.consumerRoot,
    }).toString();
    expect(worktrees).not.toContain(join(fixture.consumerRoot, ".git", "symbiopowers-worktree"));
  });

  it("exits within-cadence on the second run inside 7 days", async () => {
    publishUpstreamRelease(fixture, "1.12.0");
    rewriteConsumerOriginToGitHub();
    setupGoodGh();

    let fetchCalls = 0;
    const fetchImpl = async (url) => {
      fetchCalls++;
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            tag_name: "v1.12.0",
            target_commitish: "sha",
            body: "",
            html_url: "",
          };
        },
      };
    };

    const t1 = Date.parse("2026-05-01T00:00:00Z");
    await checkUpdateMain({
      pluginRoot: fixture.pluginClone,
      fetchImpl,
      now: () => t1,
    });
    // Second run 3 days later — must NOT call fetch.
    const t2 = t1 + 3 * 24 * 60 * 60 * 1000;
    const result = await checkUpdateMain({
      pluginRoot: fixture.pluginClone,
      fetchImpl,
      now: () => t2,
    });
    expect(result.outcome).toBe("within-cadence");
    expect(fetchCalls).toBe(1);
  });
});

describe("check-update main — up-to-date short circuit", () => {
  it("skips update when latest tag equals installed version", async () => {
    // Do NOT publish a newer release. upstream is still at 1.11.1.
    rewriteConsumerOriginToGitHub();
    setupGoodGh();

    const result = await checkUpdateMain({
      pluginRoot: fixture.pluginClone,
      fetchImpl: mockedFetch({
        tag_name: "v1.11.1",
        target_commitish: "sha",
        body: "",
        html_url: "",
      }),
      now: () => Date.parse("2026-05-01T00:00:00Z"),
    });
    expect(result.outcome).toBe("up-to-date");
  });
});

describe("check-update main — marketplace-cache notify-only", () => {
  it("queues a notification without touching any consumer project", async () => {
    // Build a synthetic marketplace cache path inside fixture.root.
    const fakeHome = fixture.root;
    const cacheClone = join(
      fakeHome, ".claude", "plugins", "cache",
      "symbiopowers-marketplace", "symbiopowers", "1.11.1",
    );
    mkdirSync(cacheClone, { recursive: true });
    writeFileSync(
      join(cacheClone, "package.json"),
      JSON.stringify({ name: "symbiopowers", version: "1.11.1" }),
    );

    // Pass homeDir override through env by monkey-patching HOME.
    vi.stubEnv("HOME", fakeHome);

    const result = await checkUpdateMain({
      pluginRoot: cacheClone,
      fetchImpl: mockedFetch({
        tag_name: "v1.12.0",
        target_commitish: "sha",
        body: "",
        html_url: "",
      }),
      now: () => Date.parse("2026-05-01T00:00:00Z"),
    });
    expect(result.outcome).toBe("notified");
  });
});

describe("check-update main — graduated back-off on network failure", () => {
  it("sets lastCheckedAt = now - 6 days so next call retries in 24h", async () => {
    rewriteConsumerOriginToGitHub();
    setupGoodGh();

    const nowTs = Date.parse("2026-05-01T00:00:00Z");
    const fetchImpl = async () => {
      throw Object.assign(new Error("ENETUNREACH"), { code: "NETWORK" });
    };

    const result = await checkUpdateMain({
      pluginRoot: fixture.pluginClone,
      fetchImpl,
      now: () => nowTs,
    });
    expect(result.outcome).toBe("network-error");

    const state = JSON.parse(
      readFileSync(join(fixture.pluginClone, ".state", "last-check.json"), "utf8"),
    );
    const stamped = Date.parse(state.lastCheckedAt);
    // Should be exactly 6 days before nowTs.
    const expected = nowTs - 6 * 24 * 60 * 60 * 1000;
    expect(Math.abs(stamped - expected)).toBeLessThan(1000);
  });
});

describe("check-update main — concurrency via lockfile", () => {
  it("only one of two concurrent runs performs the update", async () => {
    publishUpstreamRelease(fixture, "1.12.0");
    rewriteConsumerOriginToGitHub();
    setupGoodGh();

    const fetchImpl = mockedFetch({
      tag_name: "v1.12.0",
      target_commitish: "sha",
      body: "",
      html_url: "",
    });
    const nowTs = Date.parse("2026-05-01T00:00:00Z");

    const [a, b] = await Promise.all([
      checkUpdateMain({ pluginRoot: fixture.pluginClone, fetchImpl, now: () => nowTs }),
      checkUpdateMain({ pluginRoot: fixture.pluginClone, fetchImpl, now: () => nowTs }),
    ]);
    const outcomes = [a.outcome, b.outcome];
    expect(outcomes.sort()).toEqual(["locked", "updated"]);
  });
});
