# Retrospective — context-loader subagent branch

**Branch:** `feature/deeper-docs-context-loading`
**PR:** [SYMBIO/symbiopowers#11](https://github.com/SYMBIO/symbiopowers/pull/11)
**Commit range:** `0ae575f6..71893a5a` (5 commits)
**Related:** [spec](../specs/2026-04-10-context-loader-subagent.md) · [plan](../plans/2026-04-10-context-loader-subagent.md) · [verification artifact](2026-04-10-context-loader-verification.md)

## Context

The branch addresses a meta-problem observed across earlier sessions: agents load `docs/_index.md` and stop, never walking into section indexes even when the user prompt clearly warrants deeper context. The fix is a new `context-loader` subagent with a Read/Glob-only whitelist, an 8-step Protocol, a triviality gate, and hard budgets (≤6 files, ≤3000-token pack, p50 <10s, <5000 input tokens). It is dispatched from two layers: the `evaluate-skills` hook and Phase 1 directives in `brainstorming`/`writing-plans`/`debugging`.

## What shipped

- `agents/context-loader.md` — the subagent
- `hooks/evaluate-skills` — new 6-step checklist with `3. LOAD DEEP CONTEXT`
- `orchestrator-manifest.yaml` — agent registered
- Phase 1 dispatch directives in 3 skills
- New row in `skills/using-symbiopowers/SKILL.md` agents table
- Verification artifact with T6 Claude Code evidence + plugin-sync-lag root-cause analysis
- `package.json` 1.10.0 → 1.11.0 + mandatory version-bump section added to `docs/conventions/git.md`

## What we learned

### 1. Plugin distribution is a verification blocker, not a skill bug

AC #11 (cross-platform verification on Cursor + Codex) could not be completed on this branch. Cursor's test run returned a NON-COMPLY-looking trace (no `Agent(context-loader)` dispatch at all). At first glance this looked like a Cursor compliance failure. The deeper diagnosis showed the opposite: **every installed `symbiopowers` plugin on this machine — Claude Code marketplace cache, Cursor symlink, Codex marketplace — predates the context-loader branch**, because both install paths (marketplace cache + `bin/cli.mjs` local clone) pull from the GitHub default branch `main`, and `main` did not yet contain the agent. Cursor was correctly following the old cached hook instructions.

**Implication:** any future plugin feature that changes hook behavior or adds a new agent cannot be cross-platform-verified on a feature branch today. This is a structural gap in the plugin distribution mechanism, not a per-feature problem.

### 2. Simulated dispatch is a valid verification mode for Claude Code

T6 could not do a live `Agent(context-loader)` call either, for the same plugin-cache reason. The workaround — a general-purpose subagent reading `agents/context-loader.md` and executing the Protocol by hand with the same tool whitelist — produced the same evidence shape that a live dispatch would: the protocol steps ran, the pack was generated, budgets were respected, fixtures 2/3/4 passed, fixture 1 reached CONDITIONAL PASS. This mode is worth remembering for any future agent whose live dispatch is blocked by plugin caching.

### 3. An empty KB hides pack richness

Fixture 1 (non-trivial prompt: "I want to add real-time notifications") could only produce a CONDITIONAL PASS because the real `docs/` tree on this branch is almost entirely `<!-- TODO -->` template stubs. The Protocol correctly short-circuited into the fresh-KB branch and emitted the `mostly empty` sentinel — honest behavior, not a bug — but it also means the "does the pack surface rich excerpts on a real KB?" question is still open. A post-populate re-run after `project-init` runs on a real project is the right next verification step.

### 4. Version bumps must be part of the feature PR

I forgot to bump `package.json` from 1.10.0 even though this is a minor-level change (new subagent, non-breaking). The user had to remind me. Rationale for making this mandatory: the plugin distribution — both the Claude Code marketplace cache and `bin/cli.mjs` consumers — relies on version pinning, so a missed bump means installed plugins silently stay on the old release. This rule is now documented in `docs/conventions/git.md` and enforced in my agent memory.

### 5. Three things named "docs" are being conflated

This was surfaced during the branch but deliberately deferred. The current `docs/` folder conflates three separate concerns:

- **Template source** for `project-init`'s Phase 1 scaffolding (currently hardcoded inside `skills/project-init/SKILL.md` as a code block)
- **Symbiopowers' own dev docs** (architecture, conventions, plans, specs, solutions for this repo itself)
- **Test fixtures** for any future verification of skills/agents that walk `docs/`

On this branch the conflation showed up as: fixture 1's "non-trivial" test ran against symbiopowers' own mostly-template dev docs because there's no separate fixture KB to point it at. A separate refactor PR should split these. Scope note recorded in the PR description under "Deferred work".

### 6. No test suite is a real gap

`package.json` has no `test` script. There is no linter, type checker, or CI workflow configured in this repo. This is defensible for a markdown-heavy plugin distribution repo, but it means verification is entirely structural (grep + file reads) + behavioral (simulated dispatch of subagents reading the files). The `verification-before-completion` skill's checklist adapted to this correctly, but the gap is worth naming explicitly: no automated safety net will catch regressions in skill instructions, agent wiring, or hook scripts. This raises the bar for every PR review and every retrospective.

## Decisions

| Decision | Rationale |
|----------|-----------|
| Defer AC #11 (Cursor + Codex) to a follow-up PR rather than blocking this one | Root cause is plugin distribution, not agent design. Blocking this PR would just mean merging nothing until `--ref` lands, which is circular — the `--ref` fix itself can't be cross-platform tested without the same mechanism. |
| Defer AC #7 re-run to a separate future moment (after KB population) | The protocol and pack shape are verified correct. Excerpt-richness on a real populated KB is a re-verification, not a prerequisite for shipping the agent. |
| Document the version-bump rule in `docs/conventions/git.md` rather than only in agent memory | Memory is per-agent-session; `docs/conventions` is the shared source of truth. The rule should apply to every future contributor and every future session. |
| Bundle the `T9` verification artifact and the plan/spec into this PR despite spec scope not listing them | Plan T10 allowlist clause explicitly covers "specs, plans, and docs are code" hygiene files. Not scope creep. |
| Mark PR ready-for-review before cross-platform verification completes | The AC status table is honest (PASS / CONDITIONAL / DEFERRED) and the root-cause analysis is in the PR description. A reviewer can make an informed call. |

## Follow-ups

1. **New PR — install-from-branch mechanism.** Add `npx symbiopowers install --ref <branch-or-tag>` to `bin/cli.mjs`. Pass `--branch` to `git clone` and remember the ref for `git pull`. This unblocks cross-platform verification for every future plugin change, not just context-loader.
2. **New PR — Cursor + Codex fixtures against dev plugin.** Once the `--ref` flag lands, publish a dev version (1.11.1-dev or similar), install it into a scratch project on both platforms, re-run fixture 1 + fixture 2, capture real tool-call traces, formally close AC #11.
3. **New PR — `docs/` three-way refactor.** Separate template source / dev docs / test fixtures. Externalize the `project-init` Phase 1 tree to `templates/project-docs/` (or keep inline but rename for clarity), move test fixtures to `tests/fixtures/` or `__tests__/fixtures/`, and populate symbiopowers' own `docs/` with real content. Resolve `docs/superpowers/` historical subfolder at the same time.
4. **AC #7 re-verification.** After (3) gives fixture 1 a populated KB, re-run and upgrade CONDITIONAL PASS → PASS (or document why it still cannot reach full pass).
5. **Consider:** a minimal test harness. Even a tiny shell-based test that lints hook scripts, validates frontmatter on agent files, and checks that all `Skill(...)` references resolve to existing skill directories would catch a class of regressions the current structural grep-based verification does not.

## Policy changes (proposed)

None this round. The mandatory version-bump rule was already applied in-session by direct user instruction and is now in `docs/conventions/git.md` — no separate policy diff needed.

## Cross-links

- PR description on [#11](https://github.com/SYMBIO/symbiopowers/pull/11) references this retrospective implicitly via the verification artifact
- Memory record: `feedback_versioning.md` (per-agent-session reinforcement of the version-bump rule)
