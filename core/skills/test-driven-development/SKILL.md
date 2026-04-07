---
name: test-driven-development
description: |
  Use when writing any production code to enforce RED-GREEN-REFACTOR discipline. Write a failing test first, make it pass with minimal code, then refactor. No production code exists without a test that demanded it. Examples: <example>Context: Task says "add validateEmail function." user: "Implement email validation" assistant: First, I'll write a test that calls validateEmail with an invalid address and asserts it returns false. I'll run the test and confirm it fails. Then I'll write the minimal implementation. <commentary>The test drives the interface before the implementation exists.</commentary></example> <example>Context: Developer writes implementation first, then asks for tests. user: "Write tests for this function" assistant: Those tests will only confirm what you already wrote, not challenge it. Let me examine the spec, write tests from the requirements, and see if your implementation actually satisfies them. <commentary>Tests-after are verification, not TDD. The skill enforces tests-first.</commentary></example>
---

# Test-driven development

## Overview

**Purpose:** Ensure every piece of production code is justified by a test that required it to exist. TDD is not about testing — it is about **design.** Writing the test first forces you to think about the interface before the implementation.

**Core principle:** RED -> GREEN -> REFACTOR. No exceptions. No shortcuts.

**Announce at start:** "I'm following TDD discipline — writing failing tests before implementation."

## When to use

- Any task that produces production code
- When modifying existing behavior (write a test that captures current behavior first)
- When fixing a bug (write a test that reproduces the bug first)

## When NOT to use

- Pure documentation or configuration changes
- Exploratory spikes explicitly labeled as throwaway
- Tasks where the testing infrastructure does not yet exist (set up testing first, then apply TDD)

## Workflow

### RED: Write a failing test

1. **Start from the requirement**, not from the code you plan to write
2. Write a test that describes the desired behavior in concrete terms
3. Use descriptive test names: `should reject emails without @ symbol` not `test1`
4. **Run the test.** Watch it fail. Read the failure message.
5. If the test passes immediately, either the feature already exists or your test is wrong. Investigate before proceeding.

The failing test is your specification. It tells you:
- What function/method to create
- What its signature looks like
- What inputs it accepts
- What output it produces

### GREEN: Write minimal code to pass

1. Write the **simplest possible code** that makes the test pass
2. "Simplest" means it — do not add error handling, edge cases, or optimizations that no test demands
3. **Run the test.** It must pass.
4. **Run all tests.** Nothing previously passing should now fail.

Resist the urge to write "proper" code at this stage. If the minimal code feels hacky, that is fine — the refactor step exists for a reason.

### REFACTOR: Clean up with confidence

1. Now improve the code: extract functions, remove duplication, improve naming
2. **Run all tests after every change.** If a test fails during refactoring, you changed behavior, not structure. Undo and try again.
3. Refactoring applies to test code too — tests deserve clean design

### Repeat

Go back to RED with the next behavior. Each cycle should take 2-10 minutes. If a cycle takes longer, the step you are working on is too big.

## Rules

1. **Never write production code without a failing test.** If you cannot figure out how to test something, that is a design problem — solve it by making the code more testable, not by skipping the test.
2. **One behavior per test.** A test that checks three things will give you an unhelpful failure message when one of them breaks.
3. **Tests must be deterministic.** No random data, no dependency on system time (mock it), no network calls (stub them), no filesystem reliance (use fixtures or in-memory).
4. **Name tests as behavior descriptions.** Future-you debugging at midnight will thank present-you for `should return 401 when token is expired` instead of `testAuth`.
5. **Keep the feedback loop fast.** If tests take more than a few seconds to run, isolate the slow ones and run the fast unit tests during TDD cycles.

## The three laws (Kent Beck, paraphrased)

1. You shall not write production code except to make a failing test pass.
2. You shall not write more of a test than is sufficient to fail (including compilation).
3. You shall not write more production code than is sufficient to make the one failing test pass.

## Anti-patterns

### Writing tests after implementation

This is verification, not TDD. Tests written after the fact tend to:
- Test the implementation rather than the behavior
- Miss edge cases the developer did not think of during coding
- Serve as documentation of what was built, not what was intended

### Testing implementation details

```
BAD:  assert handler.internal_cache.size == 3
GOOD: assert handler.process(input) == expected_output
```

Tests coupled to internals break when you refactor, even if behavior is unchanged.

### The "too obvious to test" trap

Simple functions are cheap to test. Write the test anyway. Requirements change, and when `isPositive(n)` needs to handle `NaN` next quarter, you will be glad the test exists.

### Giant test setup

If your test needs 40 lines of setup, the code under test has too many dependencies. Fix the design (extract, inject, simplify) rather than building elaborate test harnesses.

### The "green bar addiction"

Running tests obsessively after trivial changes (renaming a variable) wastes time. Run after completing a meaningful change. But err on the side of running too often rather than too rarely.

### Skipping REFACTOR

RED-GREEN without REFACTOR produces working code that degrades over time. The refactor step is not optional — it is where design quality lives.

## Testing pyramid guidance

| Level | Speed | Scope | Use for |
|-------|-------|-------|---------|
| Unit | Fast (ms) | Single function/class | Business logic, algorithms, data transformations |
| Integration | Medium (seconds) | Multiple components | Database queries, API handlers, service interactions |
| End-to-end | Slow (seconds-minutes) | Full system | Critical user journeys only |

Write many unit tests, fewer integration tests, and minimal E2E tests. TDD cycles primarily operate at the unit level.

## Integration

**Pairs with:**

- `core/skills/executing-plans` — each plan task with tests follows this discipline
- `core/skills/systematic-debugging` — reproduce bugs with a failing test before fixing
- `core/skills/verification-before-completion` — test suite is the primary verification tool
