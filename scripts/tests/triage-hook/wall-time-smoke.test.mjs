// AC11 — wall-time smoke signal (informational, non-binding, opt-in).
//
// Compares `time claude -p "say ok"` median wall-clock between v1.13.2
// (pre-change baseline) and the current HEAD. Logs a line with both
// medians and the delta; does NOT fail the suite even if the new median
// is slower. Wall-clock is explicitly non-binding per the spec — API
// and network variance are uncontrollable.
//
// OPT-IN ONLY — SYMBIO_RUN_WALLTIME_SMOKE=1 + claude CLI. The previously-
// discussed CI skip guard is dead code (this repo has no CI today; no
// .github/ directory present), so the env var is the sole control.

import { describe, it, expect } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

function whichClaude() {
  try {
    return execFileSync("which", ["claude"], { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return null;
  }
}

const enabled = process.env.SYMBIO_RUN_WALLTIME_SMOKE === "1" && whichClaude() !== null;

describe.skipIf(!enabled)("AC11 — wall-time smoke (opt-in)", () => {
  function timeOne(cwd) {
    const start = Date.now();
    spawnSync(
      "claude",
      ["-p", "say ok", "--dangerously-skip-permissions"],
      { cwd, stdio: ["ignore", "pipe", "pipe"], timeout: 60_000 },
    );
    return Date.now() - start;
  }

  function median(arr) {
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  }

  it("median latency on HEAD and on v1.13.2 is measured and reported", () => {
    // Create worktree for v1.13.2 baseline.
    const worktree = mkdtempSync(join(tmpdir(), "symbio-baseline-"));
    try {
      execFileSync("git", ["worktree", "add", "--detach", worktree, "v1.13.2"], {
        stdio: ["ignore", "pipe", "pipe"],
      });

      const baselineRuns = [];
      const headRuns = [];
      const repoRoot = execFileSync("git", ["rev-parse", "--show-toplevel"])
        .toString().trim();

      for (let i = 0; i < 5; i++) baselineRuns.push(timeOne(worktree));
      for (let i = 0; i < 5; i++) headRuns.push(timeOne(repoRoot));

      const baselineMs = median(baselineRuns);
      const headMs = median(headRuns);
      const deltaMs = baselineMs - headMs;

      // Informational log — visible when the test runs
      // eslint-disable-next-line no-console
      console.log(
        `\n  [AC11 smoke] baseline v1.13.2 median = ${baselineMs} ms, ` +
        `HEAD median = ${headMs} ms, ` +
        `delta = ${deltaMs} ms${deltaMs >= 2000 ? " ✓" : " (below 2s target, non-binding)"}`,
      );

      // Non-binding: always pass.
      expect(typeof deltaMs).toBe("number");
    } finally {
      try {
        execFileSync("git", ["worktree", "remove", "--force", worktree], {
          stdio: ["ignore", "pipe", "pipe"],
        });
      } catch {}
      rmSync(worktree, { recursive: true, force: true });
    }
  }, 10 * 60_000);
});
