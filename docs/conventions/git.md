---
title: "Git Conventions"
status: draft
last_verified: null
related:
  - conventions/code-review.md
---

# Git Conventions

## Commit Message Format

<!-- TODO: Define commit message format -->

```
<type>(<scope>): <short summary>

<optional body>

<optional footer>
```

### Types

<!-- TODO: List allowed types -->

| Type | When to use |
|------|-------------|
| feat | New feature |
| fix | Bug fix |
| docs | Documentation only |
| refactor | Code change that neither fixes a bug nor adds a feature |
| test | Adding or correcting tests |
| chore | Build, CI, or tooling changes |

## Branch Naming

<!-- TODO: Define branch naming convention -->

- Feature: <!-- TODO: e.g. feat/short-description -->
- Bugfix: <!-- TODO: e.g. fix/issue-number-description -->
- Hotfix: <!-- TODO: e.g. hotfix/description -->

## PR Process

<!-- TODO: Describe pull request expectations -->

- Title format: <!-- TODO: e.g. same as commit message -->
- Required reviewers: <!-- TODO: e.g. 1 approval minimum -->
- Auto-merge: <!-- TODO: enabled/disabled -->

## Merge Strategy

<!-- TODO: Pick one -->

- [ ] Squash and merge
- [ ] Rebase and merge
- [ ] Merge commit
