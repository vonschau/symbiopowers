---
name: compound-retrospective
description: |
  Use after shipping a meaningful chunk of work (before merge or when closing a major session) to capture lessons in docs/solutions and propose manifest/rules updates as human-reviewed diffs only. Examples: <example>Context: PR merged after a long review fight between security and a11y. user: "Capture what we learned" assistant: I'll write docs/solutions/2026-04-07-security-a11y-tradeoff.md and suggest a one-line AGENTS.md clarification as a pasteable diff — I won't edit AGENTS.md directly without approval. <commentary>Compound learning without silent policy mutation.</commentary></example> <example>Context: Repeated CI failure from missing sync after manifest change. user: "Help the team not repeat this" assistant: I'll document the check in a solution note and propose release-smoke checklist wording update. <commentary>Operational lessons belong in repo docs, not chat.</commentary></example>
---

# Compound retrospective

## Overview

**Purpose:** Turn friction, surprises, and validator disagreements into **durable repo knowledge** — similar in spirit to compounding documentation in mature agent workflows, but with **strict human control** over policy files (`AGENTS.md`, `orchestrator-manifest.yaml`).

**Core principle:** Write solutions; **propose** policy diffs; never silently rewrite organizational rules.

**Announce at start:** "I'm using the compound-retrospective skill to record lessons learned."

## When to use

- After feature/fix completes and validators have run
- When a draft PR is about to become ready
- When the same mistake has appeared twice (strong signal to document)

## Steps

### 1. Summarize the narrative

- What shipped (link commit range or PR)
- What blocked progress (tests, security, a11y, scope, tooling)
- Where reviewers disagreed and how it was resolved

### 2. Write `docs/solutions/YYYY-MM-DD-<short-slug>.md`

Include:

| Section | Content |
|---------|---------|
| Context | Why this work happened |
| What we learned | Bullet list, concrete |
| Decisions | Tradeoffs, with rationale |
| Follow-ups | Optional tickets or future plan tasks |

Use **relative links** to specs/plans if relevant.

### 3. Policy changes (optional)

If rules should change:

- Output a **unified diff or patch block** for `AGENTS.md` / `orchestrator-manifest.yaml` / checklists
- Label it **PROPOSED — needs human commit**
- Do **not** apply these edits autonomously unless the user explicitly orders it in-session

### 4. Cross-link

- If solution doc supersedes confusion elsewhere, add one line in README or internal index (human-approved)

## DO / DON'T

**DO**

- Be specific (commands, file paths, validator names)
- Keep one topic per solution doc
- Reference `vendor/SUPERPOWERS_VERSION` if lessons involve upstream behavior

**DON'T**

- Append long essays to `AGENTS.md` without review
- Delete or rewrite historical specs

## Integration

**Pairs with:**

- `vendor/superpowers/skills/finishing-a-development-branch` — run this skill before or during branch completion
- `core/skills/validation-aggregator` — cite which gates failed and why useful rules emerged
