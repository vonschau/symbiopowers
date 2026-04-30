---
name: requesting-code-review
description: "Use when dispatching a code review to another agent or reviewer. Craft a precise review request with what changed, why it changed, the relevant refs, and the plan or acceptance context needed for an effective review."
---

# Requesting code review

## Phase 0: branch + context guard (mandatory)

Before any file write or reasoning-heavy step:

1. **Branch**: run `git branch --show-current`. If on a baseline branch (main, master, test per `orchestrator-manifest.yaml`), STOP and create a working branch first per the prefix rules in `skills/git-workflow/SKILL.md`:
    - `fix/` for bugs
    - `chore/` for maintenance, docs, tooling
    - `release/` for version lines
    - `feature/` otherwise

   Do NOT proceed on a baseline branch.

2. **Deep context** (always): dispatch the `context-loader` subagent via the `Agent` tool, passing the user's verbatim prompt. Wait for the returned context pack. Treat its excerpts as your working knowledge-base context for the rest of this skill.

   The dispatch is **unconditional**. The skip decision belongs to `context-loader` itself — its triviality gate (`agents/context-loader.md`, Step 1: ≤5 words + no action keyword, or pure acknowledgment, or pure meta-question) returns a `Trivial: yes` pack cheaply when warranted. Do not pre-judge triviality from the caller side; "I already loaded context earlier in the session" or "this seems like a small change" is **not** valid grounds to skip. If the returned pack is marked `Trivial: yes`, proceed without KB context.

## Overview

A review request is only as good as the context it carries. This skill defines how to construct review requests that give the reviewer everything needed to evaluate changes without requiring them to reconstruct your intent from raw diffs.

**Core principle:** The reviewer should never have to guess what you intended. Front-load context, scope, and criteria.

**Announce at start:** "I'm using the requesting-code-review skill to dispatch a structured review."

## When to use

- After completing any task in an implementation plan (do not wait until all tasks are done)
- Before marking a draft PR as ready for review
- After any change to security-sensitive, data-critical, or user-facing code
- When a subagent delivers work that the coordinator must validate

Review **early and often**. A review after task 2 of 6 is cheaper than a review after all 6, because cascading mistakes compound.

## Workflow

### 1. Assemble the review packet

Every review request must include:

| Element | Purpose |
|---------|---------|
| **What changed** | File list with one-line summary per file — not just a raw diff |
| **Why it changed** | Link to spec section, user story, or bug report that motivated the change |
| **Base and head refs** | Exact branch names or commit SHAs so the reviewer can reproduce the diff |
| **Relevant plan section** | The specific plan task or acceptance criteria this change satisfies |
| **Risk areas** | Call out anything security-sensitive, performance-critical, or architecturally novel |
| **What to ignore** | Generated files, vendored dependencies, or formatting-only changes the reviewer can skip |

### 2. Scope the review

- Keep review scope to **one logical unit of work** — one plan task, one bug fix, one feature slice
- If the diff touches 15+ files across unrelated concerns, split into multiple review requests
- Include test files in the review scope — they are part of the deliverable

### 3. Dispatch

When dispatching to a subagent reviewer:

- Provide the review packet as the subagent's full context
- Do not include your implementation session history
- Specify the output format you expect (structured findings with severity, path, and evidence)
- Reference the `receiving-code-review` skill so the reviewer follows it

When dispatching to a human or external tool:

- Use the same review packet structure in a PR description or review comment
- Link to the plan document or spec if it exists in the repo

### 4. Process the response

- Accept the review output as-is — do not argue with findings before evaluating them
- Use the `receiving-code-review` skill to process findings systematically
- If findings require changes, implement them and request re-review on the delta only

## Rules

- **Never request review without stating why the change was made.** A diff without rationale forces the reviewer to reverse-engineer intent.
- **Always include base and head refs.** "Review my changes" without reproducible refs is not actionable.
- **One logical scope per request.** Mixing unrelated changes in a single review wastes reviewer attention and produces unfocused feedback.
- **Call out risk explicitly.** If you know a section is tricky, say so. Reviewers allocate scrutiny based on stated risk.
- **Do not pre-emptively defend your choices.** Present the code; let the reviewer evaluate it. Justifications belong in code comments or the spec, not the review request.

## Anti-patterns

- **Review-at-the-end** — Waiting until all tasks are complete to request one massive review. Cascading issues are already baked in and expensive to unwind.
- **Bare diff dump** — Sending a diff with no context about intent, scope, or criteria. The reviewer either guesses or asks clarifying questions, wasting a round trip.
- **Context flooding** — Including the entire spec, full session history, and all prior review feedback. The reviewer needs the relevant section, not the entire project.
- **Defensive framing** — "I know this looks weird but..." in the review request. Let the code and spec speak; if justification is needed, put it in a code comment.
- **Skipping test review** — Excluding test files from the review scope. Tests that do not match the spec are a common source of false confidence.

## Integration

**Pairs with:**

- `skills/receiving-code-review` — the counterpart skill for processing review feedback
- `skills/subagent-driven-development` — review is one of the two gates per task
- `skills/validation-aggregator` — review findings feed into the consolidated validation report
