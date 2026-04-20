# Specs

Feature specifications and design documents.

> This section is populated by the **brainstorming** skill.
> Files here capture requirements, constraints, and proposed approaches before implementation begins.

## Contents

<!-- Entries are added automatically as specs are created. -->

- [2026-04-10 — context-loader subagent for deep MOC traversal](2026-04-10-context-loader-subagent.md) — every non-trivial prompt triggers a filtered walk of the `docs/` MOC before reasoning.
- [2026-04-20 — plugin self-update + uninstall](2026-04-20-plugin-self-update.md) — weekly version check via SessionStart hook; auto-opens a ready-for-review PR in the consumer project on new release; `npx symbiopowers uninstall` companion.
