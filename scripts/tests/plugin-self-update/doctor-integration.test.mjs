// Integration test: the CLI refuses to install when a required tool (gh)
// is not on PATH. Accomplished by running the CLI with PATH stubbed to
// a dir containing only git (so the git-repo check still passes).

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync, execSync, spawnSync } from "node:child_process";

const CLI = resolve(new URL(import.meta.url).pathname, "../../../../bin/cli.mjs");

let sandbox;
let consumerRoot;

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "symbio-doc-"));
  consumerRoot = join(sandbox, "consumer");
  mkdirSync(consumerRoot);
  execSync("git init -q -b main", { cwd: consumerRoot });
  execFileSync(
    "git",
    ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "init"],
    { cwd: consumerRoot },
  );
});

afterEach(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

function makeGitOnlyPath() {
  const dir = join(sandbox, "path-git-only");
  mkdirSync(dir);
  const gitPath = execFileSync("which", ["git"]).toString().trim();
  symlinkSync(gitPath, join(dir, "git"));
  // Also node, because the CLI itself runs via node and may spawn children
  // that look it up (e.g. npx). Actually /usr/bin/env is what matters for
  // shebangs, but execFileSync in Node uses process.env.PATH at spawn time.
  // We only strip gh, claude, etc. — keep git + the existing node dir.
  const nodePath = execFileSync("which", ["node"]).toString().trim();
  symlinkSync(nodePath, join(dir, "node"));
  return dir;
}

describe("doctor — required tool missing", () => {
  it.skipIf(process.platform === "win32")(
    "aborts with exit 1 and a user-readable message when gh is not on PATH",
    () => {
      const gitOnlyPath = makeGitOnlyPath();
      const result = spawnSync("node", [CLI, "install"], {
        cwd: consumerRoot,
        env: {
          ...process.env,
          PATH: gitOnlyPath,
          // Bypass any interactive prompts the CLI might still reach (we
          // don't expect it to, since doctor runs before the checkbox).
          SYMBIO_PRESELECTED_PLATFORMS: "claude-code",
          SYMBIO_SKIP_COMMIT: "1",
          SYMBIO_SKIP_PROJECT_INIT: "1",
        },
        encoding: "utf8",
      });
      expect(result.status).toBe(1);
      const combined = (result.stdout || "") + (result.stderr || "");
      expect(combined).toMatch(/Installation aborted/i);
      expect(combined).toMatch(/\bgh\b/);
      expect(combined).toMatch(/Install:/i);
    },
  );
});
