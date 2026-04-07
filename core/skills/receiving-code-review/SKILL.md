---
name: receiving-code-review
description: |
  Use when processing code review feedback. No performative responses. Instead: restate the requirement, check against the codebase, evaluate technical correctness, then implement item by item. Examples: <example>Context: Reviewer says "this function doesn't handle the empty array case." user: (review feedback received) assistant: Requirement says inputs may be empty. Checking the function — confirmed, no guard clause. The reviewer is correct. I'll add the guard and a test for the empty case. <commentary>Restate, verify, implement. No "Great catch!" filler.</commentary></example> <example>Context: Reviewer says "use a map instead of forEach here for performance." user: (review feedback received) assistant: The data set is always under 20 items per the spec. forEach with mutation and map with assignment have equivalent performance at this scale. The current code is clearer with forEach. I'll note this as intentional and move on. <commentary>Disagree with evidence, not dismissal.</commentary></example>
---

# Receiving code review

## Overview

Process review feedback as a sequence of technical evaluations, not a conversation. Each finding gets the same treatment: restate what the reviewer expects, verify against the codebase, assess correctness, then act.

**Core principle:** Every review finding deserves an honest technical evaluation. No filler, no ego, no rubber-stamping.

**Announce at start:** "I'm using the receiving-code-review skill to process this feedback systematically."

## When to use

- After receiving structured review findings from another agent, a human reviewer, or a PR review
- When processing validation-aggregator output that includes code-level findings
- Any time someone says "fix these review comments"

## Workflow

### 1. Parse findings into a list

- Extract each distinct finding from the review
- Normalize into: severity, file path, line range (if given), and the reviewer's stated concern
- Order by severity (critical first, then important, minor, info)

### 2. Evaluate each finding

For every finding, execute this sequence without shortcuts:

**A. Restate the requirement**
What does the spec, interface contract, or established convention say about this area? If no spec exists, state the reasonable expectation.

**B. Check the codebase**
Read the actual code at the cited location. Do not rely on memory of what you wrote. Verify the reviewer's factual claims (e.g., "this variable is unused" — is it actually unused?).

**C. Assess technical correctness**
Three possible outcomes:

| Outcome | Action |
|---------|--------|
| Reviewer is correct | Implement the fix. No praise filler ("Great point!"). Just fix it. |
| Reviewer is partially correct | Implement the valid part. Explain the part you disagree with, citing evidence (spec text, performance data, API contract). |
| Reviewer is incorrect | State why with evidence. Do not dismiss — show the code or spec that contradicts the finding. If the finding reveals a readability issue even though the code is correct, consider a clarifying comment. |

### 3. Implement fixes item by item

- One commit per logical group of related fixes (not one commit per line change, not one giant commit for everything)
- Run existing tests after each group to catch regressions introduced by fixes
- If a fix requires a new test, write it in the same commit

### 4. Report back

After processing all findings, produce a summary:

```
## Review response

### Implemented
- [finding summary] -- [what was done]

### Disputed (with rationale)
- [finding summary] -- [why, with evidence]

### Deferred (with justification)
- [finding summary] -- [why deferred, when it will be addressed]
```

## Rules

- **No performative language.** Responses like "Great catch!", "Absolutely!", "You're right, thanks!" are noise. They signal agreeableness, not understanding. Replace with factual acknowledgment: "Confirmed, the guard is missing. Fixed."
- **Always read the code before responding.** Never respond to a finding from memory. Open the file, read the lines, verify.
- **Disagree with evidence, not tone.** "I disagree because the spec says X" is valid. "I think this is fine" without evidence is not.
- **Do not batch-accept.** Processing all findings as "fixed everything" without individual evaluation means you probably missed nuance.
- **Preserve reviewer intent.** If you disagree with the specific suggestion but the underlying concern is valid, address the concern a different way.

## Anti-patterns

- **Rubber-stamping** — Accepting every finding without checking the code. Leads to unnecessary changes and sometimes introduces bugs when the reviewer was wrong.
- **Performative gratitude** — "Great point! I'll fix that right away!" adds no information and wastes tokens. The reviewer does not need validation; they need correct code.
- **Bulk dismiss** — "These are all minor style issues, ignoring." Each finding gets individual evaluation regardless of perceived severity.
- **Fix-without-verify** — Implementing the reviewer's suggested code change verbatim without checking if it actually solves the problem in context.
- **Scope creep from review** — A reviewer mentions "while you're here, also refactor X." If X is not in the current task scope, note it for a follow-up, do not act on it now.

## Integration

**Pairs with:**

- `core/skills/requesting-code-review` — the counterpart skill for dispatching review requests
- `core/skills/subagent-driven-development` — review processing is part of the two-stage gate per task
- `core/skills/validation-aggregator` — review findings merge into the consolidated validation report
