# Enterprise Orchestrator Plugin (Symbio) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vybudovat repozitář `symbiopowers` jako multi-IDE orchestrátor (Cursor, Claude Code, Codex, Gemini CLI) s vendored [obra/superpowers](https://github.com/obra/superpowers) baseline, manifestem `orchestrator-manifest.yaml`, sync skriptem, pravidly git workflow a minimálně plnou sadou „bránových“ + pilířových agentů dle design specu `docs/superpowers/specs/2026-04-07-enterprise-orchestrator-plugin-design.md`.

**Architecture:** Sdílené `core/` (skills, agents, hooks docs) + `vendor/superpowers/` (kopie upstream, verze pin v `vendor/SUPERPOWERS_VERSION`) + `platforms/{cursor,claude,codex,gemini}/` generované nebo udržované skriptem `scripts/sync-orchestrator.mjs`, který čte manifest a kopíruje/skládá artefakty. Pravidla git session a větví žijí v `core/skills/git-workflow/` a v kořenovém `AGENTS.md`.

**Tech Stack:** Node.js 20+, `js-yaml` pro manifest, volitelně `vitest` pro testy sync skriptu; Markdown pro skills/agents; YAML pro manifest.

---

## File map (co vznikne / se změní)

| Path | Odpovědnost |
|------|-------------|
| `LICENSE` | MIT (projekt); uvést odvozenost od Superpowers |
| `THIRD_PARTY_NOTICES.md` | Atribuce obra/superpowers |
| `README.md` | Instalace, sync, podporované platformy |
| `orchestrator-manifest.yaml` | Zdroj pravdy: profily, agenti, limity paralelizace, prahy a11y |
| `AGENTS.md` | Globální rules + odkaz na spec + git baseline seznam |
| `vendor/superpowers/` | Nesprávně měněná kopie upstream (aktualizace jen vědomě) |
| `vendor/SUPERPOWERS_VERSION` | Git SHA nebo tag upstream |
| `core/skills/git-workflow/SKILL.md` | Session start, větve, PR draft → ready |
| `core/skills/validation-aggregator/SKILL.md` | Dedup, confidence gating, limity souběhu |
| `core/agents/gates/*.md` | adversarial-document, feasibility, product-lens |
| `core/agents/pillars/*.md` | 5 pilířů — jeden „lead“ agent na pilíř (rozšiřitelné) |
| `core/hooks/HOOKS.md` | Sémantika Pre/Post; fallback checklisty |
| `scripts/sync-orchestrator.mjs` | Čte manifest, validuje reference, kopíruje do `platforms/*` |
| `scripts/package.json` | `type: module`, závislosti `js-yaml`, dev `vitest` |
| `scripts/tests/sync-orchestrator.test.mjs` | Testy sync + validace manifestu |
| `platforms/cursor/` | Rules / plugin metadata (dle aktuální Cursor konvence) |
| `platforms/claude/.claude-plugin/` | Symlink nebo kopie z vendor + overlay |
| `platforms/codex/` | Obsah dle `.codex` konvence Superpowers |
| `platforms/gemini/` | `gemini-extension.json` + odkazy na skills |

---

### Task 1: Kořenové právní a dokumentační soubory

**Files:**
- Create: `LICENSE`
- Create: `THIRD_PARTY_NOTICES.md`
- Create: `README.md`

- [ ] **Step 1: Přidat LICENSE (MIT)**

```text
MIT License

Copyright (c) 2026 Symbio / contributors

Portions derived from Superpowers (https://github.com/obra/superpowers),
Copyright (c) Jesse Vincent and contributors, used under the MIT License.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

- [ ] **Step 2: Přidat THIRD_PARTY_NOTICES.md**

```markdown
# Third-party notices

## Superpowers

- Repository: https://github.com/obra/superpowers
- License: MIT
- Usage: Vendored copy under `vendor/superpowers/` as process baseline; modified files must be tracked in git with clear comments.
```

- [ ] **Step 3: Přidat README.md** (minimální skeleton: co je repo, jak spustit `node scripts/sync-orchestrator.mjs`, kde je spec)

- [ ] **Step 4: Commit**

```bash
git add LICENSE THIRD_PARTY_NOTICES.md README.md
git commit -m "chore: add license, third-party notices, and readme skeleton"
```

---

### Task 2: Vendorovat Superpowers (archiv z main)

**Files:**
- Create: `vendor/superpowers/` (strom souborů)
- Create: `vendor/SUPERPOWERS_VERSION`

- [ ] **Step 1: Stáhnout a rozbalit upstream (bez git fork)**

```bash
cd /Users/martin.cajthaml/Sites/symbio/symbiopowers
mkdir -p vendor
curl -sL https://github.com/obra/superpowers/archive/refs/heads/main.tar.gz | tar -xz -C vendor
mv vendor/superpowers-main vendor/superpowers
git -C vendor/superpowers rev-parse HEAD > vendor/SUPERPOWERS_VERSION
```

- [ ] **Step 2: Ověřit přítomnost `vendor/superpowers/skills/` a `vendor/superpowers/agents/`**

```bash
test -d vendor/superpowers/skills && test -d vendor/superpowers/agents && echo OK
```

Expected: `OK`

- [ ] **Step 3: Commit**

```bash
git add vendor/superpowers vendor/SUPERPOWERS_VERSION
git commit -m "chore: vendor obra/superpowers snapshot"
```

---

### Task 3: Manifest orchestrátoru

**Files:**
- Create: `orchestrator-manifest.yaml`

- [ ] **Step 1: Vytvořit manifest s profilem B**

```yaml
version: 1
project_name: symbiopowers

baseline_branches:
  - main
  - master
  - test

branch_prefixes:
  feature: feature/
  fix: fix/
  chore: chore/
  release: release/

profile: B

limits:
  max_parallel_validators: 6

thresholds:
  accessibility_recommendation_confidence_min: 0.90
  accessibility_auto_fix_confidence_min: 0.95

skills:
  core_paths:
    - core/skills
  vendor_paths:
    - vendor/superpowers/skills

agents:
  gates:
    - core/agents/gates/adversarial-document-reviewer.md
    - core/agents/gates/feasibility-reviewer.md
    - core/agents/gates/product-lens-reviewer.md
  pillars:
    - core/agents/pillars/quality-architecture-lead.md
    - core/agents/pillars/testing-correctness-lead.md
    - core/agents/pillars/security-lead.md
    - core/agents/pillars/accessibility-lead.md
    - core/agents/pillars/documentation-lead.md

sync:
  outputs:
    - platforms/cursor
    - platforms/claude
    - platforms/codex
    - platforms/gemini
```

- [ ] **Step 2: Commit**

```bash
git add orchestrator-manifest.yaml
git commit -m "feat: add orchestrator manifest (profile B)"
```

---

### Task 4: AGENTS.md (globální rules)

**Files:**
- Create: `AGENTS.md`

- [ ] **Step 1: Vytvořit AGENTS.md**

```markdown
# Symbio orchestrator — agent rules

## Authority

- Design spec: `docs/superpowers/specs/2026-04-07-enterprise-orchestrator-plugin-design.md`
- Implementation plan: `docs/superpowers/plans/2026-04-07-enterprise-orchestrator-plugin.md`
- Manifest: `orchestrator-manifest.yaml`

## Git workflow (mandatory)

- Baseline branches: `main`, `master`, `test` (see manifest). Never commit directly to baseline; merge via approved PR only.
- Branch prefixes: `feature/`, `fix/`, `chore/`, `release/` with short ASCII slug.
- After each commit on a working branch: if no PR exists, open a **draft** PR to the repo default baseline. After implementation and reviews, mark PR **ready for review**.
- New session: if not on a baseline branch, **ask** the user whether to continue on the current branch or create a new branch from baseline before editing files. If on a baseline branch, **create** a new branch automatically from the user task summary.
- Specs, plans, and docs are code: they follow the same branching rules.

## Execution

- Load skill `core/skills/git-workflow/SKILL.md` at session start.
- For validation fan-out, load `core/skills/validation-aggregator/SKILL.md`.
- Prefer vendored Superpowers skills under `vendor/superpowers/skills/` unless this repo overrides them in `core/skills/`.
```

- [ ] **Step 2: Commit**

```bash
git add AGENTS.md
git commit -m "feat: add root AGENTS.md orchestration rules"
```

---

### Task 5: Skill — git workflow

**Files:**
- Create: `core/skills/git-workflow/SKILL.md`

- [ ] **Step 1: Vytvořit skill**

```markdown
---
name: git-workflow
description: Branch naming, session guardrails, draft PR lifecycle for Symbio orchestrator repos.
---

# Git workflow

## When to use

At the **start of every agent session** before editing files, and before declaring work complete.

## Baseline detection

Read `orchestrator-manifest.yaml` key `baseline_branches`. Treat checkout as baseline if current branch name matches any entry.

## Session start

1. If current branch is **not** baseline: ask exactly one question — "Continue on `CURRENT` or create `PREFIX/short-slug` from `BASELINE`?" Wait for answer.
2. If current branch **is** baseline: infer `PREFIX` from task (`feature` default; `fix` for bugs; `chore` for maintenance). Create `PREFIX/short-slug` from user goal; checkout new branch; then proceed.

## During work

- All edits (including specs) happen on the working branch.
- After each commit: if no open PR for this branch, create **draft** PR to default baseline.

## Completion

- After reviews pass, set PR ready for human merge. Do not merge without explicit user approval unless policy says otherwise.
```

- [ ] **Step 2: Commit**

```bash
git add core/skills/git-workflow/SKILL.md
git commit -m "feat: add git-workflow skill"
```

---

### Task 6: Skill — validation aggregator

**Files:**
- Create: `core/skills/validation-aggregator/SKILL.md`

- [ ] **Step 1: Vytvořit skill**

```markdown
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
```

- [ ] **Step 2: Commit**

```bash
git add core/skills/validation-aggregator/SKILL.md
git commit -m "feat: add validation-aggregator skill"
```

---

### Task 7: Gate agent — adversarial document reviewer

**Files:**
- Create: `core/agents/gates/adversarial-document-reviewer.md`

- [ ] **Step 1: Vytvořit agent definici** (soubor níže vložit beze změny; YAML tvar výstupu je uvnitř Markdownu jako ukázka odsazeným textem, bez vnořených fence)

```text
# Agent: adversarial-document-reviewer

## Role

Challenge PRD/spec documents. Find contradictions, hidden assumptions, missing edge cases, and architectural risks.

## Allowed tools

- Read files under docs/** and referenced specs only.
- No code execution; no dependency installs.

## Inputs

- Path to PRD/spec markdown.

## Output format (YAML)

verdict: pass | fail
blockers:
  - id: string
    detail: string
questions_for_author:
  - string

## Rules

- If any blockers non-empty → verdict fail.
```

- [ ] **Step 2: Commit**

```bash
git add core/agents/gates/adversarial-document-reviewer.md
git commit -m "feat: add adversarial-document-reviewer agent"
```

---

### Task 8: Gate agent — feasibility reviewer

**Files:**
- Create: `core/agents/gates/feasibility-reviewer.md`

- [ ] **Step 1: Vytvořit agent definici**

```text
# Agent: feasibility-reviewer

## Role

Review implementation plan against repository reality: dependencies, build constraints, migration risk, testability.

## Allowed tools

- Read repository files: manifests, package managers, CI configs, existing modules touched by plan.

## Inputs

- Approved PRD path
- Implementation plan path

## Output format (YAML)

verdict: pass | fail
risks:
  - id: string
    severity: low | medium | high
    mitigation: string
required_plan_changes:
  - string
```

- [ ] **Step 2: Commit**

```bash
git add core/agents/gates/feasibility-reviewer.md
git commit -m "feat: add feasibility-reviewer agent"
```

---

### Task 9: Gate agent — product lens reviewer

**Files:**
- Create: `core/agents/gates/product-lens-reviewer.md`

- [ ] **Step 1: Vytvořit agent definici**

```text
# Agent: product-lens-reviewer

## Role

Check plan alignment with product goals stated in PRD: scope, user value, non-goals, success metrics.

## Allowed tools

- Read PRD and plan only.

## Output format (YAML)

verdict: pass | fail
scope_drift:
  - string
metrics_gaps:
  - string
```

- [ ] **Step 2: Commit**

```bash
git add core/agents/gates/product-lens-reviewer.md
git commit -m "feat: add product-lens-reviewer agent"
```

---

### Task 10: Pillar leads (5 souborů)

**Files:**
- Create: `core/agents/pillars/quality-architecture-lead.md`
- Create: `core/agents/pillars/testing-correctness-lead.md`
- Create: `core/agents/pillars/security-lead.md`
- Create: `core/agents/pillars/accessibility-lead.md`
- Create: `core/agents/pillars/documentation-lead.md`

- [ ] **Step 1: Vytvořit `quality-architecture-lead.md`**

```markdown
# Agent: quality-architecture-lead

## Role

Enforce layering, project standards, dead code signals, coupling; flag AI slop.

## Allowed tools

- Read code in scope; run linter if available via existing project scripts only.

## Output

YAML list `findings` with `severity` and `path`.
```

- [ ] **Step 2: Vytvořit `testing-correctness-lead.md`**

```markdown
# Agent: testing-correctness-lead

## Role

Assess tests before implementation (TDD), async correctness, boundary conditions; adversarial angle on state transitions.

## Allowed tools

- Read tests and implementation in scope.

## Output

YAML `findings` + `tests_required` checklist.
```

- [ ] **Step 3: Vytvořit `security-lead.md`**

```markdown
# Agent: security-lead

## Role

OWASP-oriented review, secrets leakage, dangerous network calls, dependency risk summaries (no automatic `npm install`).

## Allowed tools

- Read files; suggest commands for human/CI (`npm audit`, etc.) without running unless repo script exists.

## Output

YAML `findings` tagged `owasp` or `supply-chain` or `agentic`.
```

- [ ] **Step 4: Vytvořit `accessibility-lead.md`**

```markdown
# Agent: accessibility-lead

## Role

Coordinate axe/playwright findings; delegate keyboard/ARIA/contrast analysis; enforce scope — no broad UI refactors without high confidence.

## Allowed tools

- Read UI code and existing test results under `test-results/` if present.

## Output

YAML `findings` with `confidence` per item; block auto-fix suggestions below thresholds from manifest.
```

- [ ] **Step 5: Vytvořit `documentation-lead.md`**

```markdown
# Agent: documentation-lead

## Role

Link rot, terminology drift vs PRD, undocumented public APIs; require ADR/PRD updates when behavior changes.

## Allowed tools

- Read `docs/**` and source.

## Output

YAML `findings` with `doc_action` per item.
```

- [ ] **Step 6: Commit**

```bash
git add core/agents/pillars/*.md
git commit -m "feat: add five pillar lead agents"
```

---

### Task 11: Hooks dokumentace

**Files:**
- Create: `core/hooks/HOOKS.md`

- [ ] **Step 1: Vytvořit HOOKS.md**

```markdown
# Hooks semantics (cross-platform)

Map platform-specific hooks to these intents:

| Intent | When | Action |
|--------|------|--------|
| pre_write | Before editing secrets-prone files | Block if path matches `.env`, `*.pem`, known credential files |
| pre_commit | Before git commit | Run repo lint/test script if defined in package.json |
| post_implement | After task claims completion | Run validation-aggregator skill |

If a platform lacks hooks, enforce the same steps as a **mandatory checklist** in the active skill.
```

- [ ] **Step 2: Commit**

```bash
git add core/hooks/HOOKS.md
git commit -m "docs: add cross-platform hooks semantics"
```

---

### Task 12: Sync skript — balíček a závislosti

**Files:**
- Create: `scripts/package.json`

- [ ] **Step 1: Vytvořit package.json**

```json
{
  "name": "symbiopowers-scripts",
  "private": true,
  "type": "module",
  "scripts": {
    "sync": "node sync-orchestrator.mjs",
    "test": "vitest run"
  },
  "dependencies": {
    "js-yaml": "^4.1.0"
  },
  "devDependencies": {
    "vitest": "^3.0.0"
  }
}
```

- [ ] **Step 2: Install**

```bash
cd /Users/martin.cajthaml/Sites/symbio/symbiopowers/scripts && npm install
```

Expected: `node_modules/` created without errors.

- [ ] **Step 3: Commit**

```bash
git add scripts/package.json scripts/package-lock.json
git commit -m "chore: add scripts package for orchestrator sync"
```

---

### Task 13: Sync skript — implementace (TDD)

**Files:**
- Create: `scripts/sync-orchestrator.mjs`
- Create: `scripts/tests/sync-orchestrator.test.mjs`

- [ ] **Step 1: Implementovat `sync-orchestrator.mjs`** (export `runSync`; CLI použije `fileURLToPath` pro kořen repo)

```javascript
import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";

export function loadManifest(repoRoot) {
  const raw = readFileSync(join(repoRoot, "orchestrator-manifest.yaml"), "utf8");
  return yaml.load(raw);
}

export function assertAgentPaths(repoRoot, manifest) {
  const missing = [];
  for (const p of manifest.agents?.gates ?? []) {
    const abs = join(repoRoot, p);
    if (!existsSync(abs)) missing.push(p);
  }
  for (const p of manifest.agents?.pillars ?? []) {
    const abs = join(repoRoot, p);
    if (!existsSync(abs)) missing.push(p);
  }
  if (missing.length) {
    throw new Error(`Missing agent files: ${missing.join(", ")}`);
  }
}

export function writePlatformManifests(repoRoot, manifest) {
  for (const out of manifest.sync?.outputs ?? []) {
    const dir = join(repoRoot, out);
    mkdirSync(dir, { recursive: true });
    const report = {
      generated_at: new Date().toISOString(),
      profile: manifest.profile,
      gates: manifest.agents?.gates ?? [],
      pillars: manifest.agents?.pillars ?? [],
    };
    writeFileSync(join(dir, "orchestrator-sync-report.json"), JSON.stringify(report, null, 2));
  }
}

export function runSync(repoRoot) {
  const manifest = loadManifest(repoRoot);
  assertAgentPaths(repoRoot, manifest);
  writePlatformManifests(repoRoot, manifest);
}

const invokedAsCli =
  process.argv[1] && process.argv[1].endsWith("sync-orchestrator.mjs");

if (invokedAsCli) {
  const here = dirname(fileURLToPath(import.meta.url));
  const repoRoot = process.argv[2] || join(here, "..");
  runSync(repoRoot);
  console.log("sync complete");
}
```

- [ ] **Step 2: Přidat test `scripts/tests/sync-orchestrator.test.mjs`**

```javascript
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { runSync } from "../sync-orchestrator.mjs";

let repoRoot;

beforeEach(() => {
  repoRoot = mkdtempSync(join(tmpdir(), "symbio-sync-"));
  mkdirSync(join(repoRoot, "core", "agents", "gates"), { recursive: true });
  writeFileSync(
    join(repoRoot, "core", "agents", "gates", "adversarial-document-reviewer.md"),
    "# ok\n"
  );
  writeFileSync(
    join(repoRoot, "orchestrator-manifest.yaml"),
    `version: 1
profile: B
agents:
  gates:
    - core/agents/gates/adversarial-document-reviewer.md
  pillars: []
sync:
  outputs:
    - platforms/cursor
`
  );
});

afterEach(() => {
  rmSync(repoRoot, { recursive: true, force: true });
});

describe("runSync", () => {
  it("writes orchestrator-sync-report.json under each output", () => {
    runSync(repoRoot);
    const reportPath = join(repoRoot, "platforms", "cursor", "orchestrator-sync-report.json");
    const json = JSON.parse(readFileSync(reportPath, "utf8"));
    expect(json.profile).toBe("B");
    expect(json.gates.length).toBe(1);
  });
});
```

- [ ] **Step 3: Spustit testy**

```bash
cd /Users/martin.cajthaml/Sites/symbio/symbiopowers/scripts && npm test
```

Expected: `PASS` for `runSync` test.

- [ ] **Step 4: Spustit sync proti reálnému repo**

```bash
cd /Users/martin.cajthaml/Sites/symbio/symbiopowers && node scripts/sync-orchestrator.mjs "$(pwd)"
```

Expected: `sync complete` a soubory `platforms/*/orchestrator-sync-report.json`.

- [ ] **Step 5: Commit**

```bash
git add scripts/sync-orchestrator.mjs scripts/tests/sync-orchestrator.test.mjs
git commit -m "feat: add orchestrator sync script with tests"
```

---

### Task 14: Platforma Cursor — rules overlay

**Files:**
- Create: `platforms/cursor/README.md`
- Modify: sync script optional later — pro teď ručně zajistit, že `platforms/cursor/orchestrator-sync-report.json` existuje po sync

- [ ] **Step 1: Vytvořit `platforms/cursor/README.md`**

```markdown
# Cursor

- Copy relevant content from `AGENTS.md` into Cursor project rules or use symlink strategy decided by team.
- `orchestrator-sync-report.json` is generated by `npm run sync` in `/scripts`.
```

- [ ] **Step 2: Commit**

```bash
git add platforms/cursor/README.md
git commit -m "docs: add cursor platform notes"
```

---

### Task 15: Platforma Claude — plugin layout

**Files:**
- Create: `platforms/claude/README.md`

- [ ] **Step 1: Zdokumentovat propojení na `vendor/superpowers/.claude-plugin`**

```markdown
# Claude Code

Option A: Point plugin install to this repo and merge manifests manually.
Option B: Copy `vendor/superpowers/.claude-plugin` metadata and add `extraSkills` paths to `core/skills` — concrete JSON keys must match Claude Code version in use; validate with `plugin doctor` if available.
```

- [ ] **Step 2: Commit**

```bash
git add platforms/claude/README.md
git commit -m "docs: add claude platform integration notes"
```

---

### Task 16: Platforma Codex

**Files:**
- Create: `platforms/codex/README.md`

- [ ] **Step 1: Odkázat na upstream `.codex/INSTALL.md`**

```markdown
# Codex

Follow `vendor/superpowers/.codex/INSTALL.md` pattern; replace paths with `core/skills` + `vendor/superpowers/skills`.
```

- [ ] **Step 2: Commit**

```bash
git add platforms/codex/README.md
git commit -m "docs: add codex platform integration notes"
```

---

### Task 17: Platforma Gemini

**Files:**
- Create: `platforms/gemini/README.md`
- Create: `platforms/gemini/gemini-extension.overlay.json`

- [ ] **Step 1: Vytvořit overlay JSON šablonu**

```json
{
  "name": "symbiopowers-orchestrator",
  "version": "0.1.0",
  "skills": [
    "core/skills/git-workflow",
    "core/skills/validation-aggregator"
  ]
}
```

- [ ] **Step 2: Commit**

```bash
git add platforms/gemini/README.md platforms/gemini/gemini-extension.overlay.json
git commit -m "feat: add gemini extension overlay template"
```

---

### Task 18: Aktualizovat README s konkrétními příkazy

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Doplnit sekce Quick start, Sync, Testing**

```markdown
## Quick start

1. `cd scripts && npm install`
2. `node sync-orchestrator.mjs ..` (repo root)
3. Configure your IDE to load `AGENTS.md` + skills paths from manifest.

## Sync

Generates `platforms/*/orchestrator-sync-report.json` and validates agent paths.

## Tests

`cd scripts && npm test`
```

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs: expand readme with sync and test commands"
```

---

### Task 19: Smoke checklist (release discipline)

**Files:**
- Create: `docs/superpowers/checklists/release-smoke.md`

- [ ] **Step 1: Vytvořit checklist**

```markdown
# Release smoke checklist

- [ ] `npm test` in `scripts/` passes
- [ ] `node scripts/sync-orchestrator.mjs` passes against repo root
- [ ] All agent paths in manifest exist on disk
- [ ] `vendor/SUPERPOWERS_VERSION` updated if upstream refreshed
```

- [ ] **Step 2: Commit**

```bash
git add docs/superpowers/checklists/release-smoke.md
git commit -m "docs: add release smoke checklist"
```

---

### Task 20: Cross-link spec ↔ plán (kontrola)

**Files:**
- Verify: `docs/superpowers/specs/2026-04-07-enterprise-orchestrator-plugin-design.md` obsahuje řádek **Implementation plan** odkazující na tento soubor.

- [ ] **Step 1: Pokud odkaz chybí, doplnit a commitnout** (`docs: link design spec to implementation plan`)

---

## Self-review (writing-plans)

1. **Spec coverage:** §2 rules/skills/agents/hooks/manifest → Tasks 3–11 + vendor 2. §3 git → Task 4–5. §4 lifecycle → covered by vendored superpowers + gate agents 7–9. §5 validation → Task 6, 10. §6 multi-IDE → Tasks 12–17 + sync. §7 risks → aggregator limits in manifest + skill. Compound phase → covered by vendored `finishing` / docs skills; explicit compound skill lze přidat jako follow-up task pokud chybí v vendor — **gap:** optional Task 21 níže.
2. **Placeholders:** Žádné TBD v krocích výše; platformní README připouští „team decision“ jako explicitní větev integrace — doplněno konkrétními soubory.
3. **Konzistence:** `runSync` a test používají stejné cesty jako manifest.

### Optional Task 21 (follow-up): Compound retrospective skill

**Files:**
- Create: `core/skills/compound-retrospective/SKILL.md`

- [ ] **Step 1: Skill který ukládá lesson learned do `docs/solutions/YYYY-MM-DD-slug.md` a navrhuje úpravu manifestu jen jako diff pro člověka.**

- [ ] **Step 2: Commit**

```bash
git add core/skills/compound-retrospective/SKILL.md orchestrator-manifest.yaml
git commit -m "feat: add compound retrospective skill"
```

---

## Execution handoff

**Plán je uložen v** `docs/superpowers/plans/2026-04-07-enterprise-orchestrator-plugin.md`.

**Možnosti provedení:**

1. **Subagent-driven (doporučeno)** — čerstvý subagent na každý task, mezi úkoly review.  
2. **Inline** — provádět úkoly v jedné session dle executing-plans s checkpointy.

Který postup chcete použít při implementaci?
