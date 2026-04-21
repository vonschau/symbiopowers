# Runbook: rollback triage hook redesign

**Applies to:** the triage-hook-redesign feature (shipped in v1.14.0, replacing the v1.13.x SessionStart double-channel injection + UserPromptSubmit per-prompt skill-list dump).

**When to use:** the classifier rule produces wrong categories in practice, breaks a platform (Cursor / Codex / Claude), or interferes with existing workflows, and you need to revert to the pre-change behavior immediately.

## Happy path — single-command revert

```bash
git revert <merge-sha-of-PR-#22>
```

Single command. All changes in the PR are co-committed (spec, plan, runbook, hook script, skill edits, wiring, tests, version bump). The revert cleanly undoes them in one commit.

If the feature has seen follow-up commits on top, the revert may produce conflicts in one or more of the files listed below; resolve by preferring the pre-change content (see "Pin" below).

## Fallback — manual 3-file pin to v1.13.2

If `git revert` is unviable (rebases, squash-and-merge history, later work entangled with this change):

```bash
git checkout v1.13.2 -- hooks/ settings.json skills/using-symbiopowers/
```

This restores:

- `hooks/session-start` — original multi-channel output with full `using-symbiopowers/SKILL.md` dump.
- `hooks/evaluate-skills` — already on disk even after v1.14.0 (the deprecation comment added by the feature is on HEAD, not at v1.13.2; this command overwrites it with the v1.13.2 content).
- `hooks/hooks-cursor.json` — restores `beforeSubmitPrompt` entry.
- `hooks/hooks-codex.json` — restores `UserPromptSubmit` entry.
- `settings.json` — restores `UserPromptSubmit` → `evaluate-skills` entry.
- `skills/using-symbiopowers/SKILL.md` — restores the 6 KB skill-registry content.

The three target SKILL.md files (`skills/executing-plans/`, `skills/finishing-a-development-branch/`, `skills/requesting-code-review/`) retain their Phase 0 additions. That's intentional — Phase 0 is a pure improvement and does not need to be rolled back alongside the hook changes. If the retrospective concludes otherwise, manually revert those three files against `v1.13.2` as well.

After applying either rollback path, commit and push on a new `fix/rollback-triage-hook` branch; open a ready-for-review PR; merge once verified. Cache refresh: consumer-project users must restart Claude Code or re-run `npx github:SYMBIO/symbiopowers install` to pick up the reverted hook.

## What this rollback does NOT do

- Does not touch `docs/solutions/2026-04-21-additionalcontext-verification.md` — leave it as historical evidence.
- Does not touch `docs/specs/` or `docs/plans/` — the spec and plan remain as records.
- Does not revert `hooks/evaluate-skills` to un-deprecated form automatically (the v1.13.2 content lacks the deprecation comment; `git checkout v1.13.2 -- hooks/` removes the comment as a side effect).

## Verification after rollback

```bash
npm --prefix scripts test              # plugin-self-update tests still green
grep systemMessage hooks/session-start  # non-empty expected after rollback
jq '.hooks.UserPromptSubmit' settings.json  # non-null expected
```

## Related

- Spec: [`docs/specs/2026-04-21-triage-hook-redesign.md`](../specs/2026-04-21-triage-hook-redesign.md)
- Plan: [`docs/plans/2026-04-21-triage-hook-redesign.md`](../plans/2026-04-21-triage-hook-redesign.md)
- Evidence: [`docs/solutions/2026-04-21-additionalcontext-verification.md`](../solutions/2026-04-21-additionalcontext-verification.md)
