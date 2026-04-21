// AC9 (part 1) — hooks/evaluate-skills retained on disk but marked
// deprecated so anyone reading the file understands it is no longer wired
// and knows where to find the rollback pin.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const REPO_ROOT = resolve(new URL(import.meta.url).pathname, "../../../../");
const EVALUATE_SKILLS = resolve(REPO_ROOT, "hooks/evaluate-skills");

describe("AC9 — evaluate-skills carries a deprecation comment", () => {
  it("first 10 lines contain DEPRECATED, triage-hook-redesign, and v1.13.2", () => {
    const head = readFileSync(EVALUATE_SKILLS, "utf8")
      .split("\n")
      .slice(0, 10)
      .join("\n");
    expect(head).toMatch(/DEPRECATED/);
    expect(head).toMatch(/triage-hook-redesign/);
    expect(head).toMatch(/v1\.13\.2/);
  });
});
