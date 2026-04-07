# symbiopowers

**symbiopowers** is an enterprise-oriented orchestration layer for AI coding agents. It provides a complete, self-contained set of **rules** (`AGENTS.md`), a **manifest** (`orchestrator-manifest.yaml`), **skills** under `core/skills/`, **gate and pillar agents** under `core/agents/`, and **hook semantics** — everything needed to enforce disciplined workflows: brainstorm → spec → plan → TDD → execution → review → validation → retrospective.

Target environments: **Cursor**, **Claude Code**, **Codex**, **Gemini CLI** (and compatible setups). One repo, one source of truth for how agents behave.

---

## How it works

1. **Session starts** — The agent loads `AGENTS.md` and applies `git-workflow`: creates a prefixed working branch from baseline, or asks whether to continue on the current branch.

2. **Ideas become specs** — `brainstorming` drives Socratic exploration and produces specs under `docs/`. `adversarial-document-reviewer` (gate) stress-tests the spec before planning.

3. **Specs become plans** — `writing-plans` decomposes specs into bite-sized tasks with file maps. `feasibility-reviewer` checks against repo reality; `product-lens-reviewer` checks PRD alignment.

4. **Execution** — `executing-plans` for single-session work, or `subagent-driven-development` with two-stage review per task. `using-git-worktrees` and `dispatching-parallel-agents` enable parallel isolated workspaces. `test-driven-development` enforces RED–GREEN–REFACTOR.

5. **Review** — `requesting-code-review` dispatches the `code-reviewer` agent with structured context. `receiving-code-review` processes feedback rigorously — no performative responses.

6. **Validation wall (profile B)** — `validation-aggregator` coordinates pillar reviews (concurrency cap, deduplication, confidence thresholds). Five pillar agents under `core/agents/pillars/`.

7. **Branch completion** — `finishing-a-development-branch` runs the end-of-branch checklist. `verification-before-completion` gates claims with fresh evidence. `compound-retrospective` captures lessons and proposes policy diffs.

---

## Repository layout

| Path | Purpose |
|------|---------|
| `AGENTS.md` | Root rules: authority links, git + PR workflow, which skills to load |
| `orchestrator-manifest.yaml` | Single source of truth: baselines, prefixes, profile, limits, thresholds, agent paths |
| `core/skills/` | All Symbio skills (15 total) |
| `core/agents/` | Code reviewer, gate agents, pillar agents |
| `core/hooks/HOOKS.md` | Cross-platform hook intents (pre_write, pre_commit, post_implement) |
| `vendor/superpowers/` | Git subtree of [obra/superpowers](https://github.com/obra/superpowers) — **reference only** |
| `vendor/bmad/` | Git subtree of [BMAD-METHOD](https://github.com/bmad-code-org/BMAD-METHOD) — **reference only** |
| `scripts/` | Sync script + tests |
| `platforms/` | Per-IDE integration notes and sync artifacts |
| `docs/` | Design specs, plans, checklists |

---

## Skills (`core/skills/`)

### Workflow skills

| Skill | Role |
|-------|------|
| `git-workflow` | Baseline detection, branch prefixes, session question, draft → ready PR lifecycle |
| `brainstorming` | Socratic exploration → spec under `docs/`; no code until approval |
| `writing-plans` | File structure map → bite-sized tasks (2-5 min each) |
| `executing-plans` | Single-session plan execution with progress tracking |
| `subagent-driven-development` | Fresh subagent per task, two-stage review (spec + quality) |
| `dispatching-parallel-agents` | Fan-out to 3+ independent agents with isolated context |
| `finishing-a-development-branch` | End-of-branch checklist: tests → base branch → PR → retrospective |

### Quality skills

| Skill | Role |
|-------|------|
| `test-driven-development` | RED → GREEN → REFACTOR; no production code without failing test |
| `systematic-debugging` | Phase 1: reproduce/isolate/evidence; Phase 2: root cause → minimal fix |
| `verification-before-completion` | Gate: identify → run → read → verify → only then claim done |
| `requesting-code-review` | Dispatch reviewer with structured context packet |
| `receiving-code-review` | Process feedback rigorously; restate → check → evaluate → implement |
| `using-git-worktrees` | Isolated workspaces for parallel work |

### Orchestration skills

| Skill | Role |
|-------|------|
| `validation-aggregator` | Parallel pillar fan-out, dedup, confidence gating |
| `compound-retrospective` | Lessons to `docs/solutions/`, proposed policy diffs |

---

## Agents (`core/agents/`)

### Code reviewer

| Agent | Role |
|-------|------|
| `code-reviewer` | Plan alignment, code quality, architecture, test coverage; structured findings |

### Gates (document/plan review)

| Agent | Role |
|-------|------|
| `adversarial-document-reviewer` | Contradictions, hidden assumptions, edge cases, spec gaps |
| `feasibility-reviewer` | Plan vs toolchain, CI, migrations, buildability |
| `product-lens-reviewer` | Plan vs PRD scope, non-goals, success metrics |

### Pillars (implementation review)

| Agent | Role |
|-------|------|
| `quality-architecture-lead` | Layering, conventions, coupling, "AI slop" signals |
| `testing-correctness-lead` | TDD alignment, assertion quality, async, adversarial angles |
| `security-lead` | OWASP-oriented, secrets, supply-chain, agentic risks |
| `accessibility-lead` | WCAG 2.1 AA, confidence thresholds from manifest |
| `documentation-lead` | Link rot, terminology drift, API/docs alignment |

---

## The full workflow

| Phase | Skills & agents |
|-------|-----------------|
| **1. Brainstorm & spec** | `brainstorming` → spec under `docs/` → gate: `adversarial-document-reviewer` |
| **2. Plan** | `writing-plans` → gates: `feasibility-reviewer`, `product-lens-reviewer` |
| **3. Execute** | `executing-plans` or `subagent-driven-development`; `using-git-worktrees` for isolation; `test-driven-development` |
| **4. Review** | `requesting-code-review` → `code-reviewer` → `receiving-code-review` |
| **5. Validate** | `validation-aggregator` → 5 pillar agents (profile B, capped concurrency) |
| **6. Finish** | `finishing-a-development-branch` → `verification-before-completion` → `compound-retrospective` |

---

## Vendor subtrees (reference only)

`vendor/` contains git subtrees used **exclusively as inspiration** for developing and refining our own skills and agents. They are **not loaded, not executed, not part of the plugin output**.

| Subtree | Source | Purpose |
|---------|--------|---------|
| `vendor/superpowers/` | [obra/superpowers](https://github.com/obra/superpowers) | Proven skill patterns, hook architecture, agent design |
| `vendor/bmad/` | [BMAD-METHOD](https://github.com/bmad-code-org/BMAD-METHOD) | Structured workflow phases, persona-based agents, party mode concepts |

### Updating subtrees

```bash
git subtree pull --prefix=vendor/superpowers https://github.com/obra/superpowers.git main --squash
git subtree pull --prefix=vendor/bmad https://github.com/bmad-code-org/BMAD-METHOD.git main --squash
```

---

## Quick start

```bash
cd scripts && npm install
cd ..
node scripts/sync-orchestrator.mjs "$(pwd)"
```

```bash
cd scripts && npm test
```

If sync fails with "Missing agent files", ensure every path under `orchestrator-manifest.yaml` → `agents` exists.

---

## Installation by platform

### Cursor

See [platforms/cursor/README.md](platforms/cursor/README.md). Point project rules at `AGENTS.md` and `core/skills/`.

### Claude Code

See [platforms/claude/README.md](platforms/claude/README.md). Configure plugin metadata to load `core/skills/`.

### Codex

See [platforms/codex/README.md](platforms/codex/README.md). Set up `core/skills/` paths per Codex plugin docs.

### Gemini CLI

See [platforms/gemini/README.md](platforms/gemini/README.md). Use extension overlay pointing to `core/skills/`.

---

## Philosophy

- **Test-driven development** where policy requires it
- **Systematic over ad-hoc** — gates, manifest, aggregator
- **Evidence over claims** — verification-before-completion, structured reviewer outputs
- **Enterprise alignment** — git/PR discipline, validation pillars, documentation coherence
- **Self-contained** — all skills and agents are ours; vendor subtrees are reference only

---

## Contributing

1. Use the git workflow from `AGENTS.md` (feature/fix/chore/release branches, PRs).
2. For new skills, follow patterns in existing `core/skills/*/SKILL.md`.
3. After changing `orchestrator-manifest.yaml`, run sync and tests.
4. Consult `vendor/superpowers/` and `vendor/bmad/` for inspiration, but write original content.

---

## License

See [LICENSE](LICENSE). Third-party attributions: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
