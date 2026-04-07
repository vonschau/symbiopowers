---
name: validation-aggregator
description: |
  Use after a bounded code/doc change set before marking work complete: run pillar validators with a concurrency cap, deduplicate findings, and apply confidence thresholds (especially accessibility). Examples: <example>Context: Implementer finished 4 files and ran tests. user: "Run the full review gate" assistant: I'll load orchestrator-manifest limits, run pillar leads up to max_parallel_validators, merge duplicate findings, and separate blockers from recommendations. <commentary>Post-implementation validation fan-out with aggregation.</commentary></example> <example>Context: Two agents both flagged the same missing null check. user: "Consolidate review output" assistant: Dedup by file+pattern; emit one blocker with combined evidence. <commentary>Deduplication is required before blocking a PR.</commentary></example>
---

# Validation aggregator

## Overview

**Symbio profile B** uses multiple specialized validators (gates + pillars). Running them blindly in parallel burns tokens and produces noisy, contradictory lists. This skill defines how the orchestrator **coordinates**, **limits concurrency**, **deduplicates**, and **applies confidence gating** before a PR moves from draft to ready.

**Core principle:** Structural outputs + caps + dedup + thresholds → one actionable report.

**Announce at start:** "I'm using the validation-aggregator skill to consolidate validator output."

## Inputs

| Input | Source |
|-------|--------|
| Changed paths / diff scope | User, git, or task hand |
| `limits.max_parallel_validators` | `orchestrator-manifest.yaml` |
| Accessibility thresholds | `thresholds.accessibility_recommendation_confidence_min`, `thresholds.accessibility_auto_fix_confidence_min` |
| Gate agents + pillar leads | Manifest `agents.gates`, `agents.pillars` |

## Procedure

### 1. Build the validator queue

- **Gates** (document/plan): run when transitioning phases (spec approved, plan approved) — not necessarily every commit.
- **Pillars** (code quality, tests, security, a11y, docs): run after substantive implementation or before PR ready.

### 2. Enforce concurrency cap

- Never exceed `max_parallel_validators` simultaneous LLM reviews.
- **Tiering:** prefer cheaper checks (linters, existing `npm test` / CI scripts) before launching overlapping LLM pillar reviews on the same files.

### 3. Collect structured findings

Each validator should return items shaped like:

```yaml
- severity: critical | important | minor | info
  pillar: quality | testing | security | accessibility | documentation
  path: file-or-doc-path
  finding: short description
  evidence: quote or command output
  confidence: 0.0-1.0   # required for accessibility-tagged items
```

### 4. Deduplicate

Merge items when:

- Same `path` and same underlying issue (e.g. two reviewers say "missing await" on the same line range)
- One item is a strict subset of another — keep the more specific

### 5. Apply confidence gating

| Context | Rule |
|---------|------|
| Accessibility **recommendations** | If `confidence < accessibility_recommendation_confidence_min` → downgrade to advisory or drop |
| Accessibility **auto-fix** (agent applies code) | Require `confidence >= accessibility_auto_fix_confidence_min` |
| Other pillars | Severity drives blockers; use confidence as tie-break for borderline items |

### 6. Emit consolidated report

Single artifact with:

- **Blockers** — must fix or human-waive before PR ready
- **Recommendations** — should fix, non-blocking
- **Waived** — explicit human decisions only

## Output template

```markdown
## Validation summary

**Profile:** B  
**Scope:** [paths or commit range]

### Blockers
1. [severity] [pillar] `path` — finding (evidence: …)

### Recommendations
1. …

### Advisory (below confidence threshold)
- …

**PR ready:** Yes | No — [one line]
```

## Integration

**Called by:**

- Post-implementation checkpoint before PR ready
- `core/hooks/HOOKS.md` intent `post_implement` (where hooks exist; elsewhere enforce as checklist)

**Pairs with:**

- Pillar agent definitions under `core/agents/pillars/`
- Gate agents under `core/agents/gates/`
- `vendor/superpowers/skills/verification-before-completion` for evidence-before-claims discipline

## Red flags

**Never:**

- Treat every validator finding as a blocker without dedup
- Auto-apply a11y or broad UI refactors below configured confidence
- Launch unlimited parallel LLM reviews

**Always:**

- Respect `max_parallel_validators`
- Produce a single merged report for humans
