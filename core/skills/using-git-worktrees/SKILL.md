---
name: using-git-worktrees
description: |
  Use when parallel work requires filesystem isolation without branch switching. Creates git worktrees for independent work streams so agents can operate on different branches simultaneously without conflicts. Smart directory selection and safety verification prevent overwrites. Examples: <example>Context: Three parallel agents need to work on different features. user: "Set up isolated workspaces" assistant: I'll create three git worktrees — one per agent — in a sibling directory to the main repo. Each gets its own branch and filesystem. No agent can accidentally modify another's files. <commentary>Worktrees provide true filesystem isolation for parallel agents.</commentary></example> <example>Context: User wants to test a fix on a release branch while continuing feature work. user: "I need to work on both branches at once" assistant: I'll create a worktree for the release branch. Your current checkout stays on the feature branch. Both are fully functional, independent working directories. <commentary>Worktrees avoid the stash-switch-work-switch-pop dance.</commentary></example>
---

# Using git worktrees

## Overview

Git worktrees allow multiple branches to be checked out simultaneously in separate directories. This eliminates branch switching, prevents stash-related mistakes, and provides true filesystem isolation for parallel agent work.

**Core principle:** Each concurrent work stream gets its own directory. No branch switching, no stashing, no cross-contamination.

**Announce at start:** "I'm using the using-git-worktrees skill to set up isolated working directories."

## When to use

- Dispatching parallel agents that need to work on different branches simultaneously
- Working on a hotfix while a feature branch is in progress
- Running tests on one branch while developing on another
- Any situation where `git stash` + `git checkout` + `git stash pop` would be the alternative

Do **not** use when:

- All work is on a single branch — a worktree adds no value
- The repo is very large and disk space is constrained (each worktree is a near-full checkout)
- Changes are trivial enough that a quick branch switch is simpler

## Workflow

### 1. Choose the worktree location

- Default location: `../<repo-name>-worktrees/<branch-slug>/`
- Keep worktrees as **siblings** to the main repo, never inside it
- Use the branch slug (ASCII, lowercase, hyphens) as the directory name
- Verify the target directory does not already exist before creating

### 2. Create the worktree

```bash
# From the main repo directory
git worktree add ../<repo>-worktrees/<branch-slug> -b <prefix>/<branch-name>
```

If the branch already exists remotely:

```bash
git worktree add ../<repo>-worktrees/<branch-slug> <existing-branch>
```

After creation, verify:

```bash
git worktree list
```

### 3. Assign to an agent or work stream

- Provide the worktree's absolute path to the agent as its working directory
- The agent operates exclusively within this directory
- The agent follows `git-workflow` branch naming rules — the worktree branch was already named correctly at creation time

### 4. Work within the worktree

Normal git operations work inside a worktree:

- `git add`, `git commit`, `git push` all function as expected
- The worktree shares the same `.git` object store as the main repo (disk-efficient)
- Changes in one worktree do not appear in another — they are fully isolated

### 5. Clean up after completion

When work on the worktree's branch is complete:

```bash
# From the main repo directory
git worktree remove ../<repo>-worktrees/<branch-slug>
```

If the branch was merged, also delete it:

```bash
git branch -d <prefix>/<branch-name>
```

Verify cleanup:

```bash
git worktree list   # should no longer show the removed worktree
```

## Rules

- **Never create worktrees inside the repo.** They go in a sibling directory to avoid confusion with the working tree.
- **One branch per worktree.** Git enforces this — you cannot check out a branch that is already checked out in another worktree.
- **Name the directory after the branch.** `feature/add-auth` becomes `add-auth/` in the worktrees directory. Predictable naming prevents confusion.
- **Verify before creating.** Always check that the target directory does not exist and the branch is not already checked out elsewhere.
- **Clean up promptly.** Stale worktrees consume disk and create confusion. Remove them as soon as the branch is merged or abandoned.

## Safety verification

Before creating any worktree, run these checks:

1. **Directory does not exist:** `test -d <path> && echo "EXISTS" || echo "SAFE"`
2. **Branch is not checked out elsewhere:** `git worktree list` — scan for the target branch
3. **Disk space is adequate:** `df -h .` — ensure reasonable free space
4. **Parent directory is writable:** `test -w <parent> && echo "WRITABLE" || echo "NO ACCESS"`

If any check fails, report the issue and do not proceed.

## Anti-patterns

- **Worktree inside the repo** — Creating a worktree as a subdirectory of the main checkout. This causes confusion with git status, ignore rules, and IDE tooling.
- **Forgotten worktrees** — Leaving worktrees around after branches are merged. They occupy disk and show up in `git worktree list` indefinitely. Prune with `git worktree prune` if directories were manually deleted.
- **Branch collision** — Attempting to check out a branch that is already active in another worktree. Git will refuse, but the error message is confusing if you are not expecting it.
- **Shared mutations** — Two worktrees both trying to modify `.git` internals (rebasing simultaneously, concurrent garbage collection). Avoid concurrent operations that modify the shared object store.
- **Skipping cleanup in automation** — Automated pipelines that create worktrees but never remove them. Always pair creation with a cleanup step.

## Integration

**Pairs with:**

- `core/skills/dispatching-parallel-agents` — each parallel agent gets its own worktree for true isolation
- `core/skills/git-workflow` — branch naming conventions apply to worktree branches
- `core/skills/finishing-a-development-branch` — worktree cleanup is part of branch completion
