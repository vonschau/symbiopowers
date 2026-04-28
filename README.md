# symbiopowers

**symbiopowers** is an enterprise-oriented orchestration layer for AI coding agents. It does two things:

1. **Orchestrates agent workflows** — rules (`AGENTS.md`), manifest (`orchestrator-manifest.yaml`), skills, gate/pillar agents, and hooks enforce disciplined development: brainstorm → spec → plan → TDD → execution → review → validation → retrospective.
2. **Builds a living knowledge base** — the `docs/` directory is a continuously maintained project context that any AI agent can read. The `context-keeper` agent is dispatched as a mandatory step of the branch-finishing skill (and ad-hoc mid-branch on structural changes) to keep `docs/` in sync with the code.

Target environments: **Cursor**, **Claude Code**, **Codex**, **Gemini CLI** (and compatible setups). One repo, one source of truth for how agents behave.

---

## How it works

1. **Session starts** — The agent loads `AGENTS.md`, reads `docs/_index.md` for project context, and applies `git-workflow`: creates a prefixed working branch from baseline, or asks whether to continue on the current branch.

2. **Ideas become specs** — `brainstorming` drives Socratic exploration and produces specs under `docs/`. `adversarial-document-reviewer` (gate) stress-tests the spec before planning.

3. **Specs become plans** — `writing-plans` decomposes specs into bite-sized tasks with file maps. `feasibility-reviewer` checks against repo reality; `product-lens-reviewer` checks PRD alignment.

4. **Execution** — `executing-plans` for single-session work, or `subagent-driven-development` with two-stage review per task. `using-git-worktrees` and `dispatching-parallel-agents` enable parallel isolated workspaces. `test-driven-development` enforces RED–GREEN–REFACTOR.

5. **Review** — `requesting-code-review` dispatches the `code-reviewer` agent with structured context. `receiving-code-review` processes feedback rigorously — no performative responses.

6. **Validation wall (profile B)** — `validation-aggregator` coordinates pillar reviews (concurrency cap, deduplication, confidence thresholds). Five pillar agents under `agents/pillars/`.

7. **Branch completion** — `finishing-a-development-branch` runs the end-of-branch checklist: tests → base branch → PR workflow → verify result → **Step 6: context-keeper sweep** (diff the branch against baseline, update `docs/` for architecture, tech-stack, domain glossary, ADRs, etc.) → **Step 7: compound-retrospective** (lessons to `docs/solutions/`). `verification-before-completion` gates intermediate claims with fresh evidence; mid-branch context-keeper dispatches are encouraged whenever a change visibly alters architecture, public APIs, or terminology.

---

## Repository layout

| Path | Purpose |
|------|---------|
| `AGENTS.md` | Root rules: authority links, git + PR workflow, which skills to load |
| `orchestrator-manifest.yaml` | Single source of truth: baselines, prefixes, profile, limits, thresholds, agent paths |
| `skills/` | All Symbio skills (15 total) |
| `agents/` | Context keeper, code reviewer, gate agents, pillar agents |
| `hooks/HOOKS.md` | Cross-platform hook intents (pre_write, post_edit, pre_commit, post_implement) and how each is realized (some are wired, some live as skill checklists — see the doc) |
| `vendor/` | **Gitignored.** Clone [superpowers](https://github.com/obra/superpowers) and [BMAD](https://github.com/bmad-code-org/BMAD-METHOD) here locally for reference |
| `scripts/` | Sync script + tests |
| `platforms/` | Per-IDE integration notes and sync artifacts |
| `docs/` | Living knowledge base: architecture, tech-stack, conventions, operations, domain, ADRs, runbooks, specs, plans, solutions |

---

## Skills (`skills/`)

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
| `debugging` | Phase 1: reproduce/isolate/evidence; Phase 2: root cause → minimal fix |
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

## Agents (`agents/`)

### Context maintenance

| Agent | Role |
|-------|------|
| `context-keeper` | Dispatched as Step 6 of `finishing-a-development-branch` (and ad-hoc mid-branch on structural changes): diffs the branch against baseline, maps changes to `docs/` sections, updates the knowledge base |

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

## Workflows

### Feature workflow

```mermaid
flowchart TD
    START([New feature]) --> BRANCH[git-workflow<br/>Create working branch]
    BRANCH --> BRAINSTORM[brainstorming<br/>Socratic exploration → spec]
    BRAINSTORM --> GATE1{adversarial-document-reviewer<br/>Spec gate}
    GATE1 -- fail --> BRAINSTORM
    GATE1 -- pass --> PLAN[writing-plans<br/>Decompose into tasks]
    PLAN --> GATE2{feasibility-reviewer<br/>+ product-lens-reviewer}
    GATE2 -- fail --> PLAN
    GATE2 -- pass --> EXEC

    subgraph EXEC [Execute]
        direction TB
        TDD[test-driven-development<br/>RED → GREEN → REFACTOR]
        EP[executing-plans<br/>or subagent-driven-development]
        WT[using-git-worktrees<br/>Parallel isolation]
        EP --> TDD
        WT -.-> EP
    end

    EXEC --> REVIEW[requesting-code-review<br/>→ code-reviewer<br/>→ receiving-code-review]

    REVIEW --> VALIDATE

    subgraph VALIDATE [Validation wall]
        direction TB
        VA[validation-aggregator]
        QA[quality-architecture]
        TC[testing-correctness]
        SEC[security]
        A11Y[accessibility]
        DOC[documentation]
        VA --> QA & TC & SEC & A11Y & DOC
    end

    VALIDATE --> VERIFY[verification-before-completion<br/>Evidence gate]
    VERIFY --> FINISH[finishing-a-development-branch<br/>Tests → PR ready → merge]
    FINISH --> CTX[Step 6: context-keeper<br/>Sweep docs/ against branch diff]
    CTX --> RETRO[Step 7: compound-retrospective<br/>Lessons → docs/solutions/]
    RETRO --> DONE([Done])

    style START fill:#4CAF50,color:#fff
    style DONE fill:#4CAF50,color:#fff
    style GATE1 fill:#FF9800,color:#fff
    style GATE2 fill:#FF9800,color:#fff
    style VERIFY fill:#FF9800,color:#fff
```

### Bug fix workflow

```mermaid
flowchart TD
    BUG([Bug report]) --> BRANCH[git-workflow<br/>Create fix/ branch]
    BRANCH --> REPRO[debugging Phase 1<br/>Reproduce → Isolate]
    REPRO --> EVIDENCE[Gather evidence<br/>Logs, traces, state]
    EVIDENCE --> ROOT[Document root cause<br/>What, Why, When, Since when]
    ROOT --> REGTEST[test-driven-development<br/>Write regression test — RED]
    REGTEST --> FIX[debugging Phase 2<br/>Minimal fix — GREEN]
    FIX --> VERIFY{verification-before-completion<br/>Evidence gate}
    VERIFY -- fail --> REPRO
    VERIFY -- pass --> FINISH[finishing-a-development-branch<br/>PR → merge → Step 6 context-keeper<br/>→ Step 7 compound-retrospective]
    FINISH --> DONE([Done])

    style BUG fill:#f44336,color:#fff
    style DONE fill:#4CAF50,color:#fff
    style VERIFY fill:#FF9800,color:#fff
    style ROOT fill:#2196F3,color:#fff
```

### Code review workflow

```mermaid
flowchart TD
    READY([Code ready]) --> REQ[requesting-code-review<br/>Structured context packet]
    REQ --> REVIEWER[code-reviewer agent<br/>Plan alignment, quality,<br/>architecture, test coverage]
    REVIEWER --> REC[receiving-code-review<br/>Restate → Check → Evaluate]
    REC --> DECIDE{Changes needed?}
    DECIDE -- yes --> IMPL[Implement feedback<br/>+ test-driven-development]
    IMPL --> REQ
    DECIDE -- no --> VALIDATE

    subgraph VALIDATE [Validation wall]
        direction TB
        VA[validation-aggregator]
        P1[quality-architecture]
        P2[testing-correctness]
        P3[security]
        P4[accessibility]
        P5[documentation]
        VA --> P1 & P2 & P3 & P4 & P5
    end

    VALIDATE --> MERGE([Merge ready])

    style READY fill:#2196F3,color:#fff
    style MERGE fill:#4CAF50,color:#fff
    style DECIDE fill:#FF9800,color:#fff
```

---

## Knowledge base (`docs/`)

The `docs/` directory is a living, continuously maintained knowledge base. Every AI agent reads `docs/_index.md` as its first orientation step. The `context-keeper` agent keeps it in sync — dispatched as Step 6 of `finishing-a-development-branch` against the full branch diff, plus ad-hoc mid-branch whenever a change visibly alters architecture, public APIs, or terminology.

```
docs/
├── _index.md                  ← Root entry point (always read first)
├── architecture/              ← C4 model: context, containers, components, crosscutting, data model
├── tech-stack/                ← Runtime, frameworks, databases, infrastructure, tooling + gotchas
├── conventions/               ← Coding standards, testing, git, API design, code review
├── operations/                ← Integrations, deployment, monitoring, environments
├── domain/                    ← Glossary, business rules, user journeys
├── adr/                       ← Architecture Decision Records (MADR 4.0)
├── runbooks/                  ← Onboarding, debugging, incident response
├── specs/                     ← Design specs (populated by brainstorming skill)
├── plans/                     ← Implementation plans (populated by writing-plans skill)
├── solutions/                 ← Lessons learned (populated by compound-retrospective skill)
└── inputs/                    ← User-provided materials: briefs, references, screenshots, assets
```

**Rules:** Each folder has `_index.md` with one-line descriptions. Max 500 lines per file — shard into folder if larger. Frontmatter tracks `status`, `last_verified`, and `related` links.

---

## Vendor references (local only)

`vendor/` is **gitignored** — not part of the repository. For development reference, clone these projects locally:

```bash
mkdir -p vendor
git clone https://github.com/obra/superpowers.git vendor/superpowers
git clone https://github.com/bmad-code-org/BMAD-METHOD.git vendor/bmad
```

| Project | Purpose |
|---------|---------|
| [superpowers](https://github.com/obra/superpowers) | Proven skill patterns, hook architecture, agent design |
| [BMAD-METHOD](https://github.com/bmad-code-org/BMAD-METHOD) | Structured workflow phases, persona-based agents |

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

## Installation

### Prerequisites

**Required (installer aborts if missing):**

- `git` — plugin is distributed as a git clone
- [`gh` CLI](https://cli.github.com/) authenticated via `gh auth login` — the self-update hook uses `gh api` for version checks (symbiopowers is a private repo, so anonymous API access fails) and `gh pr` to open update PRs

**Optional (per-platform):** install only the CLIs for the agents you use. Missing CLIs disable the corresponding checkbox entry at install time:

| Platform | Required CLI |
|---|---|
| Claude Code | `claude` |
| Cursor | `cursor-agent` |
| Codex | `codex` |
| Gemini CLI | `gemini` ≥ 0.37 |

### Quick install (all platforms)

```bash
npx github:SYMBIO/symbiopowers install
```

Interactive prompt lets you select which platforms to install for (arrow keys + space to toggle, enter to confirm). All platforms with a detected CLI are selected by default; rows whose CLI is missing are visibly disabled.

### Non-interactive install (CI, team bootstrap)

```bash
npx github:SYMBIO/symbiopowers install --non-interactive
```

Aliases: `-y`, `--yes`, `--ci`. Env: `SYMBIO_NON_INTERACTIVE=1`.

Skips every prompt. Platform selection is resolved automatically:

1. If `.symbiopowers/installed-files.json` exists (project has been installed before), re-uses the manifest's platform list — teammates stay in lock-step with what the first installer chose.
2. Otherwise, installs for every supported CLI detected on `PATH`.
3. Exits `0` with a warning if neither yields anything (safe for auto-triggered `npm prepare` hooks on machines with no supported CLIs).

### Automatic team bootstrap on clone

The first manual install sets this project up so that **every teammate who clones the repo gets symbiopowers automatically**:

- **Projects with `package.json`**: an `npm` `prepare` script runs the non-interactive installer on `npm install` (chained after any existing `prepare` — husky etc. keep working).
- **All projects**: tracked git hooks under `.symbiopowers/git-hooks/` fire on `post-checkout` / `post-merge` once `core.hooksPath` is configured (done by the `prepare` script or the first manual bootstrap).
- **Projects without `package.json`**: a `.symbiopowers/bootstrap.mjs` (+ `.symbiopowers/bootstrap.cmd` for Windows) is written — teammates run it once after clone.

Both paths no-op if the local plugin clone is already present, so routine `npm install` and `git pull` calls stay fast.

See [Team onboarding auto-bootstrap runbook](docs/runbooks/team-onboarding-auto-bootstrap.md) for troubleshooting + Windows notes.

### Platform-specific instructions

#### Claude Code (CLI)

```bash
/plugin marketplace add SYMBIO/symbiopowers
/plugin install symbiopowers
```

For local development:
```bash
claude --plugin-dir /path/to/symbiopowers
```

#### Claude Code (Desktop App)

The desktop app does not support `/plugin` commands. Install via CLI first — the plugin will then appear in the desktop app under **Customize > Plugins**.

Alternatively, install from CLI in any directory:
```bash
claude
/plugin marketplace add SYMBIO/symbiopowers
/plugin install symbiopowers
/exit
```

#### Cursor

Install from the Cursor plugin marketplace, or add manually. Cursor only scans `~/.cursor/plugins/local/` and the marketplace cache for plugins — a project-local `.cursor/plugins/` is **not** a discovery path ([docs](https://cursor.com/docs/plugins)).

**Team onboarding:** because Cursor does not load plugins from the repo, every developer who clones a symbiopowers-enabled project needs a local symlink at `~/.cursor/plugins/local/symbiopowers → <project>/plugins/symbiopowers`. The installer creates this automatically. As of **v1.14.5**, the first manual install wires up auto-bootstrap for teammates (see [Non-interactive install](#non-interactive-install-ci-team-bootstrap)), so the typical flow is: clone → `npm install` (or `node .symbiopowers/bootstrap.mjs`) → done. Team Marketplaces (Cursor 2.6+) are an alternative but require org membership, which excludes external collaborators.

```bash
# Clone the plugin somewhere stable (e.g. your project, or anywhere on disk)
git clone https://github.com/SYMBIO/symbiopowers.git plugins/symbiopowers

# Make it discoverable to Cursor (user-level, applies to all projects)
mkdir -p ~/.cursor/plugins/local
ln -s "$(pwd)/plugins/symbiopowers" ~/.cursor/plugins/local/symbiopowers
```

The `npx github:SYMBIO/symbiopowers install` flow does this automatically.

#### Codex (Desktop App and CLI)

Recommended:

```bash
npx github:SYMBIO/symbiopowers install
# Select Codex.
```

The installer creates the workspace marketplace file, clones the plugin into
`plugins/symbiopowers`, and writes `.codex/hooks.json`.

**Option A — Workspace plugin (per-repo):**

Create a marketplace file in your project and point it to the plugin:

```bash
# In your project root
mkdir -p .agents/plugins
cat > .agents/plugins/marketplace.json << 'EOF'
{
  "name": "symbiopowers-marketplace",
  "plugins": [
    {
      "name": "symbiopowers",
      "source": {
        "source": "local",
        "path": "./plugins/symbiopowers"
      },
      "policy": {
        "installation": "AVAILABLE"
      }
    }
  ]
}
EOF
git clone https://github.com/SYMBIO/symbiopowers.git plugins/symbiopowers
mkdir -p .codex
cp plugins/symbiopowers/hooks/hooks-codex.json .codex/hooks.json
```

The workspace hooks template invokes `plugins/symbiopowers/hooks/codex-run`.
That dispatcher sets `CODEX_PLUGIN_ROOT` for the hook process before calling
`session-start`, so Codex Desktop and Codex CLI receive the required
`hookSpecificOutput` JSON even when Codex does not inject plugin env vars.

**Option B — User-level plugin (all repos):**

```bash
git clone https://github.com/SYMBIO/symbiopowers.git ~/.codex/plugins/symbiopowers
mkdir -p ~/.agents/plugins
# Add to ~/.agents/plugins/marketplace.json
```

For a user-level plugin install, each project still needs `.codex/hooks.json`
because Codex reads hooks at repo level. Point those commands at the user-level
dispatcher instead:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "cd \"$(git rev-parse --show-toplevel)\" && \"$HOME/.codex/plugins/symbiopowers/hooks/codex-run\" session-start",
            "timeout": 30
          }
        ]
      }
    ],
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "cd \"$(git rev-parse --show-toplevel)\" && \"$HOME/.codex/plugins/symbiopowers/hooks/codex-run\" guard-baseline",
            "timeout": 5
          }
        ]
      }
    ]
  }
}
```

#### Gemini CLI

```bash
gemini extensions install https://github.com/SYMBIO/symbiopowers --auto-update --consent
```

Requires **Gemini CLI ≥ 0.37** (for the `--auto-update` flag). Gemini manages the extension's updates natively after install; symbiopowers' own self-update hook does not touch Gemini installs.

---

## Session startup (v1.14.0+)

At session start the plugin injects a ~1 KB inline **triage rule** (not the previous ~12 KB skill-registry dump). The rule names five entry skills — `brainstorming`, `debugging`, `executing-plans`, `finishing-a-development-branch`, `requesting-code-review` — and directs the model to classify the user's prompt into one of those categories, or respond directly for read-only / meta prompts. Every file-writing prompt routes through a skill, so the Phase 0 branch guard runs.

`UserPromptSubmit` hook (previously re-injecting a 17 KB skill-list dump at every prompt) is no longer wired. `hooks/evaluate-skills` stays on disk with a deprecation comment.

**Breaking change for v1.12.x → v1.13.x users:** running Claude Code / Cursor / Codex sessions continue with their cached pre-v1.14.0 hook until restart. To pick up the new behavior, either restart the CLI, or re-run `npx github:SYMBIO/symbiopowers install` in each consumer project.

Rollback: `git checkout v1.13.2 -- hooks/ settings.json skills/using-symbiopowers/` — see [`docs/runbooks/triage-hook-rollback.md`](docs/runbooks/triage-hook-rollback.md).

## Auto-update

After install, the plugin checks GitHub for a new release **once every ≈ 7 days** at session start (SessionStart hook). The check is a pure script — no LLM, no agent — and runs in the background so it never blocks session startup.

When a newer release exists and the install is a project-local git clone (the default via `npx symbiopowers install`), the hook:

1. Creates a temporary `git worktree` at `.git/symbiopowers-worktree/` based on the consumer project's baseline branch. **Your current working tree is never touched.**
2. Pulls the new tag on the plugin clone and rewrites `.symbiopowers/version.json`.
3. Commits on a new branch `chore/symbiopowers-update`.
4. Pushes and opens a **ready-for-review** PR against the baseline, titled `chore(symbiopowers): update <old> → <new>`.
5. Queues a notification that appears in the next session's context.

For Claude Code marketplace-cache installs the hook can only notify (Claude manages that cache). For Gemini extensions, Gemini updates itself via `--auto-update`.

If anything in the preflight fails (no `gh` CLI, no `github.com` origin, protected baseline, marker file untracked, etc.), the hook writes a notification and exits without touching your repo.

---

## Uninstall

```bash
npx github:SYMBIO/symbiopowers uninstall
```

Driven by the ownership manifest at `.symbiopowers/installed-files.json` — reversal is deterministic, not heuristic. The uninstaller:

- Removes `plugins/symbiopowers/`, the `~/.cursor/plugins/local/symbiopowers` symlink, `.codex/hooks.json` (restores the pre-install backup if one exists), and the installer-written keys from `.claude/settings.local.json`.
- Runs `gemini extensions uninstall symbiopowers` if the Gemini extension was installed.
- Removes the `# symbiopowers` gitignore block, with a defensive check that refuses to remove the block if any line was modified since install.
- **Leaves `docs/`, `CLAUDE.md`, and `AGENTS.md` intact.**
- Does NOT create a commit — you decide whether to commit the removal.

## First use

After installation, initialize symbiopowers in your project:

```
/symbiopowers:project-init
```

This will:

1. **Scaffold** the `docs/` knowledge base directory structure
2. **Deep-scan** the project — source code, configs, dependencies, APIs, tests, git history
3. **Populate** every docs file with real, concrete information about the project
4. **Create/update** the project's `CLAUDE.md` with references to the knowledge base
5. **Commit** everything on `feature/symbiopowers-init` branch with a draft PR

After initialization, the `context-keeper` agent keeps `docs/` in sync — invoked automatically as Step 6 of `finishing-a-development-branch` whenever a working branch is closed, and on demand any time a change visibly alters architecture, APIs, or terminology.

> **Note:** Auto-initialization on session start is supported but depends on Claude Code plugin hook support ([#16538](https://github.com/anthropics/claude-code/issues/16538)). If auto-init doesn't trigger, use the manual command above.

---

## Philosophy

- **Test-driven development** where policy requires it
- **Systematic over ad-hoc** — gates, manifest, aggregator
- **Evidence over claims** — verification-before-completion, structured reviewer outputs
- **Enterprise alignment** — git/PR discipline, validation pillars, documentation coherence
- **Self-contained** — all skills and agents are ours; no external dependencies in the repo

---

## Contributing

1. Use the git workflow from `AGENTS.md` (feature/fix/chore/release branches, PRs).
2. For new skills, follow patterns in existing `skills/*/SKILL.md`.
3. After changing `orchestrator-manifest.yaml`, run sync and tests.
4. For inspiration, consult [superpowers](https://github.com/obra/superpowers) and [BMAD](https://github.com/bmad-code-org/BMAD-METHOD), but write original content.

---

## License

See [LICENSE](LICENSE). Third-party attributions: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
