# Symbio orchestrator — agent rules

## Authority

- Design spec: `docs/specs/`
- Implementation plans: `docs/plans/`
- Manifest: `orchestrator-manifest.yaml`

## Knowledge base (mandatory)

- **Entry point:** Always read `docs/_index.md` first — it is the map of the entire project context.
- **Structure:** `docs/` is a living knowledge base organized into: architecture, tech-stack, conventions, operations, domain, adr, runbooks, solutions, specs, plans.
- **Continuous maintenance:** After every code change, the `context-keeper` agent checks whether `docs/` needs updating (triggered via `post_edit` hook). The check always runs; updates happen only when warranted.
- **File size limit:** No doc file exceeds 500 lines. When a file outgrows the limit, shard it into a folder with `_index.md` + section files.

## Git workflow (mandatory)

- Baseline branches: `main`, `master`, `test` (see manifest). Never commit directly to baseline; merge via approved PR only.
- Branch prefixes: `feature/`, `fix/`, `chore/`, `release/` with short ASCII slug.
- After each commit on a working branch: if no PR exists, open a **draft** PR to the repo default baseline. After implementation and reviews, mark PR **ready for review**.
- New session: if not on a baseline branch, **ask** the user whether to continue on the current branch or create a new branch from baseline before editing files. If on a baseline branch, **create** a new branch automatically from the user task summary.
- Specs, plans, and docs are code: they follow the same branching rules.

## Execution

- Load skill `core/skills/git-workflow/SKILL.md` at session start.
- For validation fan-out, load `core/skills/validation-aggregator/SKILL.md`.
- After every code change, dispatch `core/agents/context-keeper.md` to maintain the knowledge base.
- `vendor/` contains git subtrees (superpowers, bmad) as reference/inspiration for developing our own skills and agents. They are NOT loaded or used directly as part of the plugin.
