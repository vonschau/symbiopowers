# Solutions

Retrospective analyses of completed work.

> This section is populated by the **compound-retrospective** skill.
> Files here capture what was built, what worked, what didn't, and lessons learned.

## Contents

<!-- Entries are added automatically as retrospectives are completed. -->

- [2026-04-10 — context-loader subagent verification](2026-04-10-context-loader-verification.md) — platform verification evidence for the context-loader subagent: Claude Code fixtures complete (T6), Cursor and Codex pending user handoff (T7/T8).
- [2026-04-10 — context-loader branch retrospective](2026-04-10-context-loader-branch-retrospective.md) — lessons from shipping PR #11: plugin sync lag, simulated dispatch, version-bump discipline, three-way docs conflation.
- [2026-04-20 — plugin self-update retrospective](2026-04-20-plugin-self-update-retrospective.md) — PRs #17/#18/#19, releases v1.12.0/v1.12.1/v1.13.0: public-vs-private repo assumption shipped silent-fail, staged release cycle caught it minutes later, doctor gate added in v1.13.0. Proposed policy deltas: dependency-doctoring convention + distribution-channel-claims-require-evidence bullet.
- [2026-04-21 — Cursor plugin path retrospective](2026-04-21-cursor-plugin-path-retrospective.md) — PR #23, v1.13.3: installer shipped a symlink at `<project>/.cursor/plugins/symbiopowers` that Cursor never scans. Fixed by symlinking into `~/.cursor/plugins/local/` instead. Second instance of the distribution-channel-claims-require-evidence class.
- [2026-04-21 — additionalContext vs systemMessage verification](2026-04-21-additionalcontext-verification.md) — empirical reproducer showing `systemMessage` is dropped and `additionalContext` is honored in current Claude Code CLI (contra the old `# KNOWN BUG` comment in hooks/session-start referencing issue #16538). Evidence backing the triage-hook-redesign spec's single-channel decision.
