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

## GitHub release (mandatory, after merge)

Every merged PR that bumped the version MUST be published as a GitHub Release tagged `v<new-version>` immediately after merge. Skipping the release is a bug: the self-update hook polls `gh release list` to decide whether consumer projects should open an update PR — without a release entry, the bump is invisible to installed plugins.

Post-merge sequence (run from an up-to-date `main`):

```bash
git checkout main && git pull
# tag the squash-merge commit
git tag v<new-version> <merge-sha>
git push origin v<new-version>

gh release create v<new-version> \
  --title "v<new-version> — <one-line summary>" \
  --notes "<summary referencing the merged PR>"
```

Release notes should mirror the PR description: one-paragraph summary, bullet list of user-visible changes, and a `PR: #<num>` link at the end (see `v1.14.2` for shape). No release drafts — publish directly, because the self-update hook filters out drafts and pre-releases.
