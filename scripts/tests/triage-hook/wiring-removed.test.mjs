// AC3 + AC9 (part 2) — UserPromptSubmit / beforeSubmitPrompt wiring is
// removed from all three platform config files. The wiring keys use
// DIFFERENT schemes:
//   settings.json         → hooks.UserPromptSubmit (Claude Code)
//   hooks/hooks-codex.json → hooks.UserPromptSubmit (Codex)
//   hooks/hooks-cursor.json → hooks.beforeSubmitPrompt (Cursor)
// All three files must remain valid JSON after the edit.

import { describe, it, expect } from "vitest";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const REPO_ROOT = resolve(new URL(import.meta.url).pathname, "../../../../");
const CODEX_SESSION_START_COMMAND =
  'cd "$(git rev-parse --show-toplevel)" && ./plugins/symbiopowers/hooks/codex-run session-start';
const CODEX_GUARD_BASELINE_COMMAND =
  'cd "$(git rev-parse --show-toplevel)" && ./plugins/symbiopowers/hooks/codex-run guard-baseline';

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

  it("hooks/hooks-codex.json uses cwd-independent project-local plugin paths", () => {
    const raw = readFileSync(resolve(REPO_ROOT, "hooks/hooks-codex.json"), "utf8");
    const j = JSON.parse(raw);

    expect(raw).not.toContain("$CODEX_PLUGIN_ROOT");
    expect(raw).not.toContain('"./hooks/');
    expect(raw).toContain("./plugins/symbiopowers/hooks/codex-run");
    expect(j.hooks.SessionStart[0].hooks[0].command).toBe(CODEX_SESSION_START_COMMAND);
    expect(j.hooks.PreToolUse[0].hooks[0].command).toBe(CODEX_GUARD_BASELINE_COMMAND);
  });

  it("hooks/hooks-codex.json resolves SessionStart from a nested cwd and sets CODEX_PLUGIN_ROOT", () => {
    const j = parse("hooks/hooks-codex.json");
    const command = j.hooks.SessionStart[0].hooks[0].command;
    const root = mkdtempSync(join(tmpdir(), "symbio-codex-hook-"));
    const hookDir = join(root, "plugins", "symbiopowers", "hooks");
    const pluginRoot = join(root, "plugins", "symbiopowers");
    const nestedDir = join(root, "frontend", "src");
    mkdirSync(hookDir, { recursive: true });
    mkdirSync(nestedDir, { recursive: true });
    execFileSync("git", ["init", "-q"], { cwd: root });

    execFileSync("cp", [
      resolve(REPO_ROOT, "hooks", "codex-run"),
      join(hookDir, "codex-run"),
    ]);
    chmodSync(join(hookDir, "codex-run"), 0o755);

    const hookPath = join(hookDir, "session-start");
    writeFileSync(
      hookPath,
      '#!/usr/bin/env bash\nprintf \'{"cwd":"%s","codexPluginRoot":"%s"}\\n\' "$PWD" "${CODEX_PLUGIN_ROOT:-}"\n',
    );
    chmodSync(hookPath, 0o755);

    const output = execFileSync("env", [
      "-u",
      "CODEX_PLUGIN_ROOT",
      "-u",
      "CODEX_SESSION_ID",
      "-u",
      "CODEX_THREAD_ID",
      "sh",
      "-c",
      command,
    ], {
      cwd: nestedDir,
      encoding: "utf8",
    });

    const parsed = JSON.parse(output);
    expect(realpathSync(parsed.cwd)).toBe(realpathSync(root));
    expect(realpathSync(parsed.codexPluginRoot)).toBe(realpathSync(pluginRoot));
  });

  it("hooks/hooks-codex.json resolves PreToolUse from a nested cwd through codex-run", () => {
    const j = parse("hooks/hooks-codex.json");
    const command = j.hooks.PreToolUse[0].hooks[0].command;
    const root = mkdtempSync(join(tmpdir(), "symbio-codex-hook-"));
    const hookDir = join(root, "plugins", "symbiopowers", "hooks");
    const pluginRoot = join(root, "plugins", "symbiopowers");
    const nestedDir = join(root, "cms", "src");
    mkdirSync(hookDir, { recursive: true });
    mkdirSync(nestedDir, { recursive: true });
    execFileSync("git", ["init", "-q"], { cwd: root });

    execFileSync("cp", [
      resolve(REPO_ROOT, "hooks", "codex-run"),
      join(hookDir, "codex-run"),
    ]);
    chmodSync(join(hookDir, "codex-run"), 0o755);

    const hookPath = join(hookDir, "guard-baseline");
    writeFileSync(
      hookPath,
      '#!/usr/bin/env bash\nprintf \'{"cwd":"%s","codexPluginRoot":"%s"}\\n\' "$PWD" "${CODEX_PLUGIN_ROOT:-}"\n',
    );
    chmodSync(hookPath, 0o755);

    const output = execFileSync("env", [
      "-u",
      "CODEX_PLUGIN_ROOT",
      "-u",
      "CODEX_SESSION_ID",
      "-u",
      "CODEX_THREAD_ID",
      "sh",
      "-c",
      command,
    ], {
      cwd: nestedDir,
      encoding: "utf8",
    });

    const parsed = JSON.parse(output);
    expect(realpathSync(parsed.cwd)).toBe(realpathSync(root));
    expect(realpathSync(parsed.codexPluginRoot)).toBe(realpathSync(pluginRoot));
  });

  it("codex-run makes the real SessionStart hook emit Codex JSON without Codex env vars", () => {
    const j = parse("hooks/hooks-codex.json");
    const command = j.hooks.SessionStart[0].hooks[0].command;
    const root = mkdtempSync(join(tmpdir(), "symbio-codex-hook-"));
    const hookDir = join(root, "plugins", "symbiopowers", "hooks");
    const nestedDir = join(root, "frontend", "src");
    mkdirSync(hookDir, { recursive: true });
    mkdirSync(nestedDir, { recursive: true });
    mkdirSync(join(root, "docs"), { recursive: true });
    writeFileSync(join(root, "docs", "_index.md"), "# docs\n");
    execFileSync("git", ["init", "-q"], { cwd: root });

    for (const hook of ["codex-run", "session-start"]) {
      execFileSync("cp", [
        resolve(REPO_ROOT, "hooks", hook),
        join(hookDir, hook),
      ]);
      chmodSync(join(hookDir, hook), 0o755);
    }

    const output = execFileSync("env", [
      "-u",
      "CODEX_PLUGIN_ROOT",
      "-u",
      "CODEX_SESSION_ID",
      "-u",
      "CODEX_THREAD_ID",
      "sh",
      "-c",
      command,
    ], {
      cwd: nestedDir,
      encoding: "utf8",
      env: { ...process.env, HOME: root },
    });

    const parsed = JSON.parse(output);
    expect(Object.keys(parsed)).toEqual(["hookSpecificOutput"]);
    expect(parsed.hookSpecificOutput.hookEventName).toBe("SessionStart");
    expect(parsed.hookSpecificOutput.additionalContext).toContain("session classifier");
  });

  it("project-init does not regenerate stale Codex hook wiring", () => {
    const raw = readFileSync(resolve(REPO_ROOT, "skills/project-init/SKILL.md"), "utf8");

    expect(raw).not.toContain('"command": "\\"$CODEX_PLUGIN_ROOT');
    expect(raw).not.toContain('"command": "./hooks/');
    expect(raw).toContain(`"command": ${JSON.stringify(CODEX_SESSION_START_COMMAND)}`);
    expect(raw).toContain(`"command": ${JSON.stringify(CODEX_GUARD_BASELINE_COMMAND)}`);
  });
});
