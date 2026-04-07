---
name: git-workflow
description: Branch naming, session guardrails, draft PR lifecycle for Symbio orchestrator repos.
---

# Git workflow

## When to use

At the **start of every agent session** before editing files, and before declaring work complete.

## Baseline detection

Read `orchestrator-manifest.yaml` key `baseline_branches`. Treat checkout as baseline if current branch name matches any entry.

## Session start

1. If current branch is **not** baseline: ask exactly one question — "Continue on `CURRENT` or create `PREFIX/short-slug` from `BASELINE`?" Wait for answer.
2. If current branch **is** baseline: infer `PREFIX` from task (`feature` default; `fix` for bugs; `chore` for maintenance). Create `PREFIX/short-slug` from user goal; checkout new branch; then proceed.

## During work

- All edits (including specs) happen on the working branch.
- After each commit: if no open PR for this branch, create **draft** PR to default baseline.

## Completion

- After reviews pass, set PR ready for human merge. Do not merge without explicit user approval unless policy says otherwise.
