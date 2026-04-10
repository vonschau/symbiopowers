# Spec: context-loader subagent for deep MOC traversal

**Date:** 2026-04-10
**Branch:** `feature/deeper-docs-context-loading`
**Status:** Draft v2 — revised after adversarial-document-reviewer feedback

## Goal

Every non-trivial user prompt — whether at session start OR when a user invokes a skill like `/brainstorming`, `/writing-plans`, or `/debugging` mid-session — should trigger a **relevance-filtered walk of the `docs/` Map-of-Content (MOC) knowledge base** before the main agent reasons about the task, so that it operates with the *actual* project context and not just the top-level `docs/_index.md`.

**Success looks like:** For any prompt or skill invocation that touches project work, the main agent's response is demonstrably informed by deeper KB sections (architecture, conventions, domain, ADRs, specs, etc.), loaded through a single subagent roundtrip that returns a concise, filtered context pack. The loading step is testable via transcript inspection — not just "vibes".

## Problem

The `docs/` knowledge base is explicitly designed as a **Map of Content**: each directory has an `_index.md` with one-line descriptions so agents can navigate purposefully (per `docs/_index.md` "How to use this knowledge base" section). In practice, agents read the root `docs/_index.md`, see the section names, and stop. The MOC is a tree they're told exists but never told to walk.

Two concrete failure points:

1. **Hook layer:** `hooks/evaluate-skills` (UserPromptSubmit) only prescribes *"READ CONTEXT: If docs/_index.md exists, read it to understand the project."* No traversal instruction.
2. **Skill layer:** Mid-session skill invocations (e.g., user types `/brainstorming` halfway through a session) re-enter a skill's Phase 1 that says *"Read the landscape"* (vague) or, for `debugging`, doesn't mention docs at all. The hook has already fired on an earlier prompt — it doesn't fire again per-skill-invocation.

A fix that only touches the hook would leave the skill-layer gap open. This spec fixes **both layers** in one change.

## Chosen approach

**Two-layer fix built around a single dedicated `context-loader` subagent:**

### Layer 1 — Hook-level baseline (best-effort instruction)

`hooks/evaluate-skills` is a bash script that emits a text checklist into the prompt context. It cannot *force* the main agent to dispatch a subagent — it can only instruct, and the main agent is the one that actually issues `Agent(context-loader)` using the prompt text it already holds in context. This is **best-effort compliance**, not deterministic orchestration. The spec treats it that way explicitly. The hook is strengthened with a clear, prominent LOAD DEEP CONTEXT step; compliance is enforced at the same level as the existing CHECK BRANCH and EVALUATE SKILLS steps (all of which are also best-effort instructions the model chooses to follow).

### Layer 2 — Skill Phase 1 reinforcement

Three skills add **one-line directives** to their Phase 1 sections instructing the agent to invoke `context-loader` before proceeding with the rest of the skill:
- `skills/brainstorming/SKILL.md` Phase 1
- `skills/writing-plans/SKILL.md` Step 1
- `skills/debugging/SKILL.md` Phase 1

These edits are surgical: one sentence each. They cover the mid-session skill invocation case the hook alone cannot reach.

### The agent itself

`agents/context-loader.md` is a new agent with `Read` + `Glob` only. It walks the MOC relevance-filtered against the user's prompt and returns a concise, uniformly-formatted markdown pack with an explicit `Trivial: yes|no` marker so both the main agent and any future tooling can parse a single, consistent format.

**Why this is the right shape:**
- **Precise:** Dedicated agent file encodes the MOC traversal protocol as first-class content.
- **Reusable:** Same agent dispatched from both the hook instruction and skill Phase 1s.
- **Testable:** A grep-able marker in the pack (`<!-- context-loader:v1 -->`) makes AC verification concrete.
- **Platform-visible:** `Agent` tool exists on Claude Code, Cursor, and Codex (see `using-symbiopowers` platform mapping). Gemini CLI is out of scope because it has no subagent tool.
- **Scope-honest:** Fixes both the hook-layer and skill-layer sources of the problem in one change.

### Rejected alternatives

- **Approach B (reuse generic `Explore` agent):** Fragile; traversal logic lives as a bash string. Can't be reused from skills without duplicating the prompt.
- **Approach C (Approach A + heuristic hook gating):** Bash complexity and false negatives for an optimization we may not need yet. Early-return inside the agent is the first line of defense; gating can be added later if latency proves painful.
- **Bash-only MOC walk inside the hook (no subagent at all):** Considered in response to blocker 1. Rejected because bash cannot do relevance filtering against the prompt's semantics and would either dump the whole KB (context bloat) or require a non-trivial keyword matcher in bash. The subagent is the right tool even with the best-effort caveat.

## Scope

### In scope (v1)

1. **New agent file** `agents/context-loader.md` (see Technical design below).
2. **Hook edit:** `hooks/evaluate-skills` gains a LOAD DEEP CONTEXT step (see Hook edit below).
3. **Skill edits:** One-line additions to Phase 1 of `brainstorming`, `writing-plans`, `debugging` skills.
4. **Manifest registration:** `orchestrator-manifest.yaml` adds `context-loader: agents/context-loader.md` as a flat top-level entry under `agents:` — matching the existing schema used by `context-keeper` and `code-reviewer`. **No schema change.**
5. **using-symbiopowers update:** One new row in the "Available agents" table.
6. **Platform verification:** Before the branch merges, run the demo prompts (see Acceptance criteria) on Claude Code, Cursor, and Codex. Capture tool-call traces. Document results in the plan or a solutions note.

### Out of scope (explicit)

- **Gemini CLI support** — no subagent tool. The hook's LOAD DEEP CONTEXT step includes an inline fallback phrasing ("If the Agent tool is unavailable, manually walk `docs/_index.md` and its referenced `_index.md` files to depth 2") so Gemini users see guidance rather than a broken instruction, but no automated traversal.
- **Cross-prompt caching within a session** — each prompt re-dispatches. Simpler model, fewer stale-context bugs. Revisit if telemetry shows high redundancy.
- **Embeddings or pre-computed task→doc maps** — over-engineering for v1.
- **Phase-1 edits to skills beyond the three listed** — `executing-plans`, `subagent-driven-development`, etc. are not modified. Their invocation flows don't re-enter the KB the same way.

## Technical design

### Agent definition — `agents/context-loader.md`

**Frontmatter** (matches the existing `context-keeper.md` style):

```yaml
---
name: context-loader
description: |
  Dispatched before responding to a non-trivial user prompt or at the start of a reasoning-heavy skill. Walks docs/ MOC relevance-filtered against the prompt and returns a concise context pack so the main agent reasons with real project context instead of only the root index. Examples: <example>Context: User invokes /brainstorming mid-session to discuss caching. user: "/brainstorming add Redis caching" assistant: Dispatches context-loader with the prompt. Receives a pack referencing docs/architecture/components.md and docs/conventions/performance.md. Uses both in the clarifying questions. <commentary>Skill-layer invocation gets deep context, not just root index.</commentary></example> <example>Context: First prompt of a session, user asks to fix an auth bug. user: "login is broken on staging" assistant: Hook checklist dispatches context-loader. Pack returns runbooks/incident-response.md and architecture/auth.md excerpts. <commentary>Hook-layer baseline fires on first prompt of a session.</commentary></example>
model: inherit
---
```

**Role:** Walk `docs/` MOC and return a concise, relevance-filtered pack for the main agent.

**Tools allowed:** `Read`, `Glob`. Nothing else.

**Input contract:** The main agent passes the user's verbatim prompt text. (The main agent holds the prompt; the hook emits only the instruction. This flow is stated explicitly in the agent body and in the hook edit.)

**Protocol (executed in order):**

1. **Triviality gate (safety valve, not optimization).** If the prompt is:
   - Trimmed length ≤ 5 words AND contains no action keyword (add, fix, build, change, refactor, implement, design, plan, debug, investigate, review, explain, why, how, can, ship, merge, deploy), OR
   - A pure acknowledgment (regex: `^(thanks|ok|continue|yes|no|sure|got it)\.?$` case-insensitive), OR
   - A pure meta-question about the agent itself ("what model", "which claude")

   return a **trivial-marked pack**:
   ```markdown
   <!-- context-loader:v1 -->
   # Context pack
   Trivial: yes
   Reason: <one-line reason>
   ```

   **This gate saves the MOC walk cost, not the dispatch cost.** The dispatch roundtrip has already been paid by the time the subagent runs. It is a safety valve to prevent pointless KB reads, not a latency optimization.

2. **Read root.** Read `docs/_index.md`. Extract the list of sections with their one-line descriptions.

3. **Fresh-KB handling.** If `docs/_index.md` exists but most section `_index.md` files are missing or contain only template placeholders (`<!-- TODO: ... -->`), return a near-empty pack with a note: `KB initialized but mostly empty — minimal context available.` Do not consume the full budget searching for content that isn't there.

4. **Relevance scoring (hybrid).** For each section, score relevance against the prompt using:
   - **Deterministic keyword match first** — intersect prompt tokens (lowercased, stemmed) with section description tokens. Sections with zero overlap are `irrelevant` unless bumped by step (b).
   - **LLM judgment second** — for sections that pass the keyword filter OR that have ambiguous keywords, the agent uses its own judgment to promote/demote. This bounds the input tokens the subagent consumes: the LLM pass runs over section descriptions only (≤30 lines per section index), not full files.
   - Labels: `relevant`, `maybe`, `irrelevant`.

5. **Descend into relevant sections.** For each `relevant` section, read its `_index.md`, score children the same way, recurse into `relevant` children up to **depth 3** from root.

6. **Read the top-K files.** From accumulated `relevant` file candidates, read up to **6 files** fully. Prefer files whose descriptions match multiple prompt keywords. (Reduced from 8 to fit the revised budget.)

7. **Extract excerpts.** For each fully-read file, keep at most **2 excerpts of ≤25 lines each** that are directly load-bearing. Drop boilerplate.

8. **Return the pack.**

**Output contract — ONE uniform markdown format for all cases:**

```markdown
<!-- context-loader:v1 -->
# Context pack

Trivial: no
Prompt summary: <one line>

## Relevant sections walked
- `docs/architecture/_index.md` — <why relevant, 1 line>
- `docs/conventions/_index.md` — <why relevant, 1 line>

## Files with excerpts
### `docs/architecture/components.md`
<≤25 lines verbatim>

### `docs/conventions/testing.md`
<≤25 lines verbatim>

## Files noted but not read
- `docs/adr/0003-auth-model.md` — possibly relevant; skipped to stay in budget

## Notes
<gaps, contradictions, stale-looking content, fresh-KB flag, etc>
```

For trivial prompts, the same format with `Trivial: yes` and only the marker + reason line. **No JSON format anywhere.** One parser, one contract.

**Hard limits (stated in agent body, verified by reviewer):**
- Max 6 files fully read (was 8)
- Max 2 excerpts per file (was 3)
- Max 25 lines per excerpt (was 30)
- Pack output ≤ 3000 tokens (was 4000)
- **Latency target:** p50 < 10s on a 50-index KB; p95 < 20s
- **Input token target:** subagent consumes < 5000 input tokens per invocation
- No file may be read that isn't reachable from `docs/_index.md` via `_index.md` descent

**Budget-exceeded fallback:** If the agent determines the walk will exceed the budget (e.g., a KB with 200+ files and many ambiguous matches), it truncates to root-level sections only, emits a partial pack, and notes the truncation in the `## Notes` section. The main agent still gets something useful.

**Failure modes:**
- `docs/_index.md` missing → return marker + `Error: kb_not_initialized`. Main agent proceeds without KB.
- Broken `_index.md` link → log in `## Notes`, continue.
- Section `_index.md` exceeds 500 lines (violates project rule) → log in `## Notes`, still process.

### Hook edit — `hooks/evaluate-skills`

Current step 2 stays. Insert new step 3 (renumber subsequent steps):

```bash
# Added between current step 2 (READ CONTEXT) and current step 3 (EVALUATE SKILLS):
3. LOAD DEEP CONTEXT: Dispatch the \`context-loader\` subagent via the Agent tool, passing the user's verbatim prompt (which you already hold in your context). Wait for the context pack. Use the excerpts as your working knowledge-base context for the rest of this response. If the pack is marked \`Trivial: yes\`, proceed without KB context. If the Agent tool is unavailable on your platform (e.g., Gemini CLI), manually walk \`docs/_index.md\` and its referenced \`_index.md\` files to depth 2 yourself before proceeding.
```

**Flow is explicit:** hook emits the instruction → main agent reads instruction → main agent dispatches `Agent(context-loader)` with the prompt *it* already has → pack returns → main agent incorporates it. No magic.

No bash logic changes. The hook stays a pure template emitter.

### Skill Phase 1 edits (surgical)

**`skills/brainstorming/SKILL.md` Phase 1 — add as the first bullet:**
> **0. Load deep context.** Dispatch `context-loader` with the user's prompt. Use the returned pack (not just `docs/_index.md`) as the basis for "reading the landscape" below.

**`skills/writing-plans/SKILL.md` Step 1 — add as the first bullet:**
> - **Load deep context first.** Dispatch `context-loader` with the spec path and task summary. Use the returned pack to understand surrounding architecture and conventions before decomposing tasks.

**`skills/debugging/SKILL.md` Phase 1 — add as a new Step 0:**
> **Step 0: Load deep context.** Dispatch `context-loader` with the bug description. The pack should surface relevant runbooks, ADRs, and architecture sections before you start reproducing.

Each edit is one sentence. No restructuring of the surrounding phases.

### Manifest registration — `orchestrator-manifest.yaml`

Add one flat line under `agents:` (matches existing schema for `context-keeper` and `code-reviewer` — **no nesting, no new sub-structure**):

```yaml
agents:
  context-keeper: agents/context-keeper.md
  code-reviewer: agents/code-reviewer.md
  context-loader: agents/context-loader.md    # new
  gates:
    - ...
```

### `using-symbiopowers` update

Add one row to the "Available agents" table:

| `context-loader` | Before responding to non-trivial prompts — walks docs/ MOC relevance-filtered and returns a concise context pack. Dispatched by the evaluate-skills hook and by Phase 1 of brainstorming/writing-plans/debugging. |

Distinct from `context-keeper`: loader reads *before* the response; keeper writes *after* code changes. Both are "context-*" but they run at opposite ends of the turn.

## Open questions (remaining after v2 revision)

1. **Platform verification execution:** When exactly does the Claude Code / Cursor / Codex verification happen? Proposed: as the last task in the implementation plan, before the PR goes ready-for-review. Captured in a solutions note or PR description. Confirm during planning.
2. **Keyword stemmer for triviality gate:** The gate references "stemmed" token intersection but doesn't specify a library. For v1 a naïve lowercased-substring match is sufficient; flag if the agent author wants something stronger.
3. **What if the user's prompt is multilingual?** The project has Czech speakers (see commit history). The relevance gate's English action-keyword list will miss Czech prompts. Acceptable for v1 because the fallback is "non-trivial" (load context anyway), but worth a line in the agent doc.

## Acceptance criteria

Each item below is individually verifiable by a reviewer with command-line access and a copy of the branch:

1. **File exists:** `agents/context-loader.md` exists with frontmatter (`name`, `description`, `model: inherit`), matching the format of `agents/context-keeper.md`.
2. **Tool restriction documented:** The agent body explicitly states "Tools allowed: Read, Glob." No `Edit`/`Write`/`Bash`/nested `Agent` references in the body.
3. **Hook updated:** `hooks/evaluate-skills` contains a step that mentions `context-loader` and `Agent tool`. Step numbering is contiguous. `diff HEAD main` shows the edit.
4. **Manifest updated:** `orchestrator-manifest.yaml` contains `context-loader: agents/context-loader.md` as a flat key under `agents:`. No new nested structure.
5. **Skill edits applied:** `brainstorming`, `writing-plans`, and `debugging` SKILL.md files each reference `context-loader` in their Phase 1 / Step 1 section. `grep -l context-loader skills/*/SKILL.md` returns exactly those three files.
6. **using-symbiopowers updated:** A new row referencing `context-loader` exists in the "Available agents" table.
7. **Demo run — non-trivial prompt (grep-based verification):**
   - Fixture: on this branch, run a session with prompt `"I want to add real-time notifications"`.
   - Verification: the transcript (or tool-call log) contains an `Agent` call to `context-loader` BEFORE the main agent issues any Edit/Write/Bash call, any other `Agent` call, or any Read/Glob on files outside `docs/`. (Read/Glob inside `docs/` is permitted only if the main agent is supplementing the pack after receiving it, not shortcutting around the dispatch.) The returned pack contains the marker `<!-- context-loader:v1 -->` and has `Trivial: no`. The main agent's reply either quotes at least one excerpt from the pack or references one of the listed section paths verbatim.
   - Evidence artifact: save the transcript snippet to `docs/solutions/2026-04-XX-context-loader-verification.md` as part of the finishing-a-development-branch step.
8. **Demo run — trivial prompt:**
   - Fixture: prompt `"thanks"`.
   - Verification: transcript contains `context-loader` dispatch, the returned pack has `Trivial: yes`, and the main agent's reply does not include any KB excerpts. Saved to the same solutions file.
9. **Demo run — fresh KB:**
   - Fixture: a fresh `project-init` state with only template placeholders.
   - Verification: the pack's `## Notes` section contains the string `mostly empty`. The agent does not consume more than ~1500 tokens total.
10. **Budget compliance on this project's actual KB:**
    - Run a representative non-trivial prompt on `symbiopowers` itself. Pack output ≤ 3000 tokens. No more than 6 files fully read. Latency observed and recorded (pass if p50 appears < 10s across 3 runs).
11. **Platform verification:** Demo run #7 executed on Claude Code, Cursor, and Codex. Results (pass / fail per platform) documented in the solutions file. Cursor or Codex failure is a blocker for merging unless explicitly re-scoped to Claude Code v1 with user approval.
12. **No scope creep:** `git diff main --stat` shows changes limited to: `agents/context-loader.md` (new), `hooks/evaluate-skills`, `orchestrator-manifest.yaml`, `skills/brainstorming/SKILL.md`, `skills/writing-plans/SKILL.md`, `skills/debugging/SKILL.md`, `skills/using-symbiopowers/SKILL.md`, `docs/specs/2026-04-10-context-loader-subagent.md`, and the final solutions verification note. No other files.
13. **Passes the adversarial-document-reviewer gate** before the spec is considered approved.

## Changes from v1 (for reviewer orientation)

- **Blocker 1 (hook_cannot_dispatch_subagents):** Mechanism re-stated honestly. Hook is best-effort instruction, not deterministic orchestration. Flow (hook emits → main agent dispatches with its own prompt → pack returns) is explicit in both Technical design and Hook edit sections.
- **Blocker 2 (output_contract_internally_contradictory):** ONE markdown format with `Trivial: yes|no` marker. JSON removed entirely. Open question about "human-readable" resolved in favor of markdown.
- **Blocker 3 (latency_budget_unbounded):** Budgets stated: p50 < 10s, < 5000 input tokens, ≤ 6 files, ≤ 3000-token pack. Budget-exceeded fallback defined. Hybrid deterministic + LLM relevance scoring caps input tokens.
- **Blocker 4 (triviality_heuristic):** Heuristic strengthened (word count + action-keyword list + explicit regexes). Safety-valve vs optimization distinction stated explicitly in the protocol.
- **Blocker 5 (ac6_unverifiable):** AC #7 now specifies fixture prompt, transcript inspection, grep-able marker (`<!-- context-loader:v1 -->`), and evidence artifact path.
- **Blocker 6 (scope_out_contradicts_problem_statement):** Two-layer fix. Skill Phase 1 sections for brainstorming/writing-plans/debugging now get one-line edits in THIS spec. Problem statement and chosen approach both acknowledge the two layers.
- **Open q manifest schema:** Resolved. Flat key under `agents:`, matching existing `context-keeper` and `code-reviewer` entries. No schema change.
- **Open q naming:** Kept `context-loader`. Distinction from `context-keeper` stated in `using-symbiopowers` row ("loader reads before; keeper writes after").
- **Open q platform verification:** Promoted from advisory to blocking AC (#11). Must run on all three platforms before merge.
- **Open q fresh-KB handling:** Explicit protocol step and AC (#9).
- **Open q Gemini:** Fallback phrasing included in hook step so the instruction is still useful to Gemini users even without `Agent` dispatch.
