# Runbook: manual smoke-test of triage hook across platforms

**When to run:** before cutting any release that modifies `hooks/session-start` or the wiring files (`settings.json`, `hooks/hooks-cursor.json`, `hooks/hooks-codex.json`). Bash-unit JSON-shape tests are the regression floor; this runbook is the **release gate substitute** — it verifies the platform actually consumes the emitted channel in current releases of each CLI.

## Prerequisites

- Scratch consumer project (e.g. fresh `mkdir /tmp/ssh-verify && cd /tmp/ssh-verify && git init && git commit --allow-empty -m init`).
- `node` ≥ 18, `git`, `gh` (authenticated) on PATH.
- The specific platform CLI per section below, authenticated / logged in.
- This release candidate installed via `npx github:SYMBIO/symbiopowers#<release-sha-or-tag> install` — preselect only the platform being verified to keep the run tight.

## Common setup (once per scratch project)

```bash
cd /tmp/ssh-verify
npx github:SYMBIO/symbiopowers install
# select ONLY the platform you're testing
```

After install, `plugins/symbiopowers/` exists and the relevant platform wiring is present.

## Claude Code — baseline

Already auto-covered by `scripts/tests/plugin-self-update/session-start-hook.test.mjs` + `scripts/tests/triage-hook/hook-output.test.mjs`. No manual step needed beyond running the test suite:

```bash
npm --prefix scripts test
```

Expected: all tests green; `scripts/tests/triage-hook/hook-output.test.mjs` asserts the Claude-branch output shape and the Codex Desktop `CODEX_THREAD_ID` output shape.

## Cursor

```bash
cursor-agent -p 'help me design a caching layer' --force
```

**Observe:**
- The reply begins with a one-line category announcement (e.g. `BRAINSTORM: ...`) referencing the `brainstorming` skill OR the agent invokes the skill directly.
- The output does NOT contain the full 6 KB using-symbiopowers table.
- No "systemMessage was dropped" warning in stderr.

If the classification rule doesn't reach the model, the reply will look "naked" (no announcement, no skill invocation). That's a FAIL — the hook's `additional_context` channel for Cursor is broken in this release. Document the failure in the retrospective and either rollback or fix forward.

## Codex

Codex Desktop JSON-shape coverage is included in `scripts/tests/triage-hook/hook-output.test.mjs` via `CODEX_THREAD_ID`. `scripts/tests/triage-hook/wiring-removed.test.mjs` also verifies that `.codex/hooks.json` resolves `plugins/symbiopowers` from a nested working directory, runs the hook from the project root, and uses `hooks/codex-run` to export `CODEX_PLUGIN_ROOT` even when the hook environment starts without Codex marker variables. This protects sessions opened from paths like `frontend/`.

Use the CLI smoke-test below to verify platform consumption outside that harness.

```bash
codex exec --full-auto 'help me design a caching layer'
```

**Observe:** same as Cursor — category announcement + skill invocation, no 6 KB dump.

## Gemini CLI

The Gemini extension is managed natively by Gemini; our hook doesn't run there. Verify at install time only:

```bash
gemini extensions list | grep symbiopowers
# expect a line like:
# symbiopowers  <version>  (auto-update enabled)
```

For classification in Gemini, the equivalent flow is any skill invocation via `/skill` command — this runbook doesn't cover Gemini's skill-invocation UX further (out of spec scope).

## Sign-off

Create a short note in the release's PR body:

```
Platform verification (runbook: docs/runbooks/triage-hook-platform-verification.md)
- [x] Claude Code — test suite green
- [x] Cursor — manual smoke-test OK (date, observer)
- [x] Codex — manual smoke-test OK (date, observer)
- [x] Gemini — install check only (extension listed)
```

If any platform fails, do NOT cut the release. Either rollback the feature branch or patch forward until the failing platform passes.
