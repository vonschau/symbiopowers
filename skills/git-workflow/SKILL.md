---
name: git-workflow
description: |
  Use for Symbio orchestrator repos when starting or resuming agent work: branch naming, baseline vs feature branches, draft PR lifecycle, and session guardrails. Examples: <example>Context: User opens a new chat on branch feature/auth. user: "Add rate limiting to the API" assistant: Before editing files, I need to confirm — continue on feature/auth or create a new branch from main? <commentary>Non-baseline requires the single mandatory branch question before work.</commentary></example> <example>Context: User is on main. user: "Fix the typo in README" assistant: I'll create chore/readme-typo from main, then apply the fix. After the commit I'll open a draft PR if none exists. <commentary>Baseline checkout requires auto-creating an appropriate prefixed branch first.</commentary></example>
---

# Git workflow (Symbio orchestrator)

## Overview

All repository work — **including specs, plans, and markdown docs** — happens on prefixed branches. Baselines (`main`, `master`, `test` per `orchestrator-manifest.yaml`) receive changes only via **approved PRs**.

**Core principle:** Ask when ambiguous; auto-branch when on baseline; never orphan work without a **draft PR** after commits.

**Announce at start:** "I'm applying the git-workflow skill for branch and PR discipline."

## Authority

- Branch prefixes and baselines: `orchestrator-manifest.yaml` → `baseline_branches`, `branch_prefixes`
- Full rules: root `AGENTS.md`

## Session start (mandatory before file edits)

1. **Detect current branch** (`git branch --show-current` or equivalent).
2. **If branch is in `baseline_branches`:**
   - Infer prefix: `fix/` bugs, `chore/` maintenance/docs/tooling, `release/` version lines, else `feature/`.
   - Derive `short-slug` from the user goal (ASCII, lowercase, hyphens).
   - Create and checkout `prefix/short-slug` from current baseline (typically `main`).
3. **If branch is not baseline:**
   - Ask **exactly one** question: *"Continue on `<current>` or create `<prefix>/<slug>` from `<default-baseline>`?"*
   - Wait for an answer; do not edit files until resolved.

## During work

| Rule | Action |
|------|--------|
| Commits | Only on the active working branch |
| After commit | If no PR exists for this branch → open **draft** PR to default baseline |
| Specs / plans | Same branching rules as code |
| Merge | Human approves; do not merge to baseline without explicit approval unless policy says otherwise |

## Pull request lifecycle

1. First need for remote tracking → create **Draft** PR.
2. After implementation + automated/human review → mark PR **Ready for review** (non-draft).
3. Blockers from `validation-aggregator` / gates resolved or explicitly waived before readying.

## Integration with Superpowers

| Symbio | Vendor skill |
|--------|----------------|
| Branch + PR rules | This skill (**git-workflow**) takes precedence for prefixes and PR timing |
| Isolated filesystem | `vendor/superpowers/skills/using-git-worktrees` — use worktrees for parallel agent work; branch names still follow this skill |

**Typical sequence:** Session start (this skill) → optional worktree (`using-git-worktrees`) → implement → validate → draft → ready.

## Quick reference

| Situation | Action |
|-----------|--------|
| On `main` / `master` / `test` | Create `feature|fix|chore|release/...` then work |
| On `feature/...` already | Ask: continue or branch from baseline? |
| After commit, no PR | Create draft PR |
| User says "skip PR" | Decline unless human policy overrides (default: require PR) |

## Red flags

**Never:**

- Commit specs or code directly to baseline
- Start edits on non-baseline without resolving the continue-or-new-branch question
- Leave a long-lived branch without a PR once commits exist

**Always:**

- Read `baseline_branches` from manifest for this repo
- Use ASCII slugs in branch names
- Prefer draft PR early

## Common mistakes

- **Assuming default branch name** — confirm `main` vs `master` from manifest or `git remote show`.
- **Skipping the question** on unclear branch intent — always ask once when not on baseline.
- **Treating docs as exempt** — they are not; same PR flow.
