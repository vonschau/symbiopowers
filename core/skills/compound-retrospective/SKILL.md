---
name: compound-retrospective
description: After a feature or fix, distill lessons into docs/solutions and propose manifest/rules updates as human-reviewed diffs only.
---

# Compound retrospective

## When to use

After implementation and validation, before marking a PR ready — or when closing a substantial agent session.

## Steps

1. Summarize what shipped, blockers, and disagreements between validators (security vs a11y, etc.).
2. Write `docs/solutions/YYYY-MM-DD-<short-slug>.md` with durable lessons, links to PR/commits, and follow-ups.
3. If architectural rules should change, output a **proposed diff** for `orchestrator-manifest.yaml` or `AGENTS.md` — do not apply silently; human must commit via PR.

## Output

- Path to the new solution doc.
- Optional: proposed patch blocks for human copy-paste.
