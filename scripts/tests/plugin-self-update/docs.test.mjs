// T25 verification: README.md + CLAUDE.md mention the self-update / uninstall
// additions; package.json landed at the target minor bump; upstream .gitignore
// ignores /.state/.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const REPO_ROOT = resolve(new URL(import.meta.url).pathname, "../../../../");

describe("T25 — docs + gitignore + version bump", () => {
  it("README.md documents auto-update and uninstall", () => {
    const readme = readFileSync(join(REPO_ROOT, "README.md"), "utf8");
    expect(readme).toMatch(/##\s+Auto-update/);
    expect(readme).toMatch(/chore\/symbiopowers-update/);
    expect(readme).toMatch(/##\s+Uninstall/);
    expect(readme).toMatch(/npx\s+github:SYMBIO\/symbiopowers\s+uninstall/);
    expect(readme).toMatch(/Gemini CLI\s*[≥>=]+\s*0\.37/);
    expect(readme).toMatch(/--auto-update/);
  });

  it("CLAUDE.md documents the self-update PR draft-first exception", () => {
    const claudeMd = readFileSync(join(REPO_ROOT, "CLAUDE.md"), "utf8");
    expect(claudeMd).toMatch(/chore\/symbiopowers-update/);
    expect(claudeMd).toMatch(/ready-for-review/);
    expect(claudeMd).toMatch(/exception/i);
  });

  it("upstream plugin .gitignore ignores /.state/", () => {
    const gi = readFileSync(join(REPO_ROOT, ".gitignore"), "utf8");
    expect(gi).toMatch(/^\/?\.state\/?$/m);
  });

  it("package.json is at or after 1.12.0", () => {
    const pkg = JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8"));
    // Allow patch-level bumps (1.12.1, 1.12.2, ...) without updating this assertion.
    expect(pkg.version).toMatch(/^1\.1[2-9]\.\d+$/);
  });
});
