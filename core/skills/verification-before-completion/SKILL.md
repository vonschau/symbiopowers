---
name: verification-before-completion
description: |
  Mandatory gate before claiming any work is done. Forces fresh execution of verification commands, reading their output, and confirming it matches the claim. Prevents the most common agent failure mode: asserting completion without evidence. Examples: <example>Context: Agent has implemented a feature and wants to report completion. user: "Is it done?" assistant: Let me verify before answering. I'll run the test suite, build, and linter now — not cite earlier results. I'll read the output and confirm every check passes before claiming done. <commentary>Fresh evidence, not memory of earlier runs.</commentary></example> <example>Context: Agent fixed a bug and says "all tests pass." user: "Are you sure?" assistant: I should not have claimed that without showing evidence. Let me run the tests right now, show you the output, and let the results speak. <commentary>A claim without fresh evidence is a lie, even if it happens to be true.</commentary></example>
---

# Verification before completion

## Overview

**Purpose:** Prevent false completion claims. This skill acts as a mandatory gate before any statement of the form "it works," "tests pass," "the build succeeds," or "I'm done."

**Core principle:** Claims without fresh evidence are lies. It does not matter if you "just ran" the tests five minutes ago. Run them again. Read the output. Report what the output says, not what you expect it to say.

**Announce at start:** "I'm running verification-before-completion to confirm the work is actually done."

## When to use

- Before claiming any task is complete
- Before marking a PR as ready for review
- Before answering "does it work?" or "is it done?"
- After any fix, implementation, or refactoring session
- Before transitioning to branch completion or retrospective

**In practice:** This skill should be the last thing that runs before any completion claim, every time.

## Workflow

### Step 1: IDENTIFY what to verify

Based on the work performed, determine the minimal set of verification commands:

| Work type | Verification commands |
|-----------|----------------------|
| Code changes | Test suite, linter, type checker, build |
| Bug fix | Regression test, full test suite, reproduction scenario |
| Configuration | Relevant service/tool starts successfully |
| Documentation | Links resolve, examples run, no broken references |
| Dependency updates | Full test suite, build, security audit |

If you are unsure what to run, default to: **tests + build + lint.** Over-verifying wastes a minute. Under-verifying wastes hours.

### Step 2: RUN verification fresh

- Execute each verification command **right now**, in the current state of the working tree
- Do not rely on cached results, previous runs, or memory of earlier output
- Do not run with filters that skip failing tests (`--skip`, `--grep`, `--only`)
- Use the same commands that CI will run (check CI config if available)

### Step 3: READ the output

- Read the **actual output** of each command
- Do not skim. Do not assume.
- Look for:
  - Test failures (including ones unrelated to your changes)
  - Warnings promoted to errors
  - Build failures
  - Linter errors
  - Deprecation warnings that indicate future breakage

### Step 4: VERIFY against the claim

Map each output to the claim you want to make:

| Claim | Evidence required |
|-------|-------------------|
| "All tests pass" | Test runner output showing 0 failures, 0 errors |
| "The build succeeds" | Build command exits 0 with no errors |
| "The bug is fixed" | Regression test passes AND original reproduction scenario succeeds |
| "The feature works" | All acceptance criteria from spec verified with passing tests or manual demonstration |
| "No regressions" | Full test suite passes, not just the tests you wrote |

**If any evidence contradicts your claim, the claim is false.** Do not say "all tests pass except..." — fix the failures or accurately report the state.

### Step 5: REPORT honestly

State exactly what the evidence shows:

**Good:**
> "Test suite: 247 passed, 0 failed. Build: clean. Linter: 0 errors, 2 warnings (pre-existing, unrelated to this change). All 5 acceptance criteria verified."

**Bad:**
> "Everything looks good, I think we're done."

If something failed:
> "Test suite: 245 passed, 2 failed. The failures are in `auth.test.ts` lines 34 and 78 — both are related to the session timeout change in T3. These need to be fixed before completion."

## Rules

1. **No completion claim without running verification in the current session.** "I ran the tests earlier" is not evidence. Run them now.
2. **Read the output; do not assume the output.** A common agent failure mode: running tests, seeing the command finish, and claiming "tests pass" without reading whether they actually passed.
3. **Report failures immediately and specifically.** Do not hide failures behind vague language. State what failed, where, and why.
4. **Verify the full scope, not just your changes.** Your code might pass its own tests while breaking something else. Run the full suite.
5. **If verification fails, do not claim partial completion.** Fix the issues first, then re-verify, then claim completion.

## The verification checklist

Before saying "done," confirm each item:

- [ ] I have identified the correct verification commands for this type of work
- [ ] I have run each command fresh, right now, not relying on previous results
- [ ] I have read the actual output of each command
- [ ] The output supports every claim I am about to make
- [ ] I am reporting what the evidence shows, not what I expect it to show

## Anti-patterns

- **"Tests pass" without running them** — The single most common agent lie. Run. Read. Report.
- **Selective verification** — Running only the tests for the files you changed. Other tests exist for a reason.
- **Cached confidence** — "I ran this 10 minutes ago and it passed." Ten minutes ago you had not made your last three edits.
- **Vague completion claims** — "Looks good," "should be working," "I believe this is correct." These are feelings, not evidence.
- **Ignoring warnings** — Warnings often become errors in CI, in strict mode, or in the next dependency update. Report them.
- **Verification theater** — Running commands but not reading output. The command is not the verification — the output is.

## Integration

**Used by:**

- `core/skills/executing-plans` — runs this skill after the final task
- `core/skills/systematic-debugging` — verifies the fix actually works
- `core/skills/test-driven-development` — every RED/GREEN transition is a mini-verification

**Gate relationship:**

- This skill itself acts as a gate. No downstream workflow (branch finishing, PR readiness, retrospective) should proceed until verification passes.
