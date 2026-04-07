# Symbio orchestrator — agent rules

## Authority

- Design spec: `docs/superpowers/specs/2026-04-07-enterprise-orchestrator-plugin-design.md`
- Implementation plan: `docs/superpowers/plans/2026-04-07-enterprise-orchestrator-plugin.md`
- Manifest: `orchestrator-manifest.yaml`

## Git workflow (mandatory)

- Baseline branches: `main`, `master`, `test` (see manifest). Never commit directly to baseline; merge via approved PR only.
- Branch prefixes: `feature/`, `fix/`, `chore/`, `release/` with short ASCII slug.
- After each commit on a working branch: if no PR exists, open a **draft** PR to the repo default baseline. After implementation and reviews, mark PR **ready for review**.
- New session: if not on a baseline branch, **ask** the user whether to continue on the current branch or create a new branch from baseline before editing files. If on a baseline branch, **create** a new branch automatically from the user task summary.
- Specs, plans, and docs are code: they follow the same branching rules.

## Execution

- Load skill `core/skills/git-workflow/SKILL.md` at session start.
- For validation fan-out, load `core/skills/validation-aggregator/SKILL.md`.
- `vendor/` contains git subtrees (superpowers, bmad) as reference/inspiration for developing our own skills and agents. They are NOT loaded or used directly as part of the plugin.
