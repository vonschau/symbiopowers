---
name: project-init
description: |
  Initialize or refresh the symbiopowers knowledge base for a project. Runs in two modes: (1) Full init when docs/_index.md is missing — scaffolds the directory tree, deep-scans the project, populates every doc file. (2) Refresh when docs/ already exists — audits for gaps, updates stale content, ensures settings and CLAUDE.md are current. Idempotent — safe to run repeatedly. Examples: <example>Context: New project with no docs/ directory. user: "Initialize symbiopowers" assistant: I'll scaffold the docs/ structure, scan your codebase, and populate the knowledge base with everything I discover. <commentary>Full init from scratch — all phases run sequentially.</commentary></example> <example>Context: Project already initialized, user wants to update. user: "/project-init" assistant: Knowledge base exists. I'll audit for gaps, sync with codebase changes, and ensure settings are current. <commentary>Refresh mode — incremental, not destructive.</commentary></example>
---

# Project init

## Overview

**Purpose:** Bootstrap or refresh the symbiopowers knowledge base. On first run, it creates everything from scratch. On subsequent runs, it audits, fills gaps, and ensures settings stay in sync with the plugin.

**Core principle:** Discover first, write second. Every doc file must contain real, concrete information about THIS project — never placeholder text or generic templates.

**Announce at start:**
- First init: "This project hasn't been initialized with symbiopowers yet. I'm running project-init to build the knowledge base."
- Refresh: "Knowledge base exists. I'm auditing for gaps and ensuring settings are current."

## When this runs

- Automatically: session-start hook detects no `docs/_index.md`
- Manually: user requests initialization or refresh
- Re-run: user explicitly invokes `/project-init` on an already-initialized project

## Mode detection

Check for `docs/_index.md`:
- **Missing** → Full init (Phase 1–5)
- **Exists** → Refresh mode (Phase R)

## Phase 1: Scaffold docs/ structure

Create the full directory tree. Every file starts empty — Phase 3 fills them.

```
docs/
  _index.md
  architecture/
    _index.md
    context.md
    containers.md
    components/
      _index.md
    crosscutting.md
    data-model.md
  tech-stack/
    _index.md
    runtime.md
    frameworks.md
    databases.md
    infrastructure.md
    tooling.md
  conventions/
    _index.md
    coding-standards.md
    testing.md
    git.md
    api-design.md
    code-review.md
  operations/
    _index.md
    integrations.md
    deployment.md
    monitoring.md
    environments.md
  domain/
    _index.md
    glossary.md
    business-rules.md
    user-journeys.md
  adr/
    _index.md
    template.md
  runbooks/
    _index.md
    onboarding.md
    debugging.md
    incident-response.md
  specs/
    _index.md
  plans/
    _index.md
  solutions/
    _index.md
  inputs/
    _index.md
```

Create all directories and files in a single pass. Do not commit yet.

## Phase 2: Deep scan the project

Scan systematically in this order. Record findings as structured notes — you will use them in Phase 3.

### 2.1 Package manifests
Read `package.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`, `composer.json`, `Gemfile`, `pom.xml`, `build.gradle`, or equivalent. Extract: language, framework, version, dependencies, scripts/commands.

### 2.2 Configuration files
Read: `tsconfig.json`, `.eslintrc*`, `.prettierrc*`, `docker-compose*.yml`, `Makefile`, `Dockerfile*`, CI/CD configs (`.github/workflows/`, `.gitlab-ci.yml`, `Jenkinsfile`, `.circleci/`), `nx.json`, `turbo.json`, `lerna.json`.

### 2.3 Source structure
Run `ls -R` (or glob) on the source root. Identify: entry points, module boundaries, layering (controllers/services/repos), monorepo vs single-app, shared libraries.

### 2.4 Database and migrations
Look for: migration directories, ORM config (Prisma, TypeORM, Drizzle, Alembic, Django migrations, ActiveRecord), raw SQL schemas, seed files.

### 2.5 API definitions
Look for: OpenAPI/Swagger specs, GraphQL schemas (`.graphql`, `schema.gql`), route registration files, RPC proto files.

### 2.6 Environment and services
Read: `.env.example`, `.env.template`, `docker-compose*.yml` service definitions. List external integrations (databases, caches, queues, third-party APIs).

### 2.7 Existing documentation
Read: `README.md`, `CONTRIBUTING.md`, `ARCHITECTURE.md`, any `docs/` content, inline `@module` or `@package` JSDoc/docstring headers.

### 2.8 Git history
Run `git log --oneline -30` and `git shortlog -sn --no-merges` to identify active areas and contributors.

### 2.9 Tests
Identify: test runner (Jest, Vitest, pytest, Go test, etc.), test directory structure, coverage config, test commands from package manifest.

## Phase 3: Populate the knowledge base

Fill every file created in Phase 1 with real content from Phase 2 findings. Apply these rules:

### Frontmatter (required on every file)

```yaml
---
title: <descriptive title>
status: current
last_verified: <today's date YYYY-MM-DD>
related:
  - <relative path to related doc>
  - <another related doc>
---
```

### Content rules

1. **Write facts, not aspirations.** Document what exists today.
2. **Use tables for structured data.** Tech stack, environment variables, and commands are best as tables.
3. **Link between docs.** Every `_index.md` must link to all files in its directory.
4. **Stay under 500 lines per file.** If a section is too large, split into a subdirectory with its own `_index.md`.
5. **Mark gaps explicitly.** If Phase 2 found no data for a section, write `> TODO: No [X] detected. Update when [X] is added.` rather than leaving the file empty.
6. **C4 model for architecture.** `context.md` = L1 (system + actors), `containers.md` = L2 (runtime units), `components/_index.md` = L3 overview.
7. **ADR template.** Populate `adr/template.md` with MADR 4.0 format. Populate `adr/_index.md` with a log table (initially empty).

### Root _index.md

This is the most important file. Structure it as:

```markdown
---
title: <Project Name> — Knowledge Base
status: current
last_verified: <date>
---

# <Project Name>

> One-paragraph project summary.

## Quick reference

| Item | Value |
|------|-------|
| Language | ... |
| Framework | ... |
| Build | `<command>` |
| Test | `<command>` |
| Lint | `<command>` |

## Knowledge base map

- [Architecture](architecture/_index.md) — system context, containers, components
- [Tech stack](tech-stack/_index.md) — languages, frameworks, infrastructure
- [Conventions](conventions/_index.md) — coding standards, testing, git, API design
- [Operations](operations/_index.md) — deployment, monitoring, environments
- [Domain](domain/_index.md) — glossary, business rules, user journeys
- [ADRs](adr/_index.md) — architecture decision records
- [Runbooks](runbooks/_index.md) — onboarding, debugging, incidents
- [Specs](specs/_index.md) — feature specifications
- [Plans](plans/_index.md) — implementation plans
- [Solutions](solutions/_index.md) — solution designs
- [Inputs](inputs/_index.md) — user-provided materials, briefs, references, assets
```

## Phase 4: Create or update project CLAUDE.md

If the project root has no `CLAUDE.md`, create one. If one exists, **prepend** the symbiopowers section (it must be the first thing the agent reads — do not bury it at the bottom).

Also create `AGENTS.md` as a symlink to `CLAUDE.md` (for Cursor, Codex, and other tools):
```bash
ln -sf CLAUDE.md AGENTS.md
```

### Required CLAUDE.md content

The generated CLAUDE.md MUST be **short, imperative, and front-loaded with rules**. Research shows CLAUDE.md under 150 lines with imperative language achieves 94% compliance — long, descriptive documents get ignored. Fill in all `<placeholders>` from Phase 2 findings.

```markdown
# <Project Name>

## Commands
<build command> — build
<test command> — run tests
<lint command> — lint
<dev command> — start dev server

## Rules — NEVER break these

- NEVER edit files without creating a branch first. Branch prefixes: `feature/`, `fix/`, `chore/`, `release/`.
- NEVER commit to main, master, or test directly.
- NEVER write production code without a failing test first (TDD: red → green → refactor).
- NEVER claim a task is done without running tests and verifying the result.
- ALWAYS read `docs/_index.md` before starting work — it maps the entire project.
- ALWAYS create a draft PR after your first commit on a working branch.
- AFTER every code change, check if `docs/` needs updating.

## Workflow — follow for every task

1. **Orient:** Read `docs/_index.md`. Check current branch. Create a working branch if on main/master/test.
2. **Clarify:** If requirements are unclear or this is a new feature, ask questions first. Do not assume.
3. **Plan:** Before writing code, state what files you will change, what tests you will write, and in what order. For complex tasks, write the plan to `docs/plans/`.
4. **Test first:** Write a failing test. Watch it fail. Write the minimal code to pass. Refactor.
5. **Commit often:** Small commits with descriptive messages. Open a draft PR after the first commit.
6. **Verify:** Run tests. Check the build. Only then say "done".
7. **Update docs:** If you changed architecture, APIs, integrations, or conventions — update `docs/`.

## Conventions

<List 5-7 conventions in imperative form. Example:>
<- Always use `@/*` path alias for imports from `src/`.>
<- Styled-components definitions go in `src/style/`.>
<- All UI text is Czech (`lang="cs"`).>
```

Fill in ALL placeholders with real values from Phase 2. Remove any commands that don't exist. The entire CLAUDE.md should be **under 80 lines**.

## Phase 4b: Create .claude/settings.json (hook-based enforcement)

Create `.claude/settings.json` in the project root. This registers hooks that enforce the workflow deterministically — even when the agent would otherwise skip CLAUDE.md rules.

```json
{
  "hooks": {
    "UserPromptSubmit": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PLUGIN_ROOT/hooks/evaluate-skills\"",
            "timeout": 10000
          }
        ]
      }
    ],
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PLUGIN_ROOT/hooks/guard-baseline\"",
            "timeout": 5000
          }
        ]
      }
    ]
  }
}
```

If Cursor is detected (`.cursor/` or `.cursor-plugin/` directory exists), also create `.cursor/rules/symbiopowers.mdc` with a rule that references the CLAUDE.md workflow and points to the knowledge base.

Also create `.codex/hooks.json` for Codex support. Codex uses the same event names as Claude Code:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "\"$CODEX_PLUGIN_ROOT/hooks/session-start\"",
            "timeout": 30
          }
        ]
      }
    ],
    "UserPromptSubmit": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "\"$CODEX_PLUGIN_ROOT/hooks/evaluate-skills\"",
            "timeout": 10
          }
        ]
      }
    ],
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "\"$CODEX_PLUGIN_ROOT/hooks/guard-baseline\"",
            "timeout": 5
          }
        ]
      }
    ]
  }
}
```

**Note:** Codex timeouts are in seconds (not milliseconds). Codex reads hooks from `.codex/hooks.json` at the repo level.

This ensures:
- **Every user message** triggers a skill evaluation checklist before the agent responds
- **git commit/push on main/master/test** is deterministically blocked (exit code 2)

**Platform hook event mapping:**

| Event | Claude Code | Cursor | Codex |
|-------|-------------|--------|-------|
| Session start | `SessionStart` | `sessionStart` | `SessionStart` |
| User prompt | `UserPromptSubmit` | `beforeSubmitPrompt` | `UserPromptSubmit` |
| Before tool | `PreToolUse` | `preToolUse` | `PreToolUse` |

## Phase R: Refresh mode (when docs/_index.md already exists)

When the knowledge base already exists, do NOT re-scaffold from scratch. Instead, audit and update incrementally.

### R1: Audit docs/ structure

Compare the existing `docs/` tree against the Phase 1 template. For every missing directory or file:
- Create it
- Populate it using the same rules as Phase 3

For every existing file:
- Check if content is just a TODO marker or empty — if so, attempt to populate from current codebase
- Check `last_verified` date — if older than 30 days, re-verify content against codebase and update the date

Do NOT overwrite existing content that has been manually curated. Only fill gaps and fix stale data.

### R2: Re-scan the project

Run the same Phase 2 scan steps. Compare findings against what's already documented in `docs/`. Update docs where the codebase has diverged (e.g., new dependencies, changed commands, new directories).

### R3: Verify CLAUDE.md / AGENTS.md

1. Check `CLAUDE.md` exists in project root. If missing, create it per Phase 4 rules.
2. If it exists, verify it contains the symbiopowers workflow section (Commands, Rules, Workflow, Conventions). If the section is missing or outdated, update it.
3. Check `AGENTS.md` is a symlink to `CLAUDE.md`. If missing or broken, recreate: `ln -sf CLAUDE.md AGENTS.md`.
4. Verify commands listed in CLAUDE.md still work (e.g., build, test, lint commands match package.json scripts).

### R4: Verify settings

1. Check `.claude/settings.json` exists and contains the UserPromptSubmit and PreToolUse hooks per Phase 4b. If missing or outdated, create/update it.
2. Check `.codex/hooks.json` exists with SessionStart, UserPromptSubmit, and PreToolUse hooks. If missing or outdated, create/update it.
3. Check `.cursor/rules/` or equivalent Cursor config exists if this is also a Cursor project. If `.cursor-plugin` or `.cursor` directory exists, ensure rules are consistent.

### R5: Report

Summarize what was found and what was updated:
- Files created (newly missing from template)
- Files updated (stale content refreshed)
- Settings created or updated
- CLAUDE.md changes
- "No changes needed" if everything is current

### R6: Commit (if changes were made)

If any files were created or updated:
1. Create a branch: `git checkout -b chore/symbiopowers-refresh` (or use the current working branch if already on one)
2. Commit with message: `chore: refresh symbiopowers knowledge base`
3. Create or update a draft PR

If no changes were needed, skip this step entirely.

## Completion checklist

Before finishing, verify:

- [ ] Every file in the Phase 1 tree exists and has content (even if just a TODO marker)
- [ ] `docs/_index.md` links to all section `_index.md` files
- [ ] Every file has valid YAML frontmatter
- [ ] No file exceeds 500 lines
- [ ] Project `CLAUDE.md` references `docs/_index.md`
- [ ] `.claude/settings.json` exists with UserPromptSubmit and PreToolUse hooks
- [ ] All discovered commands are documented and tested for correctness

## Phase 5: Branch, commit, and PR

Initialization MUST happen on its own branch with a clean PR:

1. **Create branch:** `git checkout -b feature/symbiopowers-init` from the current baseline branch.
2. **Commit all changes:** `docs/` tree + `CLAUDE.md` in a single commit with message: `feat: initialize symbiopowers knowledge base`.
3. **Create a draft PR** to the baseline branch with title: `feat: initialize symbiopowers knowledge base` and a summary listing what was discovered.
4. **Switch back** to the baseline branch.
5. **Announce completion** to the user: "Knowledge base initialized on branch feature/symbiopowers-init. Draft PR created. Now proceeding with your original request."

## Rules

1. **Never write generic content.** Every sentence must be traceable to something found in Phase 2.
2. **Run the full scan.** Do not skip Phase 2 steps even if the project looks simple.
3. **Own branch, own PR.** Init goes in `feature/symbiopowers-init`, never on baseline. Refresh uses `chore/symbiopowers-refresh` or the current working branch.
4. **Respect existing docs.** If the project already has documentation, incorporate it rather than replacing it. In refresh mode, never overwrite curated content — only fill gaps.
5. **Idempotent.** This skill is safe to run multiple times. First run does full init; subsequent runs audit and fill gaps. Never destructive.
6. **Return to user's task.** After initialization, switch to baseline and proceed with whatever the user originally asked.

## Anti-patterns

- **Skeleton files with only headings** — Every file must have substantive content or an explicit TODO with reason.
- **Copying README verbatim** — Synthesize and restructure information; do not duplicate.
- **Inventing architecture** — Document what you find, not what you think should exist.
- **Skipping git history** — Commit history reveals what is actively changing and who owns what.
- **Giant monolithic docs** — If any file approaches 500 lines, split it immediately.

## Integration

**Receives from:**
- `session-start` hook — automatic trigger when `docs/_index.md` is missing
- User — manual trigger via `/project-init` for refresh

**Feeds into:**
- `context-keeper` agent — takes over ongoing maintenance of docs/
- `git-workflow` skill — the commit and PR for init follows standard branch rules
- All other skills — they depend on docs/ existing and being accurate
