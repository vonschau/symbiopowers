# Hooks semantics (cross-platform)

Map platform-specific hooks to these intents:

| Intent | When | Action | Current realization |
|--------|------|--------|---------------------|
| pre_write | Before editing secrets-prone files | Block if path matches `.env`, `*.pem`, known credential files | Aspirational — not wired on any platform yet |
| pre_commit | Before git commit | Run repo lint/test script if defined in package.json | Aspirational — not wired on any platform yet |
| post_edit | After meaningful code changes | Dispatch the `context-keeper` agent to check whether `docs/` needs updating | **Skill checklist**: Step 6 of `skills/finishing-a-development-branch` runs context-keeper against the full branch diff (`git diff <baseline>...HEAD`); ad-hoc mid-branch dispatch is encouraged on structural changes (new modules, API/schema shifts, new domain terms). Intentionally **not** a per-edit Claude Code / Cursor / Codex hook — see "Why no real post_edit hook?" below. |
| post_implement | After task claims completion | Run the `validation-aggregator` skill | Aspirational — currently invoked manually from skills that need it |

## Why no real post_edit hook?

A platform-level `PostToolUse` hook on `Edit|Write|MultiEdit` would inject a system reminder after every file write. In practice:

- Most edits are minor (typos, formatting, intra-function refactors) — context-keeper would correctly produce an empty "Updated" report and waste a turn.
- Context-keeper does its own `git diff`, so batching multiple edits into one dispatch loses no information.
- Per-turn `Stop` hook injection is similarly chatty — it fires on every reply, not just code-change replies.
- Wiring it as Step 6 of the branch-finishing skill makes the dispatch deterministic, auditable, and easy to extend (the same step can also commit doc updates before the retrospective is written).

The skill-checklist pattern is the **canonical** way to realize the `post_edit` intent in symbiopowers. It is not a fallback.

## Hook weight: post_edit vs post_implement

- **post_edit** is a **lightweight check** — scan branch changes, possibly append a line or two to `docs/`. Runs once per branch finish (and any time the operator notices structural drift).
- **post_implement** triggers a **heavy review** — linters, tests, architecture checks. Runs only when a task claims completion.

The two intents are complementary: `post_edit` keeps the knowledge base fresh at branch boundaries, while `post_implement` validates correctness at task boundaries.
