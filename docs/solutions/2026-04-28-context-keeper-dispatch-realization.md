# Retrospective: context-keeper dispatch realization (PR #34 / v1.14.8)

**Date:** 2026-04-28
**Scope:** 1 PR, 1 release, 2 commits on `main` under `feature/finishing-context-keeper-step` before merge
**PR:** https://github.com/SYMBIO/symbiopowers/pull/34

## Context

User noticed that `context-keeper` was not running after edits, while
`compound-retrospective` was reliably producing `docs/solutions/...`
files at branch finish. Investigation surfaced a documentation lie that
had survived since the plugin's restructure as an installable
marketplace artifact (`c202a546`):

- `AGENTS.md`/`CLAUDE.md` claimed: _"After every code change, the
  `context-keeper` agent checks whether `docs/` needs updating
  (triggered via `post_edit` hook). The check always runs."_
- `hooks/HOOKS.md` claimed the same: a `post_edit` intent dispatching
  context-keeper after every file edit.
- `README.md` repeated the claim in five places (intro bullet, "How it
  works" step, agents table, knowledge-base section, "First use") and
  embedded it in two Mermaid diagrams.

Reality, surfaced by `cat plugins/symbiopowers/settings.json`:

```json
{
  "hooks": {
    "SessionStart": [{ "matcher": "", "hooks": [{ "command": "...session-start" }] }],
    "PreToolUse":   [{ "matcher": "Bash", "hooks": [{ "command": "...guard-baseline" }] }]
  }
}
```

No `PostToolUse`, no `Stop`, no `post_edit` of any flavour. The agent
ran only when the model remembered, which — contra the doc — was
infrequent. Drift in `docs/architecture`, `docs/conventions`, and
`docs/domain/glossary.md` was the inevitable consequence; only
`compound-retrospective` updates landed reliably because it is an
explicit numbered step in `finishing-a-development-branch`.

## What we learned

- **The pattern that already worked told us the fix.** Every doc-side
  artifact that did land on time (`docs/solutions/YYYY-MM-DD-*.md`) did
  so because a *skill checklist* required it. Every artifact that
  drifted (architecture, glossary) was scheduled by an *imaginary
  hook*. The diagnosis and the prescription were the same sentence.
- **A `PostToolUse` hook on `Edit|Write|MultiEdit` would have been the
  wrong fix.** It fires on minor formatting edits, intra-function
  refactors, and comment-only changes. Context-keeper does its own
  `git diff`, so per-edit dispatch wastes turns without adding signal.
  A per-turn `Stop` hook is the same problem with a different cadence.
- **Skill-checklist realization is the canonical pattern, not a
  fallback.** The original framing in `hooks/HOOKS.md` — _"If a
  platform lacks hooks, enforce the same steps as a mandatory
  checklist in the active skill"_ — read as a degraded mode. In
  practice it is the strongest mode: deterministic, auditable, easy to
  extend (the new Step 6 also commits doc updates *before* the
  retrospective so the retro is written against an up-to-date KB).
- **Documentation lies have a half-life of zero.** Any prose that
  describes "what runs when" must be empirically verifiable from a
  config file or skill body. `hooks/HOOKS.md` had drifted into pure
  aspiration: three of its four intents (`pre_write`, `pre_commit`,
  `post_implement`) were also unwired. Adding a "Current realization"
  column was the minimum honest fix.
- **Memory persistence still required.** Per the existing memory
  feedback rule, every change ships with a `package.json` bump
  (1.14.7 → 1.14.8) and a GitHub Release after merge — the consumer
  self-update hook polls releases.

## Decisions

| Decision | Rationale |
|----------|-----------|
| Realize `post_edit` as Step 6 of `finishing-a-development-branch`, not as a `PostToolUse` or `Stop` hook | Skill-step is deterministic, batched naturally, and auditable. Per-edit hook is chatty on formatting changes; per-turn Stop hook fires on every reply. Context-keeper does its own diff so batching loses no signal. |
| Place context-keeper *before* compound-retrospective (Step 6 → Step 7) | Retrospective should be written against an up-to-date `docs/` so its narrative doesn't quote stale facts. Context-keeper's commit lands before the retro is drafted. |
| Add an explicit Rule + Anti-pattern for skipping the sweep | Prevents "small change, no docs needed" rationalization. Empty "Updated" section is a valid output but the dispatch report itself is mandatory. |
| Mark `pre_write` / `pre_commit` / `post_implement` as **aspirational** in `hooks/HOOKS.md` rather than silently fixing them now | Out of scope for this PR. Honest labeling unblocks future work and prevents the same lie recurring elsewhere. |
| Do **not** retcon dated specs/plans (`docs/specs/2026-04-10-context-loader-subagent.md` etc.) that mention the old `post_edit` mechanism | They are date-stamped historical artifacts. Per project convention specs and plans freeze the state of thinking on their date. The corrected mechanism is now authoritative in `AGENTS.md`, `hooks/HOOKS.md`, `README.md`, and the skill itself. |
| Bump version 1.14.7 → 1.14.8 (patch) | Behavior of the KB-maintenance contract is sharpened; no breaking change to plugin install / hooks / skill API. |

## Follow-ups

- **Audit the other three "aspirational" intents in `hooks/HOOKS.md`.**
  Either wire them (`pre_write` for secrets-prone paths is a real
  security ask; `post_implement` → `validation-aggregator` is a real
  quality ask) or delete the rows. The current state is honest but not
  complete.
- **Optional: add `docs/conventions/agent-workflow.md`** crystallizing
  the policy that lives in `AGENTS.md` Section "Knowledge base". The
  context-keeper agent flagged this as a future possibility but it
  duplicates `AGENTS.md`. Defer until a second piece of agent-workflow
  policy is added — then the conventions file pays for itself.
- **Verify Step 6 fires on the next non-trivial branch.** This PR is
  itself the first branch to complete using the new workflow (this
  retrospective is the proof). The next feature/fix branch will
  confirm the muscle memory holds.

## Cross-links

- Skill change: [`skills/finishing-a-development-branch/SKILL.md`](../../skills/finishing-a-development-branch/SKILL.md) Steps 6–7
- Policy correction: [`AGENTS.md`](../../AGENTS.md) "Knowledge base" + "Execution"
- Hook-intent honesty: [`hooks/HOOKS.md`](../../hooks/HOOKS.md) — "Why no real post_edit hook?"
- Companion lesson: [2026-04-21-triage-hook-redesign-retrospective.md](2026-04-21-triage-hook-redesign-retrospective.md) (the `systemMessage` channel inversion is another instance of "operational comments outliving accuracy" — same root cause family).
