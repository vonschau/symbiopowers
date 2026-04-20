# Retrospective: plugin self-update cluster (PRs #17 / #18 / #19)

**Date:** 2026-04-20 / 2026-04-21
**Scope:** 3 PRs, 3 releases (v1.12.0, v1.12.1, v1.13.0), ~17 commits on main
**Spec:** [../specs/2026-04-20-plugin-self-update.md](../specs/2026-04-20-plugin-self-update.md)
**Plan:** [../plans/2026-04-20-plugin-self-update.md](../plans/2026-04-20-plugin-self-update.md)

## Context

User asked for a weekly plugin self-update mechanism + uninstall companion, hook-driven, pure-script (no LLM). The feature landed in one big PR (#17 — 26 TDD tasks, 16 commits, 96 tests), then immediately produced two follow-up patches once we tried to run it for real:

- **#18 (v1.12.1)** — the spec's assumption of a public repo was wrong; `fetch` to `api.github.com/.../releases/latest` returns 404 on a private repo, so self-update silently back-offs forever. Fixed by routing through `gh api` as a subprocess.
- **#19 (v1.13.0)** — installer didn't verify its own dependencies; a fresh install without `gh` would "succeed" but leave self-update broken. Fixed by a pre-install doctor that hard-aborts on missing required tools and disables per-platform CLI checkboxes for missing optionals.

## What we learned

### Verify the distribution model's real-world constraints before speccing the flow

The spec committed to "No auth required for public repos (60 req/hr/IP limit)" as a working assumption. The feasibility reviewer didn't catch it because the public-vs-private distinction wasn't part of the reviewed surface — I asserted "public" and everyone went with it. Only when we actually hit `/releases/latest` post-merge did `curl → 404 repo:404 releases:404` expose reality.

**Concrete fix for next time:** during spec Phase 1 (context gathering) explicitly probe the actual distribution rails — `gh repo view --json isPrivate`, `curl -I <anonymous URL>`, `git remote -v` — and record findings in the spec's "Install shapes" table. Treat "public repo" as a claim requiring evidence, not a default.

### A staged release cycle catches auth/auth-like issues before user-visible pain

We went spec → PR → merge → release in tight succession. The `/releases/latest` endpoint failure was discovered **immediately after** creating the v1.12.0 release (literal minutes later), not days. Two reasons this worked:

1. We dog-fooded by curling the endpoint the self-update hook would hit.
2. The cluster went through three tight iterations (v1.12.0 → v1.12.1 → v1.13.0) within one session instead of sitting in draft for a week.

The alternative — shipping v1.12.0 and waiting for a user to report back-off-forever — would have been much worse.

### Doctor gates belong in the installer, not deferred as OQs

The feasibility reviewer and the spec both flagged "what if `gh` is missing?" as a decision-tree entry for the runtime hook. Nobody flagged "what if `gh` is missing at install time?" The install path silently succeeded and only the post-install hook complained. This was a gap in reviewer coverage — the gates asked "can the hook execute?" but not "can the install establish the preconditions the hook depends on?"

**Fix:** add "dependency doctoring" as an explicit checklist item in the `brainstorming` / `writing-plans` coverage template for any feature that introduces new runtime external-binary dependencies.

### Single-minor-bump-per-PR rule is simpler than "bump on every commit"

The memory rule was originally stated as "Bump package.json version on every change" which I interpreted as per-commit. User clarified it's per-PR. v1.12.0 followed the corrected rule (one minor bump at PR-ready time); v1.12.1 was a clean patch; v1.13.0 a clean minor for contract widening. No interim-commit churn.

The `feedback_versioning.md` memory already stated this correctly — only the MEMORY.md summary line was ambiguous. Solution: trust the detailed memory file, not the summary.

### `git check-ignore` semantics: exit 0 = ignored, exit 1 = NOT ignored

Counterintuitive enough to trip up an initial test. `git check-ignore .symbiopowers/version.json` returns exit 0 if the path matches ignore rules, exit 1 if not. Also: **tracked files are never reported as ignored**, regardless of rules. The preflight correctly checks `exit 0 → fail`, and the test had to be rewritten to also untrack the file before adding the gitignore pattern.

### `git remote get-url` honors `url.insteadOf` rewrites; `git config --get remote.origin.url` does not

Tripped a preflight test that set up origin as `https://github.com/fake/consumer.git` with an `url.insteadOf` redirect to a local bare repo. `get-url` returned the rewritten local path → preflight classified as non-github → test failed. Fix: read the raw configured URL via `git config`. This is the correct behavior for preflight anyway — we want to classify based on what the user configured, not after test-only redirects.

## Decisions

| Decision | Rationale |
|---|---|
| `gh api` subprocess for version check instead of raw fetch | Auth transparently inherits from user's `gh auth login`. No new dependency — gh was already required for PR creation. Simpler than juggling `GITHUB_TOKEN` env vars. |
| Hard-abort on missing `gh` at install time (v1.13.0) | "Silent degradation" is worse than "loud failure." Users who install expecting self-update to work deserve a clear stop-the-world message, not a silently broken install. |
| Bump to 1.13.0 (minor) for v19 instead of patch | Install contract widened (new required dep). Existing installs with `gh` present aren't affected at runtime, but fresh installs behave differently. |
| Worktree at `.git/symbiopowers-worktree/` (not `.symbiopowers/.worktree/`) | Advisory from the adversarial reviewer: inside `.git/` it's automatically git-ignored and immune to `git clean -fdx`. No gitignore entry needed. Clean, conflict-free. |
| Ownership manifest for uninstall instead of heuristic string-matching | Makes uninstall a deterministic reverse-operation. Defends against user-edited config files, shared hooks.json content, edited gitignore blocks. Paid the cost once at install; gained predictability forever. |
| Single big PR for the feature + small follow-ups for fixes | Fine in retrospect. The feature is naturally coupled (hook + installer + uninstall all depend on each other via the manifest). Splitting would have made every sub-piece depend on unmerged work. |

## Review-gate friction points

1. **adversarial-document-reviewer** went `fail` (8 blockers) → `pass` on v2. All 8 blockers were genuine. Most-impactful catch: the "user on a long-running feature branch never sees updates" trap, which forced the redesign around `git worktree` (huge usability win).

2. **feasibility-reviewer** went `important` → `pass` after 7 required_plan_changes. Most-impactful catch: `platforms[key].install()` signature change needed to thread the manifest — plan didn't mention it explicitly, and implementing without the note would have led to a half-done refactor.

3. **What the gates missed:** neither reviewer probed the public-vs-private-repo assumption. Both accepted my assertion. Next time I'll treat distribution-channel facts as evidence-required claims.

## Follow-ups

- [ ] Windows matrix CI job for AC12 (documented in spec as deferred).
- [ ] `AGENTS.md` currently has a pre-existing uncommitted delta (missing the chore/symbiopowers-update exception paragraph that landed in `CLAUDE.md`). Sync in a separate small PR.
- [ ] `target_commitish` on GitHub Releases can return a branch name (`"main"`) instead of a SHA. Our `version.json` currently stores whatever the API returns. Non-breaking (checkout uses the tag, not the sha), but `sourceSha` field is mislabeled. Low-priority cleanup.
- [ ] Document in a CONTRIBUTING-style file that all new features touching external runtime binaries should update `bin/lib/doctor.mjs` to declare them.

## Proposed policy deltas

### PROPOSED — needs human commit

Add to `docs/conventions/` (or create it) a short note on dependency doctoring — captured so future features don't repeat the v1.12 → v1.13 round trip.

```markdown
<!-- docs/conventions/dependency-doctoring.md (new file) -->
# Dependency doctoring

Any feature that introduces a new runtime external-binary dependency
(git, gh, node, ide-specific CLIs, etc.) must update
`bin/lib/doctor.mjs`:

- If the binary is required for core functionality → add to `REQUIRED_TOOLS`.
  Installer aborts with remediation if missing.
- If the binary gates an optional path (e.g. a specific platform) → add
  to `PLATFORM_TOOLS` or an equivalent map so the UI can disable the
  corresponding selection.

Rationale: see
`docs/solutions/2026-04-20-plugin-self-update-retrospective.md` —
we shipped v1.12.0 without a doctor and immediately needed v1.13.0 to
add one after the private-repo incident exposed the silent-degradation
failure mode.
```

### PROPOSED — needs human commit

Add one bullet to `AGENTS.md` git-workflow section, parallel to the
existing `chore/symbiopowers-update` exception:

```diff
 - Specs, plans, and docs are code: they follow the same branching rules.
 - **Exception:** the `chore/symbiopowers-update` PR opened by the plugin's self-update hook in consumer projects is created as **ready-for-review** (not draft), because it represents a completed upstream release, not in-progress work.
+- **Distribution-channel claims require evidence.** When a spec asserts a fact about how the plugin is distributed (public vs private repo, auth requirements, API rate limits, etc.), include the command + output that established the fact — don't treat it as a default.
```

### PROPOSED — needs human commit

Fix pre-existing drift: `AGENTS.md` is missing the `chore/symbiopowers-update`
exception that landed in `CLAUDE.md`. One-line addition, consistent
with the "specs/plans/docs are code" policy. Ship in a separate small
PR so it's not mixed with unrelated work.

## What went well

- **26-task TDD cycle held together cleanly.** No rewrites mid-execution, each commit a working state. Feasibility gate's required changes applied before coding started, not during.
- **Immediate dog-fooding caught the auth hole** before the feature had any real-world users. Tight spec → PR → release → verify loop paid off.
- **Ownership manifest** turned out to be a bigger win than expected. AC9 (user's pre-existing `.codex/hooks.json` restored byte-identical on uninstall) worked first try because the manifest recorded exactly what the installer did.
- **`git worktree` for the update branch** (from the adversarial reviewer) is visibly superior to branch-switching. Zero user-working-tree disruption.
- **Version-bump discipline** (one bump per PR, at ready-for-review time) was easy to follow once clarified.
