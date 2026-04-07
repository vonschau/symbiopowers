---
name: validation-aggregator
description: Run pillar validators with concurrency limits, deduplicate findings, apply confidence gating.
---

# Validation aggregator

## Inputs

- Changed file list / diff scope
- `orchestrator-manifest.yaml` → `limits.max_parallel_validators`, `thresholds.*`

## Procedure

1. Group validators by pillar; never exceed `max_parallel_validators` concurrent LLM reviews.
2. Collect structured outputs `{ severity, finding, evidence, confidence }`.
3. Deduplicate: merge findings with same root cause (same file + same pattern).
4. Drop or downgrade findings below pillar-specific confidence thresholds (see manifest for accessibility).
5. Emit single consolidated report: **blockers** vs **recommendations**.

## Enforcement

- Blockers must be resolved or explicitly waived by human before PR ready state.
