// AC10: the self-update hot path must not spawn any LLM/agent CLI. Scope
// is hooks/check-update.mjs and hooks/lib/** only. bin/cli.mjs is
// DELIBERATELY excluded because runProjectInit legitimately spawns
// claude / cursor-agent / codex / gemini — that's part of the installer's
// contract, not the update flow.

import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const REPO_ROOT = resolve(new URL(import.meta.url).pathname, "../../../../");
const HOOKS_LIB = join(REPO_ROOT, "hooks", "lib");
const CHECK_UPDATE = join(REPO_ROOT, "hooks", "check-update.mjs");

// Built via `new RegExp` to avoid backtick-inside-character-class pitfalls
// in a template literal source. Flags: none — global + case-insensitive
// would false-positive on strings like "codexDir".
const LLM_SPAWN_RE = new RegExp(
  // (spawn|exec|execFile|execSync)\s*\(\s*["'`](claude|cursor-agent|codex|gemini)\b
  "(spawn|exec|execFile|execSync)\\s*\\(\\s*[\"'`](claude|cursor-agent|codex|gemini)\\b",
);

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      yield* walk(p);
    } else if (p.endsWith(".mjs") || p.endsWith(".js")) {
      yield p;
    }
  }
}

describe("AC10 — no LLM spawn in the self-update hot path", () => {
  it("hooks/check-update.mjs does not spawn any LLM CLI", () => {
    const src = readFileSync(CHECK_UPDATE, "utf8");
    const match = src.match(LLM_SPAWN_RE);
    expect(match, `Forbidden spawn in check-update.mjs: ${match?.[0]}`).toBeNull();
  });

  it("every file under hooks/lib/ is free of LLM spawns", () => {
    for (const file of walk(HOOKS_LIB)) {
      const src = readFileSync(file, "utf8");
      const match = src.match(LLM_SPAWN_RE);
      expect(match, `Forbidden spawn in ${file}: ${match?.[0]}`).toBeNull();
    }
  });
});
