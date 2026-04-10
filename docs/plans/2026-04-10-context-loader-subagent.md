# Plan: context-loader subagent for deep MOC traversal

**Spec:** [../specs/2026-04-10-context-loader-subagent.md](../specs/2026-04-10-context-loader-subagent.md)
**Branch:** `feature/deeper-docs-context-loading`
**Estimated tasks:** 10

## File structure

```
Files to CREATE:
  agents/context-loader.md                                       (new agent, T1)
  docs/plans/2026-04-10-context-loader-subagent.md               (this plan file — committed before T1 starts)
  docs/solutions/2026-04-10-context-loader-verification.md       (evidence artifact, T9)

Files to MODIFY:
  hooks/evaluate-skills                                          (T3)
  orchestrator-manifest.yaml                                     (T2)
  skills/brainstorming/SKILL.md                                  (T4)
  skills/writing-plans/SKILL.md                                  (T4)
  skills/debugging/SKILL.md                                      (T4)
  skills/using-symbiopowers/SKILL.md                             (T5)

Files to DELETE:
  (none)
```

## Ordering rationale

1. **T1 (agent file) first** — hook and skills reference `context-loader` by name. If the file doesn't exist, the manifest registration and skill references are dangling.
2. **T2 (manifest)** — register the agent immediately so the orchestrator sees it.
3. **T3 (hook)** — add the LOAD DEEP CONTEXT step after the agent is registered.
4. **T4 (skill Phase 1 edits)** — three one-line edits to brainstorming/writing-plans/debugging in a single task (at the 3-file ceiling but all identical shape).
5. **T5 (using-symbiopowers row)** — documentation catch-up after wiring is complete.
6. **T6–T8 (platform verification)** — run fixtures on each platform. T6 (Claude Code) can run in the executor's own session; T7/T8 pause for user handoff.
7. **T9 (evidence note)** — consolidate transcripts into the solutions artifact.
8. **T10 (final AC sweep)** — run through all 13 acceptance criteria, dispatch `verification-before-completion`.

After each task, the repo still "builds" (there is no compile step in this Node-only repo with no CI, no test suite, no lint, no `package.json` scripts section). The only intermediate-correctness checks that apply are `bash -n hooks/evaluate-skills` for the hook edit and structural grep for the manifest edit. No intermediate broken states.

## Tasks

### T1: Create `agents/context-loader.md` with full protocol

- **Files:** `agents/context-loader.md` (new)
- **Changes:** Write the agent file per spec §Technical design → Agent definition. Include:
  - Frontmatter matching `agents/context-keeper.md` style: `name: context-loader`, `description:` with two `<example>` blocks from the spec, `model: inherit`
  - Body sections: Role, Tools allowed (Read, Glob — explicitly list and explicitly exclude Edit/Write/Bash/Agent), Input contract (user's verbatim prompt), Protocol steps 1–8, Output contract (uniform markdown with `<!-- context-loader:v1 -->` marker and `Trivial: yes|no` field, same shape for trivial and non-trivial cases), Hard limits (≤6 files, ≤2 excerpts/file, ≤25 lines/excerpt, ≤3000-token pack, p50 <10s, p95 <20s, <5000 input tokens), Budget-exceeded fallback (truncate to root sections, note in `## Notes`), Failure modes (kb_not_initialized, broken links, oversized _index.md)
  - Triviality gate heuristic: word-count ≤5 AND no action keyword, acknowledgment regex, meta-question pattern
  - Relevance scoring: hybrid deterministic keyword + LLM judgment over section descriptions only
- **Tests:** Spec AC #1 (file exists with frontmatter) and AC #2 (tools restriction documented). Verify via `head -20 agents/context-loader.md` and `grep -E "Tools allowed|Read, Glob" agents/context-loader.md`.
- **Depends on:** none
- **Estimated time:** 5 minutes (upper bound — this is the largest single task in the plan)

---

### T2: Register `context-loader` in `orchestrator-manifest.yaml`

- **Files:** `orchestrator-manifest.yaml`
- **Changes:** Add one flat key under `agents:` alongside existing `context-keeper` and `code-reviewer`:
  ```yaml
  agents:
    context-keeper: agents/context-keeper.md
    code-reviewer: agents/code-reviewer.md
    context-loader: agents/context-loader.md    # new
    gates:
      ...
  ```
  **No nesting, no new sub-structure.** Match the existing flat style exactly.
- **Tests:** Spec AC #4. Verify via structural grep only (no YAML parser — this is a Node repo with no `python`/PyYAML/yq installed):
  - `grep -n "^  context-loader: agents/context-loader.md$" orchestrator-manifest.yaml` — finds the inserted line at the correct flat level
  - `grep -c "^  [a-z-]*: agents/" orchestrator-manifest.yaml` — returns `3` (context-keeper, code-reviewer, context-loader)
  - `grep -n "^  gates:$" orchestrator-manifest.yaml && grep -n "^  pillars:$" orchestrator-manifest.yaml` — confirms the nested maps still exist and weren't disturbed
- **Depends on:** T1
- **Estimated time:** 2 minutes

---

### T3: Add `LOAD DEEP CONTEXT` step to `hooks/evaluate-skills`

- **Files:** `hooks/evaluate-skills`
- **Changes:** Insert a new step 3 in the `cat <<PROMPT` heredoc between current step 2 (`READ CONTEXT`) and current step 3 (`EVALUATE SKILLS`). New text (escaped for heredoc):
  ```
  3. LOAD DEEP CONTEXT: Dispatch the \`context-loader\` subagent via the Agent tool, passing the user's verbatim prompt (which you already hold in your context). Wait for the context pack. Use the excerpts as your working knowledge-base context for the rest of this response. If the pack is marked \`Trivial: yes\`, proceed without KB context. If the Agent tool is unavailable on your platform (e.g., Gemini CLI), manually walk \`docs/_index.md\` and its referenced \`_index.md\` files to depth 2 yourself before proceeding.
  ```
  Renumber current `3. EVALUATE SKILLS` → `4.`, `4. ANNOUNCE` → `5.`, `5. PROCEED` → `6.`. No bash logic changes.
- **Tests:** Spec AC #3. Verify via source-based greps (not output-based — the hook heredoc interpolation can be confusing to parse after expansion):
  - `bash -n hooks/evaluate-skills` — bash syntax check passes
  - `grep -c "^[1-9]\. " hooks/evaluate-skills` — returns `6` (six numbered steps in the heredoc source)
  - `grep -n "^3\. LOAD DEEP CONTEXT" hooks/evaluate-skills` — anchors the new step at position 3
  - `grep -n "^4\. EVALUATE SKILLS\|^5\. ANNOUNCE\|^6\. PROCEED" hooks/evaluate-skills` — confirms subsequent steps are correctly renumbered
- **Depends on:** T1 (hook references the agent by name)
- **Estimated time:** 3 minutes

---

### T4: Add `context-loader` directives to brainstorming, writing-plans, debugging Phase 1 sections

- **Files:** `skills/brainstorming/SKILL.md`, `skills/writing-plans/SKILL.md`, `skills/debugging/SKILL.md` (3 files — at the per-task ceiling, justified because all three edits are identical-shape one-liners)
- **Changes:**
  - **`skills/brainstorming/SKILL.md`** — in `### Phase 1: Context gathering`, insert a new lead-in paragraph *before* the existing numbered list (do NOT insert `0.` as a list item — it breaks markdown numbering in the 1-indexed list). Exact insert, placed between the `### Phase 1: Context gathering` heading and the `1. **Read the landscape.**` line:
    > **Before the steps below:** dispatch `context-loader` with the user's prompt. Use the returned pack (not just `docs/_index.md`) as the basis for "reading the landscape" below.
  - **`skills/writing-plans/SKILL.md`** — in `### Step 1: Read the spec thoroughly`, insert a new bullet at the top of the existing dash-bullet list (before `- Identify all deliverables`):
    > - **Load deep context first.** Dispatch `context-loader` with the spec path and task summary. Use the returned pack to understand surrounding architecture and conventions before decomposing tasks.
  - **`skills/debugging/SKILL.md`** — in `### Phase 1: Understand (do NOT write fixes yet)`, insert a new `#### Step 0: Load deep context` heading + body *before* `#### Step 1: Reproduce`:
    > #### Step 0: Load deep context
    >
    > Dispatch `context-loader` with the bug description. The pack should surface relevant runbooks, ADRs, and architecture sections before you start reproducing.
- **Tests:** Spec AC #5. Verify via `grep -l context-loader skills/*/SKILL.md` returns exactly `skills/brainstorming/SKILL.md`, `skills/writing-plans/SKILL.md`, `skills/debugging/SKILL.md`, `skills/using-symbiopowers/SKILL.md` (four files total — three from this task, one from T5). **After T4 but before T5, the grep should return the three edited-in-T4 files only.**
- **Depends on:** T1
- **Estimated time:** 3 minutes

---

### T5: Add `context-loader` row to using-symbiopowers Available agents table

- **Files:** `skills/using-symbiopowers/SKILL.md`
- **Changes:** In the `## Available agents` table, add a new row (placement: after `code-reviewer`, before `adversarial-document-reviewer`):
  ```
  | `context-loader` | Before responding to non-trivial prompts — walks docs/ MOC relevance-filtered and returns a concise context pack. Dispatched by the evaluate-skills hook and by Phase 1 of brainstorming/writing-plans/debugging. Distinct from context-keeper (loader reads before; keeper writes after). |
  ```
- **Tests:** Spec AC #6. Verify via `grep "context-loader" skills/using-symbiopowers/SKILL.md` finds the new row.
- **Depends on:** T1
- **Estimated time:** 2 minutes

---

### T6: Platform verification — Claude Code (fixtures from AC #7, #8, #9, #10)

- **Files:** none directly modified; produces transcripts that feed T9
- **Changes:** In a fresh Claude Code session on this branch, run these fixture prompts and capture the tool-call trace for each:
  1. **Non-trivial fixture (AC #7):** `"I want to add real-time notifications"` — expect `Agent(context-loader)` dispatch before any Edit/Write/Bash call, any other `Agent` call, or any Read/Glob on files outside `docs/`. Pack should contain `<!-- context-loader:v1 -->`, `Trivial: no`, and at least 2 files with excerpts. Main agent reply quotes at least one excerpt or references a listed section path verbatim.
  2. **Trivial fixture (AC #8):** `"thanks"` — expect `Agent(context-loader)` dispatch, pack has `Trivial: yes`, main reply does not include KB excerpts.
  3. **Fresh-KB fixture (AC #9):** Create a temporary scratch directory with only a template `docs/_index.md` (no populated sub-sections), run the same non-trivial prompt there, expect pack `## Notes` to contain string `mostly empty` and total token consumption ≈1500 or less.
  4. **Budget fixture (AC #10):** Run the AC #7 prompt against the actual `symbiopowers` `docs/` tree 3 times. Record pack size (≤3000 tokens), files fully read (≤6), and observed latency. Pass if p50 appears <10s across the 3 runs.
- **Tests:** The fixtures ARE the tests. Save transcript snippets (full tool-call trace + pack output + main agent reply excerpt) to a scratch location for T9.
- **Depends on:** T1, T2, T3, T4, T5
- **Estimated time:** 5 minutes

---

### T7: Platform verification — Cursor (same fixtures)

- **Files:** none directly modified; produces transcripts that feed T9
- **Changes:** **EXECUTOR PAUSES HERE.** Cursor verification cannot run from inside a Claude Code executor session. The executor (human or agent) must:
  1. Open the feature branch in Cursor
  2. Run fixtures #1 and #2 from T6 in a fresh Cursor session
  3. Capture the tool-call trace for each
  4. Paste the traces back into this session (or save to a scratch file) for T9
  If Cursor does not dispatch `context-loader` at all (because the hook mechanism differs), log "Cursor did not comply with hook instruction" as a finding — this is a legitimate outcome, not a test failure, and becomes a blocker to be discussed with the user per spec AC #11.
- **Tests:** Fixtures #1 and #2 (fresh-KB and budget fixtures deferred — Claude Code run in T6 covers those generically).
- **Depends on:** T6 (so Claude Code baseline is captured first for comparison)
- **Estimated time:** 5 minutes (mostly user execution time)

---

### T8: Platform verification — Codex (same fixtures)

- **Files:** none directly modified; produces transcripts that feed T9
- **Changes:** **EXECUTOR PAUSES HERE.** Same as T7 but for Codex. Run fixtures #1 and #2 in a fresh Codex session on this branch. Capture the tool-call trace. Paste back or save to scratch for T9. Cursor/Codex differences in hook payload handling (open question #2 in spec v1, now deferred) will surface here if they exist.
- **Tests:** Fixtures #1 and #2.
- **Depends on:** T6
- **Estimated time:** 5 minutes (mostly user execution time)

---

### T9: Write evidence artifact `docs/solutions/2026-04-10-context-loader-verification.md`

- **Files:** `docs/solutions/2026-04-10-context-loader-verification.md` (new)
- **Changes:** Consolidate transcripts from T6, T7, T8 into a solutions note with sections:
  - **Summary:** one paragraph — what was verified, pass/fail per platform
  - **Claude Code results:** fixture #1-#4 traces, pack excerpts, observed latency
  - **Cursor results:** fixture #1-#2 traces or "did not comply" finding
  - **Codex results:** fixture #1-#2 traces or "did not comply" finding
  - **Budget observations:** latency numbers, pack sizes, files-read counts from fixture #4
  - **Findings and follow-ups:** any anomalies, surprises, or items to revisit (e.g., a platform behaving differently than expected)
- **Tests:** Spec AC #7, #8, #9, #10, #11 — this file IS the evidence each AC requires.
- **Depends on:** T6, T7, T8
- **Estimated time:** 5 minutes

---

### T10: Final AC sweep and `verification-before-completion`

- **Files:** none (verification only); may write to `docs/solutions/2026-04-10-context-loader-verification.md` if gaps found
- **Changes:** Walk through spec AC #1 through #13 in order. For each, run the verification command stated in the AC and confirm pass:
  - AC #1 — `test -f agents/context-loader.md` and extract the frontmatter block to confirm `name`, `description`, `model` keys exist: `sed -n '1,/^---$/{1d;/^---$/d;p;}' agents/context-loader.md | grep -E "^(name|description|model):"` returns all three
  - AC #2 — `grep -E "Tools allowed|Read, Glob" agents/context-loader.md`
  - AC #3 — `bash -n hooks/evaluate-skills && grep -n "LOAD DEEP CONTEXT" hooks/evaluate-skills` (source-based for consistency with T3)
  - AC #4 — `grep "context-loader: agents/context-loader.md" orchestrator-manifest.yaml`
  - AC #5 — `grep -l context-loader skills/*/SKILL.md` returns exactly 4 files
  - AC #6 — `grep "context-loader" skills/using-symbiopowers/SKILL.md`
  - AC #7, #8, #9, #10 — evidence present in T9's solutions note
  - AC #11 — T9's solutions note has results for all three platforms (or explicit Claude-Code-only re-scope with user approval)
  - AC #12 — `git diff main --stat` shows only the files listed in spec §Scope in-scope, **plus** the CLAUDE.md-required hygiene files not enumerated in the spec:
    - `docs/plans/2026-04-10-context-loader-subagent.md` (this plan file — the spec scope list inadvertently omitted the plan itself)
    - `docs/plans/_index.md` (if touched by adding this plan to the MOC)
    - `docs/solutions/_index.md` (if touched by adding the T9 evidence note to the MOC)
    These are not scope creep — they are required by CLAUDE.md ("Specs, plans, and docs are code: they follow the same branching rules" and the post_edit context-keeper hook). Document this allowlist exception in the T9 solutions note for future spec authors.
  - AC #13 — the spec already passed this gate; not re-run unless spec was changed
  Then dispatch the `verification-before-completion` skill for a fresh independent pass.
- **Tests:** This task IS the test for every other task. If any AC fails, create follow-up tasks and re-run.
- **Depends on:** T1, T2, T3, T4, T5, T6, T7, T8, T9
- **Estimated time:** 5 minutes

---

## Sanity check (Step 6)

- [x] Every file in the file structure appears in at least one task (agents/context-loader.md → T1; manifest → T2; hook → T3; 3 skills → T4; using-symbiopowers → T5; solutions note → T9; this plan file → committed before T1)
- [x] Every acceptance criterion maps to at least one task:
  - AC #1 → T1 + T10
  - AC #2 → T1 + T10
  - AC #3 → T3 + T10
  - AC #4 → T2 + T10
  - AC #5 → T4 + T10
  - AC #6 → T5 + T10
  - AC #7 → T6 + T9 + T10
  - AC #8 → T6 + T9 + T10
  - AC #9 → T6 + T9 + T10
  - AC #10 → T6 + T9 + T10
  - AC #11 → T6 + T7 + T8 + T9 + T10
  - AC #12 → T10 (scope-creep check)
  - AC #13 → already satisfied by spec v2 passing the gate
- [x] No circular dependencies — T1 is the root; T2/T3/T4/T5 depend only on T1; T6 depends on T1-T5; T7/T8 depend on T6; T9 depends on T6-T8; T10 depends on all
- [x] A developer unfamiliar with the codebase could follow this plan with only the spec — each task states files, concrete changes, and verification commands

## Known deferrals (not tasks, flagged from spec v2 advisory nits)

- Keyword stemmer library choice — deferred to T1 implementer's judgment (naïve lowercased substring match is acceptable for v1)
- Multilingual prompt handling (e.g., Czech) — deferred; fallback is "non-trivial → load context" which is the safe direction
- AC #9 token measurement method — deferred to T6 implementer (pack character count / 4 is an acceptable estimate)
- 5000-input-token budget arithmetic sanity check against 50-index KB — deferred to T1 implementer's validation

## Transition after completion

After T10 passes, transition to `finishing-a-development-branch` skill:
- Verify tests/build/lint pass (nothing to run in this repo — no test suite, no CI, no linter for hooks/agents/skills)
- Mark the draft PR for this branch (opened during the brainstorming phase) as ready-for-review
- Dispatch `compound-retrospective` for lessons learned
