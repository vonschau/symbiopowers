---
name: writing-plans
description: |
  Use after a spec has been approved to decompose it into a concrete, ordered implementation plan with bite-sized tasks. Produces a plan document under docs/ that any developer (human or agent) can follow without needing additional context. Examples: <example>Context: Approved spec for adding webhook support. user: "Write an implementation plan for the webhook spec" assistant: I'll read the spec, identify the file structure needed, then break this into tasks that each take 2-5 minutes. The plan goes under docs/plans/. <commentary>Plan decomposition is a distinct step from spec writing.</commentary></example> <example>Context: Large spec covering auth + permissions. user: "Plan this out" assistant: This spec has two natural phases — auth mechanism first, then permission layer on top. I'll split into two plan files so each can be executed independently. <commentary>Large specs get split into multiple plans, not one giant plan.</commentary></example>
---

# Writing plans

## Overview

**Purpose:** Transform approved specifications into ordered, actionable implementation plans where each task is small enough to complete in a single focused session (2-5 minutes per task).

**Core principle:** A good plan eliminates decision-making during execution. The developer should be able to follow it mechanically without re-reading the spec.

**Announce at start:** "I'm using the writing-plans skill to decompose this spec into implementation tasks."

## When to use

- After a spec passes the `adversarial-document-reviewer` gate
- When resuming stalled work that lacks a clear next-step breakdown
- When a large PR needs to be split into reviewable chunks

## When NOT to use

- Before a spec exists (use `brainstorming` first)
- For exploratory work where the path is genuinely unknown
- For single-file, single-function changes that need no plan

## Workflow

### Step 1: Read the spec thoroughly

- **Load deep context first.** Dispatch `context-loader` with the spec path and task summary. Use the returned pack to understand surrounding architecture and conventions before decomposing tasks.
- Identify all deliverables (files, APIs, migrations, tests, docs)
- Note dependencies between deliverables
- Flag anything the spec leaves ambiguous — resolve with the user now, not during execution

### Step 2: Define file structure

Before writing any tasks, lay out the **complete file tree** of changes:

```
Files to CREATE:
  src/webhooks/handler.ts
  src/webhooks/types.ts
  tests/webhooks/handler.test.ts

Files to MODIFY:
  src/routes/index.ts        (add webhook routes)
  src/config/schema.ts       (add webhook config fields)

Files to DELETE:
  (none)
```

This gives the executor a map before they enter the territory.

### Step 3: Decompose into tasks

Each task must specify:

| Field | Content |
|-------|---------|
| Task ID | Sequential number (T1, T2, ...) |
| Summary | One line: what this task does |
| Files | Which files are created or modified |
| Changes | Concrete description of what to write or change |
| Tests | What test(s) to write or update for this task |
| Dependencies | Which prior tasks must be complete (if any) |
| Estimated time | 2-5 minutes; if longer, split further |

**Task sizing rules:**

- A task that touches more than 3 files is probably too big
- A task that requires understanding context outside its listed files is missing a dependency
- A task with no test is acceptable only for pure configuration or documentation changes
- If you write "and then also..." in the changes field, that is two tasks

### Step 4: Order tasks for incremental correctness

Arrange tasks so that **after each task, the project still builds and existing tests still pass.** This means:

1. Types and interfaces first
2. Core logic second
3. Integration and wiring third
4. Tests alongside or immediately after each piece
5. Documentation and cleanup last

Never order tasks such that completing task N breaks the build until task N+3 fixes it.

### Step 5: Write the plan document

Output to `docs/plans/YYYY-MM-DD-<short-slug>.md`

Structure:

```markdown
# Plan: <title>

**Spec:** [link to spec](../specs/YYYY-MM-DD-slug.md)
**Branch:** <branch-name>
**Estimated tasks:** <count>

## File structure
(from Step 2)

## Tasks

### T1: <summary>
- **Files:** ...
- **Changes:** ...
- **Tests:** ...
- **Depends on:** none

### T2: <summary>
...
```

### Step 6: Sanity check

Before presenting the plan:

- Does every file in the file structure appear in at least one task?
- Does every acceptance criterion from the spec map to at least one task?
- Are there circular dependencies between tasks?
- Could a developer unfamiliar with the codebase follow this plan with only the spec as context?

## Rules

1. **Plans reference specs, not the other way around.** The spec is the "what"; the plan is the "how and in what order."
2. **One plan per executable unit.** If a spec naturally splits into independent work streams, write separate plans.
3. **Plans are living documents during execution.** Tasks can be refined, split, or reordered during `executing-plans` — but changes should be noted.
4. **Include a "done" definition.** The last task should always be "verify all acceptance criteria from spec" or transition to `verification-before-completion`.
5. **Plans live in version control** under the same branch rules as specs and code (see `skills/git-workflow`).

## Anti-patterns

- **Tasks that say "implement the feature"** — This is not a plan; it is a wish. Break it down.
- **Skipping the file structure** — Without the map, tasks become ambiguous about where changes land.
- **10-minute tasks** — If a task takes more than 5 minutes, it bundles too many decisions. Split it.
- **Tests as afterthought** — Tests written "at the end" discover design problems too late. Pair tests with implementation tasks.
- **Copy-pasting the spec** — The plan adds ordering, file-level specificity, and task boundaries. If your plan reads like the spec with numbers, it adds no value.

## Integration

**Receives from:**

- `skills/brainstorming` — approved spec as input

**Feeds into:**

- `skills/test-driven-development` — **default next step**. After the plan is approved, execute each task using TDD: write a failing test first, make it pass, refactor. Do NOT jump to `executing-plans` unless the user explicitly requests it.
- `skills/executing-plans` — alternative execution mode, only when user asks for non-TDD execution
