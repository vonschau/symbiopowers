# Retrospective: triage hook redesign (PR #22 / v1.14.0)

**Date:** 2026-04-21
**Scope:** 1 PR, 1 release, ~11 commits on `main` under `feature/triage-hook-redesign` before merge
**Spec:** [../specs/2026-04-21-triage-hook-redesign.md](../specs/2026-04-21-triage-hook-redesign.md)
**Plan:** [../plans/2026-04-21-triage-hook-redesign.md](../plans/2026-04-21-triage-hook-redesign.md)
**Reproducer doc:** [2026-04-21-additionalcontext-verification.md](2026-04-21-additionalcontext-verification.md)

## Context

User reported "new sessions in Claude Code take a long time to respond" and asked for a diagnosis. Investigation measured:

- `claude -p "say ok"` normal mode: **~7 s** (5 runs median).
- `claude -p "say ok" --bare`: **~1 s** (5 runs median).
- Delta dominated by hook output: **SessionStart 11.7 KB + UserPromptSubmit 16.9 KB per prompt = ~28.5 KB of context injected on every first prompt.**

The shipped v1.14.0 replaces those dumps with a ~1 KB inline triage rule emitted once at SessionStart, with `UserPromptSubmit` unwired entirely. Measured post-change payload: **1.2 KB on SessionStart, 0 B per subsequent prompt** — ~96 % reduction in per-session first-prompt overhead.

## What we learned

### The old `# KNOWN BUG` comment had the channels reversed

`hooks/session-start:4-7` carried a comment claiming `additionalContext` was the silently-dropped channel and referencing GitHub issue #16538. Empirical testing in current Claude Code CLI found the **opposite**: `systemMessage` is dropped, `additionalContext` is honored. The double-channel workaround (`systemMessage` + `additionalContext`) was paying a 2× cost for a channel that didn't work.

Runnable reproducer in [`2026-04-21-additionalcontext-verification.md`](2026-04-21-additionalcontext-verification.md). Lesson: **operational comments age**. When a workaround carries no expiration date and is never re-validated, it outlives its usefulness. The `v1.12.0 → v1.13.0` retrospective (private-repo incident) called this out as "distribution-channel claims require evidence"; this incident is the **same class of bug applied to platform/hook semantics**.

### Phase 0 was missing in half the entry skills

Adversarial reviewer v1 caught it: only `brainstorming` and `debugging` had Phase 0 (branch guard + context-loader dispatch). `executing-plans`, `finishing-a-development-branch`, and `requesting-code-review` **relied on the UserPromptSubmit hook** to enforce both invariants at every prompt. Killing that hook without adding Phase 0 to those three skills would have silently removed branch safety and deep-context loading for EXECUTE/FINISH/REVIEW categories.

`guard-baseline` (PreToolUse hook on Bash) does **not** rescue this — it only catches `git commit|push`, not Edit/Write. So the model could happily edit files on `main` under EXECUTE and only hit a wall at commit time, with messy uncommitted work on a baseline branch.

Fix in scope: uniform Phase 0 block added to all three skills, identical text. Reviewer sanity-checked the insertion point was the same in all three (h1 line 6, `## Overview` line 8).

### Mid-feature branch switch + rebase conflict

Partway through drafting this spec (right after the gate pass), the user opened a different fix branch (`fix/cursor-plugin-path`, PR #23) and merged it to `main` while v1.14.0 was still in draft. By the time we returned to merge v1.14.0, `main` had diverged on three files: `README.md`, `package.json` (v1.13.2 → v1.13.3 vs. our v1.14.0 target), and `docs/solutions/_index.md`.

Rebase hit a conflict on the first commit (the spec commit, which edited `docs/solutions/_index.md` to add the reproducer entry). Rather than resolve through the whole chain, aborted and used `git merge origin/main` instead — only three conflicts, all trivial (same-level index entries for two parallel retrospectives; version string choice). Resolved in under a minute.

**Lesson:** on a long-running feature branch, periodically merge `main` in instead of saving it for the end. Rebase is cleaner on history but much more painful when two commits modified the same file. We've now hit this on two clusters in a row (self-update and triage-hook) — worth capturing in the git-workflow skill.

### The "pause mid-stream" pattern is fine

Between drafting the spec and writing the plan, the user pivoted to work on `fix/cursor-plugin-path`. My work was partially uncommitted but none was lost — the spec commit was already on `feature/triage-hook-redesign` and pushed to PR #22, the plan file was on disk as untracked, and git preserved the untracked file through the branch switch (the earlier assumption that a stash had been involved was wrong). On resume: noticed the branch was already correct, the plan file was still on disk, and the fix was just "apply the 6 required_plan_changes to it and continue".

The cost of the pause was close to zero. What made it work:

1. **Spec commit pushed before pausing.** Even if everything else vanished, the design was preserved.
2. **Draft PR open.** The context for the work lives on GitHub, not just in the user's head.
3. **Uncommitted plan file on a named feature branch** (not on baseline). Untracked files persist across `git checkout` for a different branch as long as they don't conflict, which they didn't here.

### Measurement discipline: byte-size binding, wall-time informational

The adversarial reviewer rightly pushed back on a wall-time acceptance criterion ("≤ 2.5 s median of 5 runs"). Wall-clock measurement of `claude -p` is hostage to API latency, network, token-cache warmth, and model-side throughput — all outside this PR's control. Binding on it would produce false fails on bad API days and false passes on cache-warm days.

Fix: demoted to informational-only (AC11, opt-in behind `SYMBIO_RUN_WALLTIME_SMOKE=1`), and made **byte-size gates the binding ACs**. Byte-size is deterministic, network-free, and directly causal for context-load latency. The wall-time test logs a delta but never fails the suite.

General lesson: **binding ACs must be measurable deterministically in isolation**. Anything that crosses a network or hits a paid API should be opt-in and informational at most.

### Opt-in gates for API-cost tests

T10's classifier fixture (11 rows × 1 real `claude -p` call) and T11's wall-time smoke both involve real API traffic. If they ran by default alongside `npm test`, every developer running the test suite would trigger ~11–20 API calls per run. Opt-in gates (`SYMBIO_RUN_FIXTURE_TESTS=1`, `SYMBIO_RUN_WALLTIME_SMOKE=1`) make the default path free and deterministic while leaving the tests reachable for release verification.

## Decisions

| Decision | Rationale |
|---|---|
| Inline triage rule in the hook, not a dedicated `triage` skill | Skills are for sustained workflows (brainstorming's 5 phases, debugging's RED-GREEN). Triage is a one-shot classifier with no follow-through. Baking the rule into the hook avoids a skill-loading roundtrip and keeps the cost to ~900 B raw. |
| Option (a) — expand scope to add Phase 0 to 3 skills | Chose structural fix over minimal UserPromptSubmit hedge. Phase 0 in each entry skill is the durable enforcement point; hook-output is transient. Three-file edit cost was small (uniform block, same insertion spot). |
| Drop `systemMessage` entirely | Empirical test showed it's dropped. One-channel output is simpler, no behavioral loss. |
| Trim `using-symbiopowers/SKILL.md` (6 KB → 443 B) | No longer auto-loaded; a pointer doc is sufficient. Model reaches for specific skills by name, not for a global inventory. |
| Keep `hooks/evaluate-skills` on disk with a deprecation comment | Zero-cost rollback hedge. If the classifier underperforms, re-wiring is a 3-file JSON edit. |
| Default-to-BRAINSTORM when uncertain | Conservative. Over-engineering a simple change is cheap; under-engineering a design decision is expensive. Users can redirect in one sentence. |
| File-writing prompts always route through a skill | Typo fixes still require a branch. `guard-baseline` alone is insufficient (commit-time, not write-time). Branch hygiene enforced by each skill's Phase 0. |
| Minor bump 1.13.x → 1.14.0 | User-facing breaking change (cached sessions run old hook until restart). Matches the pattern from 1.12.x → 1.13.0. |

## Review-gate friction points

- **Adversarial-document-reviewer v1 → fail (4 blockers).** All 4 were genuine and each materially improved the final design:
  - Phase 0 gap caught before implementation (most impactful — would have produced a silent regression).
  - `context-loader` invariant dropped for 3 categories (same pattern, different invariant).
  - Wall-time AC non-deterministic (avoided a flaky binding gate).
  - AC4 single-prompt was not a real test (replaced with 11-row fixture + ≥ 90 % threshold).
  - v2 → pass. All 7 important findings applied.
- **Feasibility-reviewer → pass + 6 required changes.** All surgical: key-scheme difference between Cursor (`beforeSubmitPrompt`) and Claude/Codex (`UserPromptSubmit`); subprocess CWD resolution harness; opt-in env-var gating for API-cost tests; explicit AC5 detection via tool-use block counting; CI-skip-guard dead-code cleanup; T5→T9 window explanation. None required redesign.
- **What the gates missed:** neither gate probed whether the old `# KNOWN BUG` comment in `hooks/session-start` was still accurate. I surfaced it via pre-work empirical testing, not gate review. Similar to the private-repo-assumption miss in the previous cluster.

## Follow-ups

- [ ] Platform smoke-tests for Cursor + Codex per [`docs/runbooks/triage-hook-platform-verification.md`](../runbooks/triage-hook-platform-verification.md). Manual verification by user; sign-off expected before broader adoption.
- [ ] Restart Claude Code CLI in the dev environment to pick up v1.14.0. Current session still runs the cached v1.10.0 hook.
- [ ] If the platform-smoke fails on Cursor or Codex, follow [`docs/runbooks/triage-hook-rollback.md`](../runbooks/triage-hook-rollback.md). Don't forward-patch; rollback to v1.13.2 and open a separate fix PR with a reproducer.
- [ ] AGENTS.md / CLAUDE.md — propose policy delta on operational-comment decay (see below).
- [ ] `git-workflow` skill — propose an update about periodic rebase/merge to keep long-running features fresh (see below).

## Proposed policy deltas

### PROPOSED — needs human commit: AGENTS.md

```diff
 - **Distribution-channel claims require evidence.** When a spec asserts a fact about how the plugin is distributed (public vs private repo, auth requirements, API rate limits, etc.), include the command + output that established the fact (e.g. `gh repo view --json isPrivate`, `curl -I <anon URL>`) — don't treat it as a default. See [`docs/solutions/2026-04-20-plugin-self-update-retrospective.md`](docs/solutions/2026-04-20-plugin-self-update-retrospective.md).
+- **Operational comments in code expire.** If code carries a `# KNOWN BUG`, `# WORKAROUND`, or `# TODO` comment that predates the current feature branch, verify the claim empirically before building on top of it. Two incidents now (private-repo assumption for self-update; `systemMessage` channel inversion for triage hook) shipped bugs because comments outlived their accuracy. When you verify, update the comment with the new evidence and date or remove the workaround. See [`docs/solutions/2026-04-21-triage-hook-redesign-retrospective.md`](docs/solutions/2026-04-21-triage-hook-redesign-retrospective.md).
```

### PROPOSED — needs human commit: `skills/git-workflow/SKILL.md`

Add a new rule under "During work":

```diff
 | Commits | Only on the active working branch |
 | After commit | If no PR exists for this branch → open **draft** PR to default baseline |
 | Specs / plans | Same branching rules as code |
+| Long-running branches | Periodically merge `main` in (e.g. at each major gate pass). Rebase is preferable for history but painful to resolve when two commits touched the same file. Don't save the catch-up for the end. |
 | Merge | Human approves; do not merge to baseline without explicit approval unless policy says otherwise |
```

### PROPOSED — needs human commit: `docs/conventions/`

Consider adding a new convention file `docs/conventions/measurement-discipline.md` with content roughly:

> **Measurement discipline:** binding acceptance criteria must be deterministic and network-free. Wall-clock latency, API response time, model behavior, and similar environmentally-influenced metrics belong in opt-in informational tests (gated behind an env var like `SYMBIO_RUN_*=1`), never as binding gates. Byte-size, structural assertions, and unit-test invariants are binding.

Rationale: two clusters in a row had a reviewer push back on a wall-time AC. Codifying the rule prevents the third round-trip.

## What went well

- **Pre-work empirical testing before writing the spec.** Ran the two-channel sentinel test in a throwaway bash script, found the inverted comment, cited the result in §Pre-work evidence. Reviewer accepted it as the basis for the channel-drop decision. Similar pattern to the private-repo 404 find in the v1.12.x cluster — **dog-food the assumption before building on it**.
- **Adversarial-reviewer caught Phase 0 gap at v1.** Saved a silent regression. The reviewer read all 5 target SKILL.md files to check the claim "each has Phase 0" — spec-level assertions get verified against code automatically when the reviewer is given the file paths.
- **Ordering rationale paragraph in the plan explicitly acknowledged the T5→T9 transient window.** No one will flag it as a bug in a later review because the reason is captured.
- **13 TDD tasks, every commit green.** No broken intermediate state. The "tests come first" discipline held even for config-file tasks (T7 — write the assertion that `UserPromptSubmit` is absent, then remove the key; the RED state was observable, the GREEN transition atomic).
- **Opt-in pattern for API-cost tests.** `SYMBIO_RUN_FIXTURE_TESTS=1` / `SYMBIO_RUN_WALLTIME_SMOKE=1`. Default run stays free and deterministic. Reviewer's concrete push that turned into the pattern.
- **Staged release cycle caught zero issues this time.** After the two prior cluster-specific issues (private-repo, Cursor plugin path), the spec/plan/review discipline worked as intended on the first pass. Adversarial and feasibility gates produced no blockers after their initial sweep — the structural work was sound.
- **Single-commit rollback plan.** `git checkout v1.13.2 -- hooks/ settings.json skills/using-symbiopowers/` is a literal one-liner. No hand-waving.
