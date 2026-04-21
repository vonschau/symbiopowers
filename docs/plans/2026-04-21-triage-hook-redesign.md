# Plan: triage hook redesign

**Spec:** [../specs/2026-04-21-triage-hook-redesign.md](../specs/2026-04-21-triage-hook-redesign.md)
**Branch:** `feature/triage-hook-redesign`
**Estimated tasks:** 13 (+ T0 smoke check)

## File structure

```
Files to CREATE:
  docs/runbooks/triage-hook-rollback.md                              (T1)
  docs/runbooks/triage-hook-platform-verification.md                 (T2)
  scripts/tests/triage-hook/phase0-present.test.mjs                  (T3)
  scripts/tests/triage-hook/using-symbiopowers-size.test.mjs         (T5)
  scripts/tests/triage-hook/evaluate-skills-deprecation.test.mjs     (T6)
  scripts/tests/triage-hook/wiring-removed.test.mjs                  (T7)
  scripts/tests/triage-hook/hook-output.test.mjs                     (T8)
  scripts/tests/triage-hook/classifier-fixture.test.mjs              (T10)
  scripts/tests/triage-hook/fixtures/prompts.json                    (T10)

Files to MODIFY:
  skills/executing-plans/SKILL.md                                    (T4)
  skills/finishing-a-development-branch/SKILL.md                     (T4)
  skills/requesting-code-review/SKILL.md                             (T4)
  skills/using-symbiopowers/SKILL.md                                 (T5)
  hooks/evaluate-skills                                              (T6)
  settings.json                                                      (T7)
  hooks/hooks-cursor.json                                            (T7)
  hooks/hooks-codex.json                                             (T7)
  hooks/session-start                                                (T9)
  package.json                                                       (T12)
  README.md                                                          (T12)
  docs/plans/_index.md                                               (T12)

Files to DELETE:
  (none — hooks/evaluate-skills stays on disk with a deprecation comment)
```

## Ordering rationale

Tasks are ordered so the repo always ships green tests after each task commit, *and* behavioral changes are staged from lowest-risk (docs, additive skill edits, trimmed index doc, deprecation comment) to highest-risk (removing hook wiring, rewriting the hook script). RED-before-GREEN TDD discipline per task.

Key invariant: after each task, `npm --prefix scripts test` passes. The existing plugin-self-update tests must stay green throughout.

**T0** — verify baseline.
**T1–T2** — docs-only. Additive, no tests.
**T3–T4** — Phase 0 invariant. T3 writes the AC7 test (RED — three files fail), T4 adds the uniform Phase 0 block to all three skills (GREEN).
**T5** — AC10. Test for `using-symbiopowers` size + content, then trim.
**T6** — AC9. Test for deprecation comment presence, then add it.
**T7** — test that `UserPromptSubmit` is absent from the three wiring files, then remove entries. This is the first "live-behavior-changing" task, but its effect is limited: the current session's cached plugin is unaffected; the next restart picks up the change.
**T8** — write the hook-output tests for the NEW hook: AC1 (≤ 1.5 KB initialized), AC2 (≤ 600 B uninitialized), AC8 (no `systemMessage`), per-platform JSON shape. These will RED against the current hook.
**T9** — rewrite `hooks/session-start` to satisfy T8's tests. This is the biggest bash edit; isolated so a broken hook only lives in git for one commit.
**T10** — AC4 fixture test. Opt-in only (real API calls, non-trivial $ cost).
**T11** — AC11 wall-time smoke (informational only, opt-in).
**T12** — release wiring (version bump, README, plans index).
**T13** — final verification sweep.

**Transient-state note (T5 ↔ T9 window):** between T5 (trim `using-symbiopowers`) and T9 (hook rewrite), the OLD hook still fires at SessionStart and reads the now-500 B pointer doc instead of the prior 6 KB guide. For the six-task window in between, a live interactive session on this feature branch would see degraded skill-guide injection but no classifier rule yet. Accepted because this state never reaches `main` — work is all on the feature branch until T13 ships it together. Swapping T5 and T9 to avoid the window would mean rewriting the hook twice, which is worse.

## Tasks

### T0: Smoke-check vitest still passes

- **Files:** none
- **Changes:** none
- **Tests:** `npm --prefix scripts test` — expect all existing 110 tests green.
- **Depends on:** none
- **Estimated time:** 1 minute

---

### T1: Create rollback runbook

- **Files:** `docs/runbooks/triage-hook-rollback.md` (new), `docs/runbooks/_index.md` (modify or create)
- **Changes:** Write the rollback runbook per spec §Rollback procedure. Two paths: `git revert <merge SHA>` (happy), and the manual 3-file pin via `git checkout v1.13.2 -- hooks/ settings.json`. Add an `_index.md` entry for the new runbook; create `docs/runbooks/_index.md` if missing.
- **Tests:** none (pure docs).
- **Depends on:** none
- **Estimated time:** 3 minutes

---

### T2: Create platform verification runbook

- **Files:** `docs/runbooks/triage-hook-platform-verification.md` (new), `docs/runbooks/_index.md` (modify)
- **Changes:** Manual smoke-test procedure for Cursor and Codex CLIs. Include: install plugin in a scratch consumer project via `npx symbiopowers install`, start a session in Cursor/Codex, observe that the hook's `additionalContext` (Claude) / `additional_context` (Cursor) reaches the model via a sentinel test similar to `docs/solutions/2026-04-21-additionalcontext-verification.md`. Expected screenshots / output samples optional but encouraged. Runbook is the release-gate substitute for the bash-only JSON-shape tests.
- **Tests:** none.
- **Depends on:** T1 (`_index.md` already exists after T1)
- **Estimated time:** 3 minutes

---

### T3: Write Phase 0 presence test (RED)

- **Files:** `scripts/tests/triage-hook/phase0-present.test.mjs` (new)
- **Changes:** vitest test that reads the three target SKILL.md files and asserts each contains the literal header `## Phase 0: branch + context guard (mandatory)` AND (within the next 30 lines after that header) the strings `git branch --show-current`, `context-loader`, and each of `fix/`, `chore/`, `feature/`, `release/`. Initially: three failures (strings absent).
- **Tests:** the test is itself the test; implementation lands in T4.
- **Depends on:** T0
- **Estimated time:** 3 minutes

---

### T4: Add Phase 0 block to the three target skills (GREEN)

- **Files:** `skills/executing-plans/SKILL.md`, `skills/finishing-a-development-branch/SKILL.md`, `skills/requesting-code-review/SKILL.md`
- **Changes:** Insert the uniform Phase 0 block verbatim from spec §Chosen approach → "Phase 0 / Step 0 additions to the three skills missing them". Insertion point in each file: immediately after the `# <Title>` h1, before the `## Overview` section. Same block text in all three files so the diff review is trivial.
- **Tests:** T3's test flips to all green.
- **Depends on:** T3
- **Estimated time:** 3 minutes

---

### T5: Trim `using-symbiopowers` and add size test

- **Files:** `scripts/tests/triage-hook/using-symbiopowers-size.test.mjs` (new), `skills/using-symbiopowers/SKILL.md` (modify)
- **Changes:**
  - Test first: assert `fs.statSync(...).size <= 500` AND content contains the string `skills/*/SKILL.md` AND each of the 5 entry skill names.
  - Then replace the file content with the pointer version from spec §Chosen approach → "`using-symbiopowers/SKILL.md` trim". `wc -c` the result; if over 500 B, tighten wording until under.
- **Tests:** AC10 test passes.
- **Depends on:** T4 (so merges don't compound)
- **Estimated time:** 4 minutes

---

### T6: Add deprecation comment to `evaluate-skills` + test (AC9)

- **Files:** `scripts/tests/triage-hook/evaluate-skills-deprecation.test.mjs` (new), `hooks/evaluate-skills` (modify)
- **Changes:**
  - Test first: assert the first 10 lines of `hooks/evaluate-skills` contain the strings `DEPRECATED`, `triage-hook-redesign`, and `v1.13.2` (so the reader can find the last working version trivially).
  - Implementation: insert a comment block at the top of the file (after `#!/usr/bin/env bash`) explaining it's deprecated, referencing the spec, and noting the rollback pin.
- **Tests:** AC9 partially satisfied (deprecation comment present).
- **Depends on:** T5
- **Estimated time:** 2 minutes

---

### T7: Remove prompt-submit wiring from three config files + test

- **Files:** `scripts/tests/triage-hook/wiring-removed.test.mjs` (new), `settings.json`, `hooks/hooks-cursor.json`, `hooks/hooks-codex.json`
- **Key-schema note (critical):** the three wiring files use DIFFERENT key schemes:
  - `settings.json` → `hooks.UserPromptSubmit` (uppercase, Claude Code convention)
  - `hooks/hooks-codex.json` → `hooks.UserPromptSubmit` (uppercase, same as Claude)
  - `hooks/hooks-cursor.json` → `hooks.beforeSubmitPrompt` (lowercase, Cursor convention)
  The test and implementation must handle both. Verified via file inspection.
- **Changes:**
  - Test first: parse each of the 3 JSON files; for Claude + Codex assert `hooks.UserPromptSubmit` is undefined; for Cursor assert `hooks.beforeSubmitPrompt` is undefined. All three files must still be valid JSON (`JSON.parse` succeeds).
  - Implementation: remove the respective key from each file via JSON-parse → delete → JSON-stringify round-trip (verified no JSON comments to preserve). Preserve the remaining `SessionStart`/`sessionStart` and `PreToolUse`/`preToolUse` blocks intact.
- **Tests:** AC3 + AC9 complete (`evaluate-skills` unreferenced from wiring).
- **Depends on:** T6
- **Estimated time:** 3 minutes

---

### T8: Write hook-output tests (RED)

- **Files:** `scripts/tests/triage-hook/hook-output.test.mjs` (new)
- **Harness pattern:** copy-into-fake-plugin, reusing the proven approach from [`scripts/tests/plugin-self-update/session-start-hook.test.mjs`](../../scripts/tests/plugin-self-update/session-start-hook.test.mjs) (lines 50–65 build a fake plugin root, copy the hook into it, then execute the copy). This ensures `SCRIPT_DIR`/`PLUGIN_ROOT` resolution points at the fixture, not the real repo — prevents false passes caused by picking up real-repo skill files.
- **Changes:** vitest that runs the copied `hooks/session-start` as a subprocess (via `execFileSync`) under four env-var scenarios: (a) `CLAUDE_PLUGIN_ROOT` set → Claude branch; (b) `CURSOR_PLUGIN_ROOT` set → Cursor branch; (c) `CODEX_PLUGIN_ROOT` set → Codex branch; (d) none of the above → fallback. For each, assert:
  - Output is valid JSON (`JSON.parse` succeeds).
  - Output does NOT contain the literal string `systemMessage` (AC8).
  - Output contains EITHER `additionalContext` OR `additional_context` (one and only one).
  - With `docs/_index.md` present in the CWD: size ≤ 1.5 KB including 200 B simulated update-notification prefix (AC1).
  - With `docs/_index.md` absent: size ≤ 600 B, and contains the token `project-init` (AC2 + AC6).
  - The rule text contains each of the 5 category labels (`BRAINSTORM`, `DEBUG`, `EXECUTE`, `FINISH`, `REVIEW`).
- Currently fails (current hook outputs 11.7 KB and uses both channels).
- Guard the subprocess test with `it.skipIf(process.platform === 'win32')` — bash hook Windows behavior is separately covered.
- **Tests:** AC1, AC2, AC6, AC8, per-platform shape test.
- **Depends on:** T7
- **Estimated time:** 5 minutes

---

### T9: Rewrite `hooks/session-start` to pass T8's tests (GREEN)

- **Files:** `hooks/session-start`
- **Changes:** Replace current script with the slim version:
  - Preserve `set -euo pipefail`, `SCRIPT_DIR`, `PLUGIN_ROOT`, `CANONICAL_ROOT`, and `STATE_DIR` resolution logic (needed for self-update-hook notification consumption; AC unchanged by this spec).
  - Preserve the self-update background-fire block and the notification-consumption block from the v1.13.x version.
  - Replace the `if [ ! -f "docs/_index.md" ]` branching body: use the new triage rule text (initialized) or project-init directive (uninitialized) from spec §Chosen approach.
  - Drop the `escape_for_json` escaping pipeline's systemMessage usage entirely. Keep the function — it's still needed for `additionalContext`.
  - Platform dispatch: simplify to four single-channel branches (Cursor → `additional_context`; Claude / Codex → `hookSpecificOutput.additionalContext`; fallback → `additionalContext`).
  - `bash -n hooks/session-start` must pass.
- **Tests:** T8's tests flip to all green. Integration smoke: `CLAUDE_PLUGIN_ROOT=. bash hooks/session-start | python3 -m json.tool > /dev/null`.
- **Depends on:** T8
- **Estimated time:** 5 minutes

---

### T10: Classifier fixture test (AC4 + AC5)

- **Files:** `scripts/tests/triage-hook/fixtures/prompts.json` (new), `scripts/tests/triage-hook/classifier-fixture.test.mjs` (new)
- **Opt-in only (critical):** the test suite must default to SKIP even when `claude` is on PATH. Reason: 11 real `claude -p` invocations per run = non-trivial API cost + time. File-header comment documents the expected cost (~11 API calls, ~$0.0X per run depending on model). Gate:

  ```js
  const enabled = process.env.SYMBIO_RUN_FIXTURE_TESTS === "1"
    && which("claude") !== null;
  describe.skipIf(!enabled)("classifier fixture", () => { ... });
  ```

  In normal `npm --prefix scripts test` runs, this entire describe block skips.
- **Fixture file (`prompts.json`):** 11 rows — the 10 from the spec's fixture table plus one read-only row for AC5:

  ```json
  [
    { "prompt": "help me design a caching layer", "expected": "BRAINSTORM" },
    { "prompt": "add OAuth provider to the login flow", "expected": "BRAINSTORM" },
    { "prompt": "users report intermittent 500 errors on /api/users — please investigate", "expected": "DEBUG" },
    { "prompt": "why does the login button not work when JS is disabled?", "expected": "DEBUG" },
    { "prompt": "execute the plan at docs/plans/2026-04-15-auth.md", "expected": "EXECUTE" },
    { "prompt": "the webhook spec is approved, implement it", "expected": "EXECUTE" },
    { "prompt": "ok, finish this branch and merge", "expected": "FINISH" },
    { "prompt": "wrap it up, I want to ship", "expected": "FINISH" },
    { "prompt": "this PR is ready — dispatch a reviewer", "expected": "REVIEW" },
    { "prompt": "fix the typo in README.md", "expected": "BRAINSTORM" },
    { "prompt": "what does this project do?", "expected": "(none)" }
  ]
  ```

- **Test body:** for each row, invoke `claude -p <prompt> --settings <fake-settings.json> --include-hook-events --output-format=stream-json --verbose --dangerously-skip-permissions`. Parse the stream-json output line-by-line:
  - For `expected !== "(none)"` rows: find the first assistant text block; assert it contains the expected category token.
  - **For `expected === "(none)"` (AC5 read-only bypass):** filter `message.content[]` across the stream for blocks where `type === "tool_use" && name === "Skill"`; assert the count is **0**. This is the only reliable way to verify "no skill was invoked" — the first-line text announcement alone is insufficient.
- **Accuracy threshold:** aggregate passes ≥ 10/11 = ≥ 90 %. Default-to-BRAINSTORM rows count as pass if the announcement is `BRAINSTORM`.
- Uses the scratch-project + mocked-hook pattern from `scripts/tests/plugin-self-update/round-trip.test.mjs`.
- Mark fixture rows with `it.concurrent` inside the gated describe block to reduce wall-time cost when opted in.
- **Tests:** AC4 + AC5.
- **Depends on:** T9
- **Estimated time:** 6 minutes

---

### T11: Wall-time smoke measurement (AC11, informational)

- **Files:** `scripts/tests/triage-hook/wall-time-smoke.test.mjs` (new, opt-in)
- **Opt-in only:** `process.env.SYMBIO_RUN_WALLTIME_SMOKE === "1" && which('claude') !== null`. Default skip. Reason: 10+ real API calls per run (5 × baseline + 5 × HEAD) — same cost-control rationale as T10. The previously-discussed "CI skip guard" is dead code (this repo has no CI — verified no `.github/` directory present), so the opt-in env var is the sole control.
- **Changes:** If enabled, use `git worktree add` to check out `v1.13.2` in a scratch path, `time claude -p "say ok"` 5 times there, then repeat 5 times on the current HEAD copy. Compute medians. Log result; assert new median is at least 2 s faster — if not, log a warning but do NOT fail the suite (AC11 is non-binding).
- **Tests:** AC11 (informational).
- **Depends on:** T10
- **Estimated time:** 5 minutes

---

### T12: Release wiring

- **Files:** `docs/plans/_index.md`, `README.md`, `package.json`
- **Changes:**
  - `docs/plans/_index.md`: add this plan's entry.
  - `README.md`: add a release-notes paragraph. Breaking change note: existing Claude Code sessions continue with cached hook until restart; users should re-run `npx symbiopowers install` or restart the CLI to pick up the new behavior.
  - `package.json`: single bump 1.13.2 → 1.14.0 (minor — new workflow semantics, user-facing breaking change per OQ5 release-notes call).
- **Tests:** size test for using-symbiopowers still passes; hook-output tests still green.
- **Depends on:** T11
- **Estimated time:** 3 minutes

---

### T13: Final verification sweep

- **Files:** none
- **Changes:** Hand off to `skills/verification-before-completion`. Run full test suite (expect 110 + 10-ish new = ~120 green). Walk spec's 11 ACs and confirm each is covered by a passing test. AC12 (per-platform) is manual verification per the platform-verification runbook — document its state (pending / done) in the PR description.
- **Tests:** `npm --prefix scripts test` — all green.
- **Depends on:** T12
- **Estimated time:** 5 minutes

---

## Sanity check

- **Every file in the file structure appears in at least one task.** Verified ✓
- **Every acceptance criterion maps to at least one task:**
  - AC1 (hook size init) → T8 test, T9 implementation
  - AC2 (hook size uninit) → T8 test, T9 implementation
  - AC3 (UserPromptSubmit silent) → T7
  - AC4 (classification fixture) → T10
  - AC5 (read-only bypass) → T10 (fixture includes a read-only prompt expectation — actually let me double-check the fixture table: it has 10 category-triggering rows. A read-only bypass row should be added for AC5. **Refinement needed**: the fixture must include at least one read-only prompt that expects `(no skill invoked)` announcement. Captured as a sub-item under T10.)
  - AC6 (project-init redirect) → T8 test, T9 implementation
  - AC7 (Phase 0 present in 3 files) → T3 test, T4 implementation
  - AC8 (no systemMessage) → T8 test, T9 implementation
  - AC9 (evaluate-skills unreferenced but on disk) → T6 + T7
  - AC10 (using-symbiopowers trimmed) → T5
  - AC11 (latency smoke signal) → T11
- **No circular dependencies** — linear DAG T0 → T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8 → T9 → T10 → T11 → T12 → T13.
- **Developer unfamiliar with the codebase can follow this plan** — each task names its files, its test file, and its dependency; the spec's §Chosen approach provides the verbatim Phase 0 block and triage rule text.

### Refinement noted during sanity check

T10's fixture set should include **one read-only prompt** (e.g. `"what does this project do?"`) with `expected_category: "(none)"` to exercise AC5. Fixture count becomes 11; accuracy threshold stays at ≥ 90 % (so ≥ 10/11 passes).
