// AC1 + AC2 + AC6 + AC8 + per-platform shape.
//
// Uses the copy-into-fake-plugin harness pattern from
// scripts/tests/plugin-self-update/session-start-hook.test.mjs (lines
// 50–65): builds a fake plugin root inside a tempdir, copies the real
// hook into it, then executes the COPY. Prevents SCRIPT_DIR/PLUGIN_ROOT
// resolution from silently picking up real-repo state.

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";

const HOOK = resolve(
  new URL(import.meta.url).pathname,
  "../../../../hooks/session-start",
);

let sandbox;

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "symbio-triage-"));
});

afterEach(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

function buildFakePlugin() {
  const pluginRoot = join(sandbox, "plugin");
  // Minimal skill structure: the hook may read project-init for the
  // uninitialized branch. Provide a stub so reads never fail.
  mkdirSync(join(pluginRoot, "skills", "project-init"), { recursive: true });
  writeFileSync(
    join(pluginRoot, "skills", "project-init", "SKILL.md"),
    "# project-init stub\n",
  );
  mkdirSync(join(pluginRoot, "skills", "using-symbiopowers"), { recursive: true });
  writeFileSync(
    join(pluginRoot, "skills", "using-symbiopowers", "SKILL.md"),
    "# using-symbiopowers stub\n",
  );
  mkdirSync(join(pluginRoot, "hooks"), { recursive: true });
  execFileSync("cp", [HOOK, join(pluginRoot, "hooks", "session-start")]);
  return pluginRoot;
}

function makeInitializedConsumer() {
  const consumer = join(sandbox, "consumer-init");
  mkdirSync(join(consumer, "docs"), { recursive: true });
  writeFileSync(join(consumer, "docs", "_index.md"), "# docs\n");
  return consumer;
}

function makeUninitializedConsumer() {
  const consumer = join(sandbox, "consumer-uninit");
  mkdirSync(consumer, { recursive: true });
  return consumer;
}

function runHook({ pluginRoot, cwd, env = {} }) {
  const hookCopy = join(pluginRoot, "hooks", "session-start");
  return execFileSync(hookCopy, {
    cwd,
    env: { ...process.env, ...env, HOME: sandbox },
    stdio: ["ignore", "pipe", "pipe"],
  }).toString();
}

describe.skipIf(process.platform === "win32")(
  "AC1 / AC2 / AC6 / AC8 — hook output size + shape",
  () => {
    it("initialized project — Claude branch output ≤ 1.5 KB and no systemMessage", () => {
      const pluginRoot = buildFakePlugin();
      const consumer = makeInitializedConsumer();

      const out = runHook({
        pluginRoot,
        cwd: consumer,
        env: { CLAUDE_PLUGIN_ROOT: pluginRoot },
      });

      // Valid JSON
      const parsed = JSON.parse(out);
      expect(parsed).toBeTruthy();

      // AC1 — size
      expect(
        Buffer.byteLength(out, "utf8"),
        `output was ${out.length} chars`,
      ).toBeLessThanOrEqual(1536);

      // AC8 — no systemMessage key anywhere in the output
      expect(out).not.toContain("systemMessage");

      // additionalContext present
      expect(out).toContain("additionalContext");

      // All 5 categories listed
      for (const cat of ["BRAINSTORM", "DEBUG", "EXECUTE", "FINISH", "REVIEW"]) {
        expect(out).toContain(cat);
      }
    });

    it("uninitialized project — output ≤ 600 B and contains project-init directive", () => {
      const pluginRoot = buildFakePlugin();
      const consumer = makeUninitializedConsumer();

      const out = runHook({
        pluginRoot,
        cwd: consumer,
        env: { CLAUDE_PLUGIN_ROOT: pluginRoot },
      });

      JSON.parse(out); // valid JSON
      expect(Buffer.byteLength(out, "utf8")).toBeLessThanOrEqual(600);
      expect(out).toContain("project-init");
      expect(out).not.toContain("systemMessage");
    });

    it("Cursor branch — emits additional_context (snake_case)", () => {
      const pluginRoot = buildFakePlugin();
      const consumer = makeInitializedConsumer();

      const out = runHook({
        pluginRoot,
        cwd: consumer,
        env: { CURSOR_PLUGIN_ROOT: pluginRoot },
      });

      JSON.parse(out);
      expect(out).toContain("additional_context");
      expect(out).not.toContain("systemMessage");
    });

    it("Codex branch — emits additionalContext inside hookSpecificOutput", () => {
      const pluginRoot = buildFakePlugin();
      const consumer = makeInitializedConsumer();

      const out = runHook({
        pluginRoot,
        cwd: consumer,
        env: { CODEX_PLUGIN_ROOT: pluginRoot },
      });

      JSON.parse(out);
      expect(out).toContain("hookSpecificOutput");
      expect(out).toContain("additionalContext");
      expect(out).not.toContain("systemMessage");
    });

    it("Codex Desktop branch — CODEX_THREAD_ID emits hookSpecificOutput", () => {
      const pluginRoot = buildFakePlugin();
      const consumer = makeInitializedConsumer();

      const out = runHook({
        pluginRoot,
        cwd: consumer,
        env: { CODEX_THREAD_ID: "test-thread" },
      });

      JSON.parse(out);
      expect(out).toContain("hookSpecificOutput");
      expect(out).toContain("additionalContext");
      expect(out).not.toContain("systemMessage");
    });

    it("Fallback branch — no platform env var set", () => {
      const pluginRoot = buildFakePlugin();
      const consumer = makeInitializedConsumer();

      const out = runHook({ pluginRoot, cwd: consumer });

      JSON.parse(out);
      expect(out).toContain("additionalContext");
      expect(out).not.toContain("systemMessage");
    });
  },
);
