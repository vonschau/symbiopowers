# Plans

Implementation plans and task breakdowns.

> This section is populated by the **writing-plans** skill.
> Files here break specs into ordered, actionable implementation steps.

## Contents

<!-- Entries are added automatically as plans are created. -->

- [2026-04-10 — context-loader subagent for deep MOC traversal](2026-04-10-context-loader-subagent.md) — 10-task decomposition of the context-loader spec: new agent file, hook edit, manifest registration, 3 skill Phase 1 directives, using-symbiopowers row, 3-platform verification, evidence artifact, final AC sweep.
- [2026-04-20 — plugin self-update + uninstall](2026-04-20-plugin-self-update.md) — 25-task decomposition: 6 pure-logic libs → worktree-based update flow → orchestrator script → SessionStart hook wiring → installer changes (manifest + backup-before-replace + Gemini auto-update + gitignore preflight) → uninstall command → round-trip integration tests → docs + version bump.
- [2026-04-21 — triage hook redesign](2026-04-21-triage-hook-redesign.md) — 13-task decomposition: rollback + platform-verify runbooks → Phase 0 + Step 0 added to 3 entry skills → `using-symbiopowers` trimmed to 443 B pointer → `evaluate-skills` deprecated + unwired → `session-start` rewritten to emit ~900 B inline classifier + single-channel per-platform → opt-in classifier fixture + wall-time smoke tests.
