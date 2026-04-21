// AC7 — the three entry skills that previously lacked a Phase 0 / Step 0
// block must each now carry one that (a) forces a branch check and (b)
// dispatches the context-loader subagent. brainstorming and debugging
// already have equivalent sections and are out of scope for this check.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const REPO_ROOT = resolve(new URL(import.meta.url).pathname, "../../../../");
const TARGET_SKILLS = [
  "skills/executing-plans/SKILL.md",
  "skills/finishing-a-development-branch/SKILL.md",
  "skills/requesting-code-review/SKILL.md",
];

const PHASE0_HEADER = "## Phase 0: branch + context guard (mandatory)";
const REQUIRED_TOKENS = [
  "git branch --show-current",
  "context-loader",
  "fix/",
  "chore/",
  "feature/",
  "release/",
];

describe("AC7 — Phase 0 block present in every entry skill", () => {
  for (const relPath of TARGET_SKILLS) {
    it(`${relPath} contains the Phase 0 header + required tokens`, () => {
      const content = readFileSync(resolve(REPO_ROOT, relPath), "utf8");
      const headerIdx = content.indexOf(PHASE0_HEADER);
      expect(headerIdx, `missing Phase 0 header in ${relPath}`).toBeGreaterThanOrEqual(0);

      // The block must be a real section: require each token to appear
      // within a reasonable window (2 KB) after the header to prove it's
      // not accidentally elsewhere in the file.
      const blockEnd = Math.min(headerIdx + 2048, content.length);
      const block = content.slice(headerIdx, blockEnd);
      for (const token of REQUIRED_TOKENS) {
        expect(
          block.includes(token),
          `Phase 0 block in ${relPath} is missing token: ${token}`,
        ).toBe(true);
      }
    });
  }
});
