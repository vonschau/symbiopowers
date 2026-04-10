---
name: using-symbiopowers
description: |
  Gateway skill — auto-loaded at session start via hook.
  Teaches the agent how to discover and use all symbiopowers skills.
  <example>
  This skill is injected automatically. You do not invoke it manually.
  </example>
---

# Using Symbiopowers

You have **symbiopowers** installed — an enterprise orchestration layer that provides skills, agents, and a living knowledge base for disciplined development.

## Instruction priority

1. **User instructions** — always highest priority
2. **Skill instructions** — when a skill is loaded, follow it precisely
3. **AGENTS.md / CLAUDE.md** — project-level rules
4. **Default behavior** — only when nothing above applies

## First-time initialization

If `docs/_index.md` does not exist in the project, the project has **not been initialized**. You MUST invoke `project-init` before doing anything else. This scaffolds the knowledge base and deeply scans the project.

## How to use skills

Skills are invoked via the **Skill tool**. Each skill lives in `skills/<name>/SKILL.md`.

**Rule: If you think there is even a 1% chance a skill might apply to the current task, you MUST invoke it.** Do not skip skills to save time. The cost of missing a skill is far higher than the cost of loading one unnecessarily.

## Available skills

### Setup skills

| Skill | When to use |
|-------|-------------|
| `project-init` | **Auto-triggered on first use.** Scaffolds docs/, deep-scans project, populates knowledge base, creates CLAUDE.md. |

### Workflow skills

| Skill | When to use |
|-------|-------------|
| `git-workflow` | **Always loaded at session start.** Branch creation, PR lifecycle, baseline protection. |
| `brainstorming` | User wants to explore a new feature, architectural decision, or unclear requirement. |
| `writing-plans` | An approved spec exists and needs to be decomposed into tasks. |
| `executing-plans` | A plan exists and the user wants to execute it (single-session). |
| `subagent-driven-development` | A plan exists and tasks should be executed by isolated subagents with two-stage review. |
| `dispatching-parallel-agents` | 3+ independent tasks exist that can run in parallel. |
| `finishing-a-development-branch` | Work on a branch is done — time for tests, PR, retrospective. |

### Quality skills

| Skill | When to use |
|-------|-------------|
| `test-driven-development` | Writing new functionality — RED → GREEN → REFACTOR. |
| `debugging` | A bug needs investigation — reproduce → isolate → root cause → fix. |
| `verification-before-completion` | Before claiming any task is "done" — verify with fresh evidence. |
| `requesting-code-review` | Code is ready for review — dispatch reviewer with structured context. |
| `receiving-code-review` | Review feedback received — process rigorously, no performative responses. |
| `using-git-worktrees` | Need isolated workspace for parallel work without branch switching. |

### Orchestration skills

| Skill | When to use |
|-------|-------------|
| `validation-aggregator` | Post-implementation — fan out to pillar agents for quality review. |
| `compound-retrospective` | After shipping — capture lessons, propose policy diffs. |

## Available agents

Agents are specialized reviewers dispatched by skills or the orchestrator:

| Agent | Role |
|-------|------|
| `context-keeper` | After every code change — checks if docs/ knowledge base needs updating. |
| `code-reviewer` | Code review: plan alignment, quality, architecture, test coverage. |
| `context-loader` | Before non-trivial prompts and reasoning-heavy skills — walks docs/ MOC and returns a relevance-filtered context pack. |
| `adversarial-document-reviewer` | Gate: stress-tests specs for contradictions, assumptions, gaps. |
| `feasibility-reviewer` | Gate: validates plan against repo reality, toolchain, buildability. |
| `product-lens-reviewer` | Gate: checks plan alignment with PRD scope and metrics. |
| `quality-architecture-lead` | Pillar: layering, conventions, coupling, "AI slop" signals. |
| `testing-correctness-lead` | Pillar: TDD alignment, assertion quality, adversarial test angles. |
| `security-lead` | Pillar: OWASP, secrets, supply-chain, agentic risks. |
| `accessibility-lead` | Pillar: WCAG 2.1 AA with confidence thresholds. |
| `documentation-lead` | Pillar: link rot, terminology drift, API/docs coherence. |

## Knowledge base

The project maintains a living knowledge base under `docs/`. Read `docs/_index.md` as your entry point — it maps all sections: architecture, tech-stack, conventions, operations, domain, ADRs, runbooks, specs, plans, solutions, and inputs.

`docs/inputs/` contains user-provided materials — briefs, reference docs, screenshots, assets. Only read specific files from it when the user explicitly tells you which ones to use.

After every code change, `context-keeper` checks whether docs need updating. This is enforced, not optional.

## Red flags — when you are probably skipping a skill

| Signal | Skill you should load |
|--------|-----------------------|
| Writing code without a plan | `writing-plans` or `brainstorming` |
| Writing code without tests first | `test-driven-development` |
| "Quick fix" for a bug without understanding it | `debugging` |
| Claiming "done" without running verification | `verification-before-completion` |
| Committing directly to main/master | `git-workflow` |
| Merging without review | `requesting-code-review` |
| Finishing a branch without retrospective | `finishing-a-development-branch` |
| Changing code without checking docs impact | `context-keeper` agent |

## Platform tool mapping

| Concept | Claude Code | Cursor | Codex | Gemini CLI |
|---------|-------------|--------|-------|------------|
| Invoke skill | `Skill` tool | `Skill` tool | `Skill` tool | `/skill` command |
| Track tasks | `TodoWrite` tool | `TodoWrite` tool | `TodoWrite` tool | manual tracking |
| Subagent | `Agent` tool | `Agent` tool | `Agent` tool | not available |
| Read file | `Read` tool | `Read` tool | `Read` tool | `Read` tool |
