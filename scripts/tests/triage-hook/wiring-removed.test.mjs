// AC3 + AC9 (part 2) — UserPromptSubmit / beforeSubmitPrompt wiring is
// removed from all three platform config files. The wiring keys use
// DIFFERENT schemes:
//   settings.json         → hooks.UserPromptSubmit (Claude Code)
//   hooks/hooks-codex.json → hooks.UserPromptSubmit (Codex)
//   hooks/hooks-cursor.json → hooks.beforeSubmitPrompt (Cursor)
// All three files must remain valid JSON after the edit.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const REPO_ROOT = resolve(new URL(import.meta.url).pathname, "../../../../");

function parse(relPath) {
  const raw = readFileSync(resolve(REPO_ROOT, relPath), "utf8");
  return JSON.parse(raw);
}

describe("AC3 + AC9 — prompt-submit wiring removed", () => {
  it("settings.json has no hooks.UserPromptSubmit", () => {
    const j = parse("settings.json");
    expect(j?.hooks?.UserPromptSubmit).toBeUndefined();
  });

  it("hooks/hooks-codex.json has no hooks.UserPromptSubmit", () => {
    const j = parse("hooks/hooks-codex.json");
    expect(j?.hooks?.UserPromptSubmit).toBeUndefined();
  });

  it("hooks/hooks-cursor.json has no hooks.beforeSubmitPrompt", () => {
    const j = parse("hooks/hooks-cursor.json");
    expect(j?.hooks?.beforeSubmitPrompt).toBeUndefined();
  });

  it("settings.json preserves SessionStart + PreToolUse blocks", () => {
    const j = parse("settings.json");
    expect(j?.hooks?.SessionStart).toBeTruthy();
    expect(j?.hooks?.PreToolUse).toBeTruthy();
  });

  it("hooks/hooks-cursor.json preserves sessionStart + preToolUse blocks", () => {
    const j = parse("hooks/hooks-cursor.json");
    expect(j?.hooks?.sessionStart).toBeTruthy();
    expect(j?.hooks?.preToolUse).toBeTruthy();
  });

  it("hooks/hooks-codex.json preserves SessionStart + PreToolUse blocks", () => {
    const j = parse("hooks/hooks-codex.json");
    expect(j?.hooks?.SessionStart).toBeTruthy();
    expect(j?.hooks?.PreToolUse).toBeTruthy();
  });
});
