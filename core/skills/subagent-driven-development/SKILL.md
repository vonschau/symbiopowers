---
name: subagent-driven-development
description: |
  Use when implementing a plan with multiple discrete tasks and subagent spawning is available. Each task is executed by a fresh subagent with isolated context — never session history. Two-stage review (spec compliance, then code quality) per task with iteration until both pass. Examples: <example>Context: A 6-task implementation plan exists. user: "Implement the plan" assistant: I'll execute each task via a dedicated subagent, providing only the relevant spec section, file paths, and constraints. Each deliverable gets spec-compliance review first, then code-quality review before moving on. <commentary>Fresh context per subagent prevents cross-task contamination.</commentary></example> <example>Context: Task 3 failed code-quality review. user: "Continue" assistant: I'll respawn a subagent for task 3 with the original spec context plus the specific review findings. The subagent does not inherit any prior attempt's session. <commentary>Retry with clean context plus targeted feedback avoids compounding errors.</commentary></example>
---

# Subagent-driven development

## Overview

Execute implementation plans by delegating each task to a **fresh subagent** with carefully scoped context. The coordinating agent never hands off session history — only the minimum context each subagent needs to succeed.

**Core principle:** Isolated context in, reviewed deliverable out. Two gates per task: does it match the spec, then is the code sound.

**Announce at start:** "I'm using the subagent-driven-development skill to implement this plan task-by-task."

## When to use

- An implementation plan with discrete, ordered tasks exists
- The runtime supports spawning subagents (Claude Code, orchestrator with tool-use)
- Tasks have clear inputs and outputs that can be verified independently
- You want to avoid context window degradation across a long implementation session

Do **not** use when tasks are deeply entangled and require shared evolving state — prefer a single-session approach or dispatching-parallel-agents for independent work.

## Workflow

### 1. Prepare the task manifest

Before spawning any subagent:

- Read the full plan and identify each task's boundaries
- For each task, assemble a **context packet**: relevant spec section, target file paths, interface contracts, and constraints
- Determine task ordering — which tasks have dependencies on prior outputs

### 2. Spawn a subagent per task

For each task in order:

- Create a **new** subagent (never reuse a prior subagent's session)
- Provide **only** the context packet — no chat history, no unrelated plan sections
- Include explicit success criteria derived from the spec
- Let the subagent complete its work fully before reviewing

### 3. Two-stage review

After each subagent delivers:

**Stage A — Spec compliance:**
- Does the output satisfy every requirement in the relevant spec section?
- Are interface contracts honored (function signatures, data shapes, API routes)?
- Are edge cases from the spec addressed?

**Stage B — Code quality:**
- No dead code, no leftover placeholders or TODOs that should be resolved
- Error handling present where the spec or common sense requires it
- Consistent style with the existing codebase
- Tests cover the stated acceptance criteria

### 4. Iterate on failure

If either review stage fails:

- Collect the specific findings into a **failure brief**
- Spawn a **new** subagent with the original context packet plus the failure brief
- Do not carry over the failed subagent's session — only the findings
- Repeat review after the retry delivers
- After 3 failed attempts on the same task, escalate to the user with a summary

### 5. Advance to next task

Once both review stages pass:

- Record the task as complete in coordinator state
- If subsequent tasks depend on this output, update their context packets with the actual file paths and interface details produced
- Proceed to the next task

## Rules

- **One subagent, one task.** Never batch multiple plan tasks into a single subagent.
- **No session inheritance.** Each subagent starts with a blank slate plus its context packet.
- **Coordinator holds the map.** The coordinating agent tracks overall progress, task dependencies, and review outcomes — subagents do not.
- **Context packets are read-only for subagents.** A subagent must not modify the plan or spec; it implements against them.
- **Review is non-negotiable.** Never skip either review stage, even for tasks that "look simple."

## Anti-patterns

- **Kitchen-sink context** — Dumping the entire plan, all specs, and previous task outputs into a subagent's prompt. This defeats isolation and wastes context window.
- **Session recycling** — Reusing a subagent after it delivered (or failed). Accumulated context leads to hallucinated references and stale assumptions.
- **Single-stage review** — Checking only "does it work" without verifying spec compliance, or vice versa. Both gates exist because they catch different failure classes.
- **Silent escalation skip** — Retrying endlessly instead of surfacing persistent failures to the user after a reasonable attempt count.
- **Coordinator drift** — The coordinating agent starts implementing tasks itself instead of delegating. If you are the coordinator, coordinate.

## Integration

**Pairs with:**

- `core/skills/requesting-code-review` — use to dispatch review as a structured subagent task
- `core/skills/dispatching-parallel-agents` — when tasks are independent, parallelize instead of sequencing
- `core/skills/validation-aggregator` — feed subagent outputs into validator gates before marking complete
