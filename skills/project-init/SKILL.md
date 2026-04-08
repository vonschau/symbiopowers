---
name: project-init
description: |
  First-time initialization of the symbiopowers knowledge base for a project. Triggered automatically when session-start detects no docs/_index.md. Scaffolds the full docs/ directory tree, deep-scans the project to discover its tech stack, architecture, and conventions, then populates every doc file with real project data. Examples: <example>Context: New project with no docs/ directory. user: "Initialize symbiopowers" assistant: I'll scaffold the docs/ structure, scan your codebase, and populate the knowledge base with everything I discover. <commentary>Full init from scratch — all four phases run sequentially.</commentary></example> <example>Context: session-start hook detected missing docs/_index.md. assistant: This project hasn't been initialized yet. Running project-init to build the knowledge base. <commentary>Automatic trigger — no user prompt needed.</commentary></example>
---

# Project init

## Overview

**Purpose:** Bootstrap the entire symbiopowers knowledge base for a project that has never been initialized. After this skill completes, every subsequent session starts with a rich, accurate `docs/_index.md` that maps the project.

**Core principle:** Discover first, write second. Every doc file must contain real, concrete information about THIS project — never placeholder text or generic templates.

**Announce at start:** "This project hasn't been initialized with symbiopowers yet. I'm running project-init to build the knowledge base."

## When this runs

- Automatically: session-start hook detects no `docs/_index.md`
- Manually: user requests initialization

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

This ensures:
- **Every user message** triggers a skill evaluation checklist before the agent responds
- **git commit/push on main/master/test** is deterministically blocked (exit code 2)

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
3. **Own branch, own PR.** Init goes in `feature/symbiopowers-init`, never on baseline.
4. **Respect existing docs.** If the project already has documentation, incorporate it rather than replacing it.
5. **This skill runs once per project.** Subsequent maintenance is handled by `context-keeper`.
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

**Feeds into:**
- `context-keeper` agent — takes over ongoing maintenance of docs/
- `git-workflow` skill — the commit and PR for init follows standard branch rules
- All other skills — they depend on docs/ existing and being accurate
