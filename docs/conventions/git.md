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

## Version bumping (mandatory)

Every PR to `symbiopowers` must bump `package.json` version before being marked ready for review. This is required because the plugin distribution (both the Claude Code marketplace cache and `bin/cli.mjs` consumers) relies on version pinning — missing a bump means installed plugins silently stay on the old release.

Follow semver:

| Change type | Bump | Example |
|-------------|------|---------|
| Small fix, typo, doc tweak | **patch** | 1.10.0 → 1.10.1 |
| Small feature or non-breaking update (new subagent, new skill, new hook step) | **minor** | 1.10.0 → 1.11.0 |
| Breaking change (renaming public APIs, removing skills, incompatible hook contract) | **major** | 1.10.0 → 2.0.0 |

Bump the version in the same PR that introduces the change. Do not defer version bumping to a separate "release" PR.
