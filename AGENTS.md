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
- **Exception:** the `chore/symbiopowers-update` PR opened by the plugin's self-update hook in consumer projects is created as **ready-for-review** (not draft), because it represents a completed upstream release, not in-progress work.
- **Distribution-channel claims require evidence.** When a spec asserts a fact about how the plugin is distributed (public vs private repo, auth requirements, API rate limits, etc.), include the command + output that established the fact (e.g. `gh repo view --json isPrivate`, `curl -I <anon URL>`) — don't treat it as a default. See [`docs/solutions/2026-04-20-plugin-self-update-retrospective.md`](docs/solutions/2026-04-20-plugin-self-update-retrospective.md).
- **Operational comments in code expire.** If code carries a `# KNOWN BUG`, `# WORKAROUND`, or `# TODO` comment that predates the current feature branch, verify the claim empirically before building on top of it. When you verify, update the comment with the new evidence and date, or remove the workaround. Two incidents (private-repo assumption for self-update; `systemMessage` channel inversion for triage hook) shipped bugs because comments outlived their accuracy. See [`docs/solutions/2026-04-21-triage-hook-redesign-retrospective.md`](docs/solutions/2026-04-21-triage-hook-redesign-retrospective.md).

## Execution

- Load skill `skills/git-workflow/SKILL.md` at session start.
- For validation fan-out, load `skills/validation-aggregator/SKILL.md`.
- After every code change, dispatch `agents/context-keeper.md` to maintain the knowledge base.
- `vendor/` is gitignored — used only locally for reference/inspiration. NOT part of the repository or plugin output.
