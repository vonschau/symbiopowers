---
name: finishing-a-development-branch
description: "Use when a development branch is complete and ready for final verification, PR preparation, or merge. Run the closeout checklist: verify work, choose the correct workflow, execute it, and capture lessons learned."
---

# Finishing a development branch

## Phase 0: branch + context guard (mandatory)

Before any file write or reasoning-heavy step:

1. **Branch**: run `git branch --show-current`. If on a baseline branch (main, master, test per `orchestrator-manifest.yaml`), STOP and create a working branch first per the prefix rules in `skills/git-workflow/SKILL.md`:
    - `fix/` for bugs
    - `chore/` for maintenance, docs, tooling
    - `release/` for version lines
    - `feature/` otherwise

   Do NOT proceed on a baseline branch.

2. **Deep context** (always): dispatch the `context-loader` subagent via the `Agent` tool, passing the user's verbatim prompt. Wait for the returned context pack. Treat its excerpts as your working knowledge-base context for the rest of this skill.

   The dispatch is **unconditional**. The skip decision belongs to `context-loader` itself — its triviality gate (`agents/context-loader.md`, Step 1: ≤5 words + no action keyword, or pure acknowledgment, or pure meta-question) returns a `Trivial: yes` pack cheaply when warranted. Do not pre-judge triviality from the caller side; "I already loaded context earlier in the session" or "this seems like a small change" is **not** valid grounds to skip. If the returned pack is marked `Trivial: yes`, proceed without KB context.

## Overview

Branch completion is not just "push and merge." This skill provides a structured checklist for closing out a development branch cleanly: verify all work, choose the right merge path, execute it, and capture lessons.

**Core principle:** A branch is finished when tests pass, the merge path is correct, the result is verified, and lessons are recorded.

**Announce at start:** "I'm using the finishing-a-development-branch skill to close out this branch."

## When to use

- All planned tasks for the branch are implemented and reviewed
- You are ready to transition from draft PR to ready-for-review or merge
- A user says "wrap up," "finish this branch," "merge this," or similar
- You are about to context-switch away from a long-running branch

## Trigger examples

- "Wrap up this branch and prepare it for review."
- "We finished the plan. Close out the branch using the correct workflow."

## Workflow

### 1. Verify tests pass

- Run the project's test suite (`npm test`, `pytest`, `cargo test`, or whatever the repo uses)
- If tests fail, fix them before proceeding — do not merge with known failures
- If no test suite exists, note this as a gap in the retrospective

### 2. Determine the base branch

- Check `orchestrator-manifest.yaml` for `baseline_branches` if available
- Fall back to `git remote show origin` to identify the default branch
- Confirm the base branch has not diverged significantly — if it has, rebase or merge base into feature branch first
- Resolve any conflicts before proceeding

### 3. Decide the merge workflow

| Repo policy | Action |
|-------------|--------|
| PRs required to baseline (default for Symbio repos) | Mark existing draft PR as ready; if no PR exists, create one |
| Direct merge permitted | Merge locally and push |
| Uncertain | Check `git-workflow` skill rules; when in doubt, use a PR |

### 4. Execute the workflow

**If PR path:**

- Ensure PR description summarizes the full scope of changes (not just the last commit)
- Link to the spec or plan document if one exists
- Mark the draft PR as ready for review
- Note required reviewers if repo policy specifies them

**If direct merge:**

- Use `--no-ff` merge to preserve branch history
- Push immediately after merge
- Delete the feature branch (remote and local) after successful push

### 5. Verify the result

- Confirm the merge target branch has the expected commits (`git log --oneline -5`)
- If CI exists, wait for it to pass on the target branch
- If the merge introduced unexpected changes, investigate before declaring success

### 6. Sweep the knowledge base via context-keeper

- Dispatch the `context-keeper` subagent via the `Agent` tool, with `subagent_type: "context-keeper"`.
- Pass the full set of changed files since the branch diverged from baseline. Compute it with `git diff --name-status <baseline>...HEAD` (e.g. `git diff --name-status main...HEAD`) and hand the raw output to the agent in the prompt.
- Wait for the report. If the agent updated docs (architecture, conventions, glossary, tech-stack, etc.), commit those updates on this branch **before** Step 7 — the retrospective should be written against an up-to-date knowledge base.
- An empty "Updated" section is a valid outcome, but the dispatch itself is mandatory. Do not skip it because changes "look small" — context-keeper is the only step that catches structural drift.

### 7. Run compound-retrospective

- Invoke `skills/compound-retrospective` to capture lessons from this branch
- Include: what went well, what blocked progress, review friction points, and process improvements
- Document in `docs/solutions/` per the retrospective skill's format

## Rules

- **Tests before merge.** No exceptions. If the suite is broken and it is not your fault, document it and escalate — do not merge on top of known failures.
- **Base branch from config, not assumption.** Never assume `main` is the target. Read the manifest or remote config.
- **PR is the default.** Unless repo policy explicitly allows direct merge to baseline, use a PR.
- **Context-keeper is not optional.** Every finished branch dispatches it. Short branches with no doc-relevant changes still produce a one-line "no update needed" report — silence is failure.
- **Retrospective is not optional.** Every finished branch produces at least a brief retrospective. Short branches get short retrospectives.
- **Clean up after yourself.** Delete merged feature branches. Stale branches are organizational debt.

## Anti-patterns

- **Merge and move on** — Skipping verification after merge. The merge commit can introduce issues even when both branches were green independently.
- **Orphaned draft PRs** — Leaving a draft PR open indefinitely after the branch is functionally done. Either finish it or close it with a note.
- **Skipping the context-keeper sweep** — "Just a code change, docs are fine." Architecture, glossary, and convention drift accumulate silently across branches; the next session's `context-loader` then ships stale context to every downstream agent. The dispatch is cheap (one `git diff` + one agent turn); the cost of skipping it compounds.
- **Skipping the retrospective** — "It was a small change, no lessons." Small changes that went smoothly still confirm that a process works. Small changes that had friction are especially worth documenting.
- **Force-pushing to resolve conflicts** — Rewriting history on a shared branch instead of merging the base branch in. Coordinate with collaborators before any history rewrite.
- **Description-free PRs** — Merging with a PR that has no description or just the branch name. Future developers need context for why the change was made.

## Integration

**Pairs with:**

- `skills/git-workflow` — branch naming, PR discipline, and baseline rules
- `agents/context-keeper.md` — dispatched in step 6 to sweep the knowledge base against the branch diff
- `skills/compound-retrospective` — called during step 7 for lessons learned
- `skills/validation-aggregator` — all validators should have passed before reaching this skill
- `skills/requesting-code-review` — final review request before marking PR ready
