# symbiopowers

**symbiopowers** is an **enterprise-oriented orchestration layer** for AI coding agents. It ships **rules** (`AGENTS.md`), a **manifest** (`orchestrator-manifest.yaml`), **Symbio-specific skills** under `core/skills`, **gate and pillar agents** under `core/agents`, **hook semantics**, and a **vendored copy** of [Superpowers](https://github.com/obra/superpowers) so you get the same proven workflow (brainstorm → spec → plan → TDD → subagent execution → finish branch) **plus** organizational gates: adversarial spec review, feasibility and product-alignment plan review, and consolidated validation across quality, testing, security, accessibility, and documentation.

Target environments: **Cursor**, **Claude Code**, **Codex**, **Gemini CLI** (and compatible setups). One repo is intended to be the **source of truth** for how agents behave across those tools.

Design background (Czech): [Enterprise orchestrator design spec](docs/superpowers/specs/2026-04-07-enterprise-orchestrator-plugin-design.md).

---

## How it works

1. **Session starts** — The agent loads root **`AGENTS.md`** and applies **`core/skills/git-workflow`**: if you are on a baseline branch (`main` / `master` / `test`), it creates a prefixed working branch; if not, it asks whether to continue on the current branch or branch from baseline. Specs and docs follow the same rules as code.

2. **Ideas become specs** — Vendored **`brainstorming`** and related Superpowers skills drive Socratic refinement and written specs under `docs/`. **`adversarial-document-reviewer`** (gate) stress-tests the spec before planning.

3. **Specs become plans** — **`writing-plans`** produces bite-sized tasks. **`feasibility-reviewer`** checks the plan against repo reality; **`product-lens-reviewer`** checks it against PRD intent.

4. **Isolated execution** — **`using-git-worktrees`** (vendor) gives parallel, clean workspaces. **`subagent-driven-development`** or **`executing-plans`** runs tasks with review loops. **`test-driven-development`** enforces RED–GREEN–REFACTOR where policy requires it.

5. **Validation wall (profile B)** — After substantive changes, **`validation-aggregator`** coordinates pillar reviews (parallelism cap, deduplication, confidence thresholds—especially for accessibility). Individual leads live under `core/agents/pillars/`.

6. **Branch completion** — Draft PRs early; move to ready-for-review after reviews. **`finishing-a-development-branch`** (vendor) plus **`compound-retrospective`** capture lessons in `docs/solutions/` and propose policy diffs for humans to apply.

Agents are nudged to **invoke the right skills before work**—same philosophy as Superpowers: workflows are mandatory where your rules say so, not optional tips.

---

## Repository layout

| Path | Purpose |
|------|---------|
| `AGENTS.md` | Root rules: authority links, **git + PR workflow**, which skills to load first |
| `orchestrator-manifest.yaml` | **Single source of truth**: baseline branches, branch prefixes, profile **B**, validator limits, accessibility thresholds, lists of gate/pillar agent files, sync output dirs |
| `core/skills/` | Symbio skills: `git-workflow`, `validation-aggregator`, `compound-retrospective` |
| `core/agents/gates/` | Document/plan gates: adversarial spec, feasibility, product lens |
| `core/agents/pillars/` | Post-implementation leads: quality/architecture, testing/correctness, security, accessibility, documentation |
| `core/hooks/HOOKS.md` | Cross-platform hook **intents** (pre_write, pre_commit, post_implement); where a platform has no hooks, skills enforce the same checks |
| `vendor/superpowers/` | **Pinned snapshot** of upstream Superpowers (skills, agents, plugin metadata, hooks). Version commit in `vendor/SUPERPOWERS_VERSION` |
| `vendor/SUPERPOWERS_VERSION` | Git SHA of `obra/superpowers` `main` at vendor time |
| `scripts/sync-orchestrator.mjs` | Reads manifest, **verifies** every listed agent path exists, writes `platforms/*/orchestrator-sync-report.json` |
| `scripts/tests/` | **Vitest** tests for the sync script |
| `platforms/{cursor,claude,codex,gemini}/` | Per-IDE notes, sync artifacts, Gemini overlay template |
| `docs/superpowers/` | Design spec, implementation plan, release checklists |

---

## Quick start (this repository)

```bash
cd scripts && npm install
cd ..
node scripts/sync-orchestrator.mjs "$(pwd)"
```

```bash
cd scripts && npm test
```

If sync fails with “Missing agent files”, ensure every path under `orchestrator-manifest.yaml` → `agents` exists under `core/agents/`.

**Release discipline:** [docs/superpowers/checklists/release-smoke.md](docs/superpowers/checklists/release-smoke.md)

---

## Installation & integration by platform

symbiopowers is **not** only a marketplace plugin id—you wire this **repository** (or a fork/copy) into each tool. Details vary by product; platform folders hold pointers.

### Cursor

See [platforms/cursor/README.md](platforms/cursor/README.md). Point project rules (or your plugin setup) at this repo’s **`AGENTS.md`** and skill roots from the manifest (`core/skills`, `vendor/superpowers/skills`).

### Claude Code

See [platforms/claude/README.md](platforms/claude/README.md). Combine `vendor/superpowers/.claude-plugin` metadata with extra paths to **`core/skills`** per current Claude plugin docs.

### Codex

See [platforms/codex/README.md](platforms/codex/README.md). Follow `vendor/superpowers/.codex/INSTALL.md`, substituting Symbio **`core/skills`** + vendored skills paths.

### Gemini CLI

See [platforms/gemini/README.md](platforms/gemini/README.md) and `platforms/gemini/gemini-extension.overlay.json`. Align with `vendor/superpowers/gemini-extension.json` conventions (`gemini extensions install` against upstream docs).

### Verify integration

Open a **new session**, confirm the agent loads **`AGENTS.md`**, and trigger a known skill (e.g. “help me plan this feature” should pull Superpowers **`writing-plans`** / planning flow; “what branch should I use?” should apply **`git-workflow`**).

---

## The full workflow (Symbio + Superpowers)

| Phase | Primary mechanisms |
|-------|-------------------|
| **1. Brainstorm & spec** | Superpowers **`brainstorming`**; output specs under `docs/`; **no code** until approval; gate **`adversarial-document-reviewer`** |
| **2. Context & repo map** | Superpowers / your brownfield skills; greenfield vs brownfield per design spec |
| **3. Implementation plan** | **`writing-plans`**; gates **`feasibility-reviewer`**, **`product-lens-reviewer`** |
| **4. Execute** | **`using-git-worktrees`**, **`subagent-driven-development`** or **`executing-plans`**, **`test-driven-development`** |
| **5. Review between tasks** | **`requesting-code-review`**, **`receiving-code-review`** (vendor) |
| **6. Consolidated validation** | **`validation-aggregator`** + pillar agents; profile **B** runs full pillar set with caps/thresholds from manifest |
| **7. Finish & learn** | **`finishing-a-development-branch`**; **`compound-retrospective`** for `docs/solutions/` |

**The agent should consult relevant skills before acting**—same discipline as Superpowers, extended with Symbio gates and git/PR rules.

---

## What’s inside

### Symbio skills (`core/skills/`)

| Skill | Role |
|-------|------|
| **git-workflow** | Baseline detection, branch prefixes, session question when not on baseline, draft → ready PR lifecycle |
| **validation-aggregator** | Parallel validator cap, structured findings, dedup, confidence gating (a11y thresholds from manifest) |
| **compound-retrospective** | Post-delivery lessons in `docs/solutions/`; **proposed** diffs for `AGENTS.md` / manifest—human commits only by default |

### Symbio agents (`core/agents/`)

**Gates** (documents / plans)

- **adversarial-document-reviewer** — Contradictions, hidden assumptions, edge cases, spec-breaking gaps  
- **feasibility-reviewer** — Plan vs toolchain, CI, migrations, executability  
- **product-lens-reviewer** — Plan vs PRD scope, non-goals, success metrics  

**Pillars** (implementation)

- **quality-architecture-lead** — Layering, conventions, coupling, “AI slop” signals  
- **testing-correctness-lead** — TDD alignment, assertion quality, async, adversarial angles  
- **security-lead** — OWASP-oriented, secrets, supply-chain hints, agentic risks  
- **accessibility-lead** — WCAG-oriented, tool correlation, **scope protection**, manifest confidence thresholds  
- **documentation-lead** — Link rot, PRD terminology, API/docs drift  

Agent files use **YAML frontmatter** (`name`, `description` with examples, `model: inherit`) similar to `vendor/superpowers/agents/code-reviewer.md`.

### Vendored Superpowers library (`vendor/superpowers/skills/`)

Includes the full upstream set, e.g.:

- **Testing:** `test-driven-development`  
- **Debugging:** `systematic-debugging`, `verification-before-completion`  
- **Collaboration:** `brainstorming`, `writing-plans`, `executing-plans`, `dispatching-parallel-agents`, `requesting-code-review`, `receiving-code-review`, `using-git-worktrees`, `finishing-a-development-branch`, `subagent-driven-development`  
- **Meta:** `writing-skills`, `using-superpowers`  

Manifest keys `skills.vendor_paths` and `skills.core_paths` tell integrators where to load from.

---

## Philosophy

- **Test-driven development** where policy requires it — same core as Superpowers  
- **Systematic over ad-hoc** — gates, manifest, aggregator  
- **Evidence over claims** — verification-before-completion, structured reviewer outputs  
- **Enterprise alignment** — git/PR discipline, validation pillars, documentation coherence  
- **Complexity under control** — YAGNI in specs; caps on parallel LLM reviews  

Further reading: [Superpowers README (upstream)](vendor/superpowers/README.md), [Superpowers blog](https://blog.fsck.com/2025/10/09/superpowers/).

---

## Updating the Superpowers baseline

The tree under **`vendor/superpowers/`** is a **snapshot**, not a live git submodule.

1. Re-download or replace the snapshot from [obra/superpowers](https://github.com/obra/superpowers)  
2. Refresh **`vendor/SUPERPOWERS_VERSION`** with the upstream commit SHA you vendor  
3. Run **`node scripts/sync-orchestrator.mjs "$(pwd)"`** and **`cd scripts && npm test`**  
4. Follow [docs/superpowers/checklists/release-smoke.md](docs/superpowers/checklists/release-smoke.md)  

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for attribution.

---

## Contributing (Symbio repo)

1. Use the git workflow from **`AGENTS.md`** (feature/fix/chore/release branches, PRs).  
2. For new Symbio skills, follow patterns in **`vendor/superpowers/skills/writing-skills/SKILL.md`**.  
3. After changing **`orchestrator-manifest.yaml`**, run sync and tests.  

Implementation plan reference: [docs/superpowers/plans/2026-04-07-enterprise-orchestrator-plugin.md](docs/superpowers/plans/2026-04-07-enterprise-orchestrator-plugin.md).

---

## License

See [LICENSE](LICENSE). This project includes material derived from Superpowers under the MIT License — see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Upstream community (Superpowers): [github.com/obra/superpowers](https://github.com/obra/superpowers)
