// AC10 — skills/using-symbiopowers/SKILL.md should be a pointer document,
// not an auto-loaded skill registry. Size ≤ 500 B, content lists the 5 entry
// skills by name, and points at skills/ and docs/_index.md.

import { describe, it, expect } from "vitest";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const REPO_ROOT = resolve(new URL(import.meta.url).pathname, "../../../../");
const SKILL_PATH = resolve(REPO_ROOT, "skills/using-symbiopowers/SKILL.md");

describe("AC10 — using-symbiopowers trimmed to a pointer doc", () => {
  it("file size is at most 500 bytes", () => {
    const size = statSync(SKILL_PATH).size;
    expect(size).toBeLessThanOrEqual(500);
  });

  it("content names the 5 entry skills", () => {
    const content = readFileSync(SKILL_PATH, "utf8");
    for (const name of [
      "brainstorming",
      "debugging",
      "executing-plans",
      "finishing-a-development-branch",
      "requesting-code-review",
    ]) {
      expect(content).toContain(name);
    }
  });

  it("points at skills/ and docs/_index.md", () => {
    const content = readFileSync(SKILL_PATH, "utf8");
    expect(content).toMatch(/skills\//);
    expect(content).toContain("docs/_index.md");
  });
});
