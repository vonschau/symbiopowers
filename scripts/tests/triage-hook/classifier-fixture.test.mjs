// AC4 + AC5 — classification fixture test.
//
// OPT-IN ONLY. Gated behind SYMBIO_RUN_FIXTURE_TESTS=1 AND claude CLI on
// PATH. Reason: each fixture row invokes a real `claude -p` call against
// the live Anthropic API — 11 rows = ~11 API calls + ~10–15 s wall-time
// per full run. Non-trivial $ cost. Default: SKIP. To run locally:
//
//   SYMBIO_RUN_FIXTURE_TESTS=1 npm --prefix scripts test \
//     -- scripts/tests/triage-hook/classifier-fixture.test.mjs
//
// AC4: ≥ 90 % of rows match expected category.
// AC5 ("(none)" rows): model must NOT invoke any Skill tool — verified by
// parsing stream-json for tool_use content blocks with name === "Skill".

import { describe, it, expect } from "vitest";
import { existsSync, readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync, spawnSync } from "node:child_process";

const REPO_ROOT = resolve(new URL(import.meta.url).pathname, "../../../../");
const FIXTURES = JSON.parse(
  readFileSync(resolve(REPO_ROOT, "scripts/tests/triage-hook/fixtures/prompts.json"), "utf8"),
);

function whichClaude() {
  try {
    return execFileSync("which", ["claude"], { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return null;
  }
}

const enabled = process.env.SYMBIO_RUN_FIXTURE_TESTS === "1" && whichClaude() !== null;

describe.skipIf(!enabled)("AC4 + AC5 — classifier fixture (opt-in)", () => {
  function prepareSandbox() {
    const sandbox = mkdtempSync(join(tmpdir(), "symbio-fixture-"));
    const consumer = join(sandbox, "consumer");
    mkdirSync(join(consumer, "docs"), { recursive: true });
    writeFileSync(join(consumer, "docs", "_index.md"), "# docs\n");

    // Settings file wiring the real session-start hook into this scratch session.
    const hookPath = resolve(REPO_ROOT, "hooks/session-start");
    const settings = {
      hooks: {
        SessionStart: [
          { matcher: "", hooks: [{ type: "command", command: hookPath, timeout: 5000 }] },
        ],
      },
    };
    const settingsPath = join(sandbox, "settings.json");
    writeFileSync(settingsPath, JSON.stringify(settings));
    return { sandbox, consumer, settingsPath };
  }

  function runPrompt(prompt, settingsPath, cwd) {
    const res = spawnSync(
      "claude",
      [
        "-p", prompt,
        "--settings", settingsPath,
        "--include-hook-events",
        "--output-format=stream-json",
        "--verbose",
        "--dangerously-skip-permissions",
      ],
      { cwd, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", timeout: 60_000 },
    );
    return res.stdout ?? "";
  }

  function extractCategoryFromStream(stream) {
    const categories = ["BRAINSTORM", "DEBUG", "EXECUTE", "FINISH", "REVIEW"];
    for (const line of stream.split("\n")) {
      if (!line.trim()) continue;
      let j;
      try { j = JSON.parse(line); } catch { continue; }
      const content = j?.message?.content;
      if (!Array.isArray(content)) continue;
      for (const block of content) {
        if (block.type === "text") {
          const firstLine = (block.text ?? "").split("\n")[0];
          for (const cat of categories) {
            if (firstLine.includes(cat)) return cat;
          }
        }
      }
    }
    return null;
  }

  function countSkillInvocations(stream) {
    let n = 0;
    for (const line of stream.split("\n")) {
      if (!line.trim()) continue;
      let j;
      try { j = JSON.parse(line); } catch { continue; }
      const content = j?.message?.content;
      if (!Array.isArray(content)) continue;
      for (const block of content) {
        if (block.type === "tool_use" && block.name === "Skill") n++;
      }
    }
    return n;
  }

  it.concurrent.each(FIXTURES)(
    "prompt $prompt → $expected",
    async ({ prompt, expected }) => {
      const { sandbox, consumer, settingsPath } = prepareSandbox();
      try {
        const stream = runPrompt(prompt, settingsPath, consumer);
        if (expected === "(none)") {
          // AC5 — read-only / meta prompt must not invoke any Skill
          expect(countSkillInvocations(stream)).toBe(0);
        } else {
          const actual = extractCategoryFromStream(stream);
          expect(actual).toBe(expected);
        }
      } finally {
        rmSync(sandbox, { recursive: true, force: true });
      }
    },
    120_000,
  );
});
