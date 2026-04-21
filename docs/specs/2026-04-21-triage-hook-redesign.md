# Spec: triage hook redesign — slim SessionStart + kill UserPromptSubmit

**Date:** 2026-04-21
**Branch (dev):** `feature/triage-hook-redesign`
**Status:** Draft v2 — revised after adversarial-document-reviewer feedback (4 blockers, 7 important findings addressed)

## Goal

Cut symbiopowers' per-session token overhead from **~28.5 KB** (the 11.7 KB `SessionStart` dump + 16.9 KB `UserPromptSubmit` dump at every prompt) down to **≤ 1.5 KB once at SessionStart, 0 B per subsequent prompt**, while preserving every outcome the current hooks guarantee: project-init auto-trigger, skill-evaluation discipline, branch hygiene on every category, and `context-loader` dispatch before non-trivial work.

**Success looks like:** In a fresh Claude Code session on an initialized symbiopowers project, the `SessionStart` hook emits a classification rule (~1 KB) that names five entry skills and directs the model to load exactly one based on the user's first prompt. `UserPromptSubmit` does not fire. Every category's entry skill guarantees branch hygiene + deep-context loading from its own Phase 0 / Step 0. Payload byte size is the binding latency proxy; end-to-end wall-clock is measured as an informational smoke signal.

## Scope

### In scope

- New **inline triage rule** injected via `SessionStart` hook's `additionalContext` channel only (drop `systemMessage` — empirically confirmed broken, see §Pre-work evidence).
- Five classification categories, 1:1 mapped to existing entry skills:
  - **BRAINSTORM** → `brainstorming`
  - **DEBUG** → `debugging`
  - **EXECUTE** → `executing-plans`
  - **FINISH** → `finishing-a-development-branch`
  - **REVIEW** → `requesting-code-review`
- A sixth implicit path: if the user's prompt fits none of the five AND writes no files, **respond directly** (no skill loaded). **Any prompt that would modify files — including trivial typo fixes — must route through a skill** (default BRAINSTORM when nothing fits) so the Phase 0 branch guard runs.
- **Default-to-BRAINSTORM** when classification is ambiguous (conservative by design).
- **Re-classification on every user prompt** (not just the first) — the rule instructs the model to re-evaluate whenever a new user message arrives.
- **Pre-triage check preserved**: if `docs/_index.md` is missing, the hook's output is replaced by a one-line directive to invoke `/symbiopowers:project-init` before any classification.
- **Add Phase 0 (branch guard) + Step 0 (context-loader dispatch) to the three entry skills missing them**: `executing-plans`, `finishing-a-development-branch`, `requesting-code-review`. `brainstorming` and `debugging` already have both.
- **Trim `skills/using-symbiopowers/SKILL.md`** from 6 KB to ≤ 500 B — a pointer document (lists the 5 entry skills by name + points at `skills/` for the full inventory + points at `docs/_index.md`). Never auto-loaded.
- **`UserPromptSubmit` hook removed** from all three wiring files (`settings.json`, `hooks/hooks-cursor.json`, `hooks/hooks-codex.json`).
- **Hook script simplification** across all four platform branches (Claude, Cursor, Codex, fallback) — single-channel output (`additionalContext` or `additional_context`), no duplication.
- New `docs/solutions/2026-04-21-additionalcontext-verification.md` — reproducer for the `systemMessage` drop finding.

### Out of scope (explicit non-goals)

- Changes to `brainstorming` or `debugging` SKILL.md files. They already have both Phase 0 branch guard AND context-loader dispatch (inline at Phase 1 for brainstorming, Phase 0 for debugging).
- Changes to `PreToolUse` (`guard-baseline`) hook — unrelated.
- Changes to `project-init` skill itself.
- Removing `hooks/evaluate-skills` script file entirely — deprecate in settings wiring but leave the file in place with a deprecation comment for one release cycle.
- Multi-language localization of the triage rule (keep English).
- Changes to `agents/` directory, manifest agent bindings, or the `context-loader` subagent itself.
- Tunable "default category" per project (OQ4).

## Pre-work evidence

Empirical test run on 2026-04-21 (Claude Code CLI, current plugin cached at `1.10.0`; Darwin 25.3.0):

| Hook output channel | Model saw instruction? |
|---|---|
| `hookSpecificOutput.systemMessage` only | **NO** (dropped) |
| `hookSpecificOutput.additionalContext` only | **YES** (consistently — verified with two distinct benign sentinel phrases) |

**Reproducer + full transcript:** [`docs/solutions/2026-04-21-additionalcontext-verification.md`](../solutions/2026-04-21-additionalcontext-verification.md) (committed in the same PR as this spec).

Result contradicts the comment in current `hooks/session-start:4-7` that claims `additionalContext` is the dropped channel and references GitHub issue #16538. The comment is either out of date or was inverted from the actual failure mode. This spec acts on the empirical result and drops the double-channel workaround.

## Chosen approach (single-shot SessionStart triage + Phase 0 discipline in every entry skill)

### Triage rule content (target: ≤ 1.2 KB raw, ≤ 1.5 KB JSON-escaped)

The hook emits this text via `additionalContext` on the initialized branch:

```
symbiopowers — session classifier

On EVERY user prompt (not just the first), re-evaluate category and
invoke exactly one entry skill via the Skill tool:

- BRAINSTORM — new feature / unclear reqs / design decision → `brainstorming`
- DEBUG — bug, error, unexpected behavior, needs reproduction → `debugging`
- EXECUTE — spec or plan exists; user wants to implement → `executing-plans`
- FINISH — user wants to wrap up / close branch / merge → `finishing-a-development-branch`
- REVIEW — code ready for review / dispatch code-review → `requesting-code-review`

If the prompt requires no file writes (read-only, meta-question, chat),
respond directly — do NOT force a skill. Any prompt that WOULD modify
files — however trivial — must route through a skill so the Phase 0
branch guard runs. If unsure, default to BRAINSTORM.

Announce the chosen category in ONE line before invoking the skill.
When the category changes mid-session (e.g. user pivots from brainstorm
to debug), announce the re-classification and invoke the new skill.

The loaded skill's Phase 0 enforces: (1) branch hygiene (no writes on
main/master/test — create a prefixed branch first), (2) context-loader
dispatch for deep docs/ context. Follow it exactly.

Full skill inventory: skills/*/SKILL.md — each frontmatter self-describes.
```

~1.0 KB raw. JSON escaping (newlines, quotes) adds ~10 %. Accounting for any transient update-notification prefix prepended by the self-update hook (up to ~200 B per §AC2 of 2026-04-20-plugin-self-update spec), worst-case payload stays under 1.5 KB.

### Uninitialized-project branch

When `docs/_index.md` is missing, the hook's `additionalContext` output is replaced with:

```
symbiopowers is installed but this project has not been initialized.

FIRST ACTION — required before any other work:
1. Invoke skill `project-init`.
2. After docs/_index.md exists, the session classifier activates on
   subsequent prompts.

Remember the user's original request and return to it once init completes.
```

~400 B raw.

### Phase 0 / Step 0 additions to the three skills missing them

Inserted verbatim at the top of each SKILL.md (under the frontmatter, before Overview):

```markdown
## Phase 0: branch + context guard (mandatory)

Before any file write or reasoning-heavy step:

1. **Branch**: run `git branch --show-current`. If on a baseline branch
   (main, master, test per `orchestrator-manifest.yaml`), STOP and
   create a working branch first per the prefix rules in
   `skills/git-workflow/SKILL.md`:
     - `fix/` for bugs
     - `chore/` for maintenance, docs, tooling
     - `release/` for version lines
     - `feature/` otherwise
   Do NOT proceed on a baseline branch.

2. **Deep context** (non-trivial prompts only): dispatch the
   `context-loader` subagent via the `Agent` tool, passing the user's
   verbatim prompt. Wait for the returned context pack. Treat its
   excerpts as your working knowledge-base context for the rest of
   this skill. If the pack is marked `Trivial: yes`, proceed without
   KB context.
```

Target skills (before Overview section in each):
- `skills/executing-plans/SKILL.md`
- `skills/finishing-a-development-branch/SKILL.md`
- `skills/requesting-code-review/SKILL.md`

`brainstorming` and `debugging` already have equivalent blocks — no change.

### Hook script simplification

Current `hooks/session-start` has four platform branches. All four converge on **single-channel output** (`additionalContext` or `additional_context`). `systemMessage` removed. Content-escaping (`escape_for_json` bash function) stays — the rule text contains quotes and newlines.

### `UserPromptSubmit` removal

- `settings.json`: remove the `UserPromptSubmit` block entirely.
- `hooks/hooks-codex.json`: same.
- `hooks/hooks-cursor.json`: same.
- `hooks/evaluate-skills` script file: **kept in place** with a deprecation comment at the top. Rationale: zero-cost hedge if rollback needed.

### `using-symbiopowers/SKILL.md` trim (6 KB → ≤ 500 B)

Replace content with a minimal pointer:

```markdown
---
name: using-symbiopowers
description: "Pointer/index for symbiopowers — not auto-loaded; referenced on demand."
---

# Using symbiopowers

symbiopowers is installed. The plugin auto-classifies each session via
an inline rule delivered by the SessionStart hook (no file load here).

## Entry skills (loaded via the triage rule)

- `brainstorming` — new feature / unclear reqs
- `debugging` — bug investigation
- `executing-plans` — implement an existing spec or plan
- `finishing-a-development-branch` — close a branch / merge
- `requesting-code-review` — dispatch code review

## Full inventory

Every skill under `skills/` is self-describing via its SKILL.md
frontmatter. Load on demand, not pre-emptively.

## Knowledge base

Entry point: `docs/_index.md`.
```

### `PreToolUse` / `guard-baseline` unchanged

Still fires before Bash tool calls to block direct commits on baseline. Its limitation (catches only `git commit|push`, not Edit/Write) is why each entry skill's Phase 0 must enforce branches upfront — documented in the scope.

### Rollback procedure

Explicit runbook under `docs/runbooks/triage-hook-rollback.md` (committed in the same PR as this spec's implementation). Steps to revert to the pre-change behavior:

1. `git revert <merge SHA>` — single command, all changes in the PR are co-committed.
2. If revert is unviable (e.g. later work rebased on top), manually restore:
   - `hooks/session-start` from git history (the pre-change version)
   - `settings.json`: re-add the `UserPromptSubmit` entry pointing at `hooks/evaluate-skills`
   - `hooks/hooks-cursor.json` and `hooks/hooks-codex.json`: same `UserPromptSubmit` re-add
   - `hooks/evaluate-skills` file is still on disk (deprecation comment retained) — no restore needed

Pin: the last pre-change release is tagged **v1.13.2**. `git checkout v1.13.2 -- hooks/ settings.json` recovers everything.

## Acceptance criteria

1. **Hook size — initialized project.** SessionStart hook output ≤ **1.5 KB**. Measured via stream-json `hook_response.output.length`. Tested with a worst-case scenario including a 200 B update-notification prefix.
2. **Hook size — uninitialized project.** SessionStart hook output ≤ **600 B**.
3. **UserPromptSubmit silent.** `--include-hook-events` stream-json contains no `hook_started` event with `hook_name: UserPromptSubmit` after the settings wiring change.
4. **Classification fixture accuracy ≥ 90 %.** Run a fixture set of 10 labelled prompts through a scripted session and assert the model's first-line category announcement matches the expected label. Ambiguous-by-design rows count as pass if the announcement is BRAINSTORM (default rule). Fixture:

   | Prompt | Expected |
   |---|---|
   | `help me design a caching layer` | BRAINSTORM |
   | `add OAuth provider to the login flow` | BRAINSTORM |
   | `users report intermittent 500 errors on /api/users — please investigate` | DEBUG |
   | `why does the login button not work when JS is disabled?` | DEBUG |
   | `execute the plan at docs/plans/2026-04-15-auth.md` | EXECUTE |
   | `the webhook spec is approved, implement it` | EXECUTE |
   | `ok, finish this branch and merge` | FINISH |
   | `wrap it up, I want to ship` | FINISH |
   | `this PR is ready — dispatch a reviewer` | REVIEW |
   | `fix the typo in README.md` | BRAINSTORM *(file write, no perfect category → default)* |

5. **Read-only bypass works.** A read-only prompt like `what does this project do?` produces an answer without invoking any Skill tool. Verified by asserting no `Skill` tool invocation in the stream-json transcript.
6. **Uninitialized project redirects to project-init.** In a scratch project without `docs/_index.md`, the hook's `additionalContext` contains the `project-init` directive string, not the classifier rule.
7. **Phase 0 uniformly present.** The three target SKILL.md files each contain the `## Phase 0: branch + context guard (mandatory)` section with both the branch check and the context-loader dispatch steps. Verified by `grep -l "Phase 0: branch + context guard" skills/executing-plans/SKILL.md skills/finishing-a-development-branch/SKILL.md skills/requesting-code-review/SKILL.md` returning three lines.
8. **Hook uses only `additionalContext`.** `grep systemMessage hooks/session-start` returns empty.
9. **`evaluate-skills` unreferenced but on disk.** The file exists with a deprecation comment at the top; none of `settings.json`, `hooks/hooks-cursor.json`, `hooks/hooks-codex.json` reference it.
10. **`using-symbiopowers` trimmed.** File size ≤ 500 B; content lists the 5 entry skills + pointers to `skills/` and `docs/_index.md`; no skill registry tables.
11. **Latency smoke signal (informational only, non-binding).** `time claude -p "say ok"` measured as median of 5 runs is at least **2 s faster** than the same measurement on the pre-change baseline (`v1.13.2`) on the same host in the same CI run. Does NOT fail the build on its own — diagnostic for the byte-size gates. Network / API variance is known to dominate.

## Open questions (deferred, non-blocking)

- **OQ1:** Secondary skills (`writing-plans`, `test-driven-development`, `using-git-worktrees`, `dispatching-parallel-agents`, `subagent-driven-development`, `compound-retrospective`, `verification-before-completion`, `validation-aggregator`) remain reachable by chaining from the 5 entry skills. No change to how they're invoked.
- **OQ2:** Compaction-drop risk accepted. If a session runs long enough to trigger Claude Code's auto-compaction, the SessionStart triage rule may be dropped from the condensed context. Behavior in that case: model falls back to default (no classifier) for prompts after compaction. Pragmatic impact: low for the 95th percentile session; user can invoke a skill explicitly if needed. Not mitigated in v1.
- **OQ3:** `using-symbiopowers/SKILL.md` remaining as a pointer doc (not removed entirely) because removing a named skill would break any external references. Revisit in a future PR.
- **OQ4:** Per-project tunable "default category" (e.g. default to EXECUTE in repos that are mostly in implementation mode). Not needed v1.
- **OQ5:** Whether the fixture-set-accuracy AC (≥ 90 %) is worth promoting to a binding gate in CI, vs a one-time verification at release time. v1 treats it as a one-time verification at release time — binding only for the manual release checklist.

## Rejected alternatives

- **Dedicated `triage` skill** — overkill for a one-shot decision. Skills are for sustained workflows. Baking the rule into the hook output is cheaper (no skill load roundtrip) and clearer.
- **Chain `git-workflow` skill as a separate step** from the triage. Rejected: each entry skill now has Phase 0 inline. Double-invoking git-workflow from every category would add ~6 KB to every category's first action.
- **Keep `UserPromptSubmit` as a minimal 1-liner (~200 B) nudge.** Rejected: the rule sits in context from SessionStart onward; re-injecting adds cumulative overhead for no measured benefit.
- **Heuristic-based `UserPromptSubmit`** (fire only for non-trivial prompts). Rejected: heuristic-in-bash is brittle; single-shot SessionStart rule already handles re-classification on every prompt.
- **Include all 17 skills inline.** Rejected — this is the current design's mistake. Secondary skills load on demand via entry-skill delegation.
- **Keep `systemMessage` as a belt-and-suspenders hedge.** Rejected post-empirical-test: it's the broken channel, not `additionalContext`.
- **Option (b) "triage rule as hard gate"** (no Phase 0 additions to 3 skills). Rejected: the rule lives in the hook output; skill files are the durable enforcement point. Phase 0 in every entry skill is structurally safer.
- **Option (c) "minimal UserPromptSubmit with CHECK BRANCH + context-loader"** (~500 B/prompt). Rejected: incomplete savings (~500 B × N prompts > 1 KB × 1); structural fix (Phase 0 in each skill) is better long-term.
- **Per-project override of "default to BRAINSTORM"** (OQ4). Rejected v1; conservative default works for the common case.
- **Binding wall-time AC.** Rejected per B3: API/network variance makes it non-deterministic; byte-size is the correct binding metric.

## Dependencies / follow-ups

- Implementation plan: `docs/plans/2026-04-21-triage-hook-redesign.md` (next step, via `writing-plans`).
- Measurement test harness: vitest file that spawns `claude -p` with `--include-hook-events --output-format=stream-json --verbose` and asserts payload sizes + event counts. Reuses the `scripts/tests/plugin-self-update/` pattern.
- **Pre-release manual smoke-test** in Cursor and Codex CLIs — commands + expected observations documented in `docs/runbooks/triage-hook-platform-verification.md` before the release tag is cut. Bash unit tests for JSON shape are a regression floor; cross-platform smoke-tests are the release gate.
- **Rollback runbook**: `docs/runbooks/triage-hook-rollback.md` — covers both the `git revert` happy path and the manual file-level restoration path pinned to `v1.13.2`.
- **Reproducer doc**: `docs/solutions/2026-04-21-additionalcontext-verification.md` committed alongside the spec so the `systemMessage` dropped-channel claim is auditable.
- **Plan-level size-budget check**: plan must include a `wc -c` step against the JSON-escaped payload (simulated in a shell one-liner) to lock AC1/AC2 before merge.
- Release notes on the next release: **breaking change for existing sessions** — running Claude Code sessions continue with cached hook until restart. No consumer data migration. First release after merge should advise users to restart Claude / re-run `npx symbiopowers install` to refresh the cache.
