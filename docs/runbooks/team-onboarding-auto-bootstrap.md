---
status: active
last_verified: 2026-04-30
related:
  - ../../README.md
  - ./onboarding.md
  - ../solutions/2026-04-30-prepare-script-recursion-loop.md
---

# Team onboarding — auto-bootstrap on clone

**Goal.** When one teammate installs symbiopowers in a project, everyone who
subsequently clones that project gets the plugin set up automatically — no
separate instructions, no drift between team members' local environments.

## How it works

The first `npx symbiopowers install` in a project records the selected
platforms in `.symbiopowers/installed-files.json` (tracked in git) and
sets up two auto-bootstrap paths, both written by the installer and
reversed by `npx symbiopowers uninstall`:

| Path | When it fires | Applies to |
|---|---|---|
| `package.json` → `scripts.prepare` | `npm install` (which most devs run after clone) | Node projects only |
| Tracked git hooks at `.symbiopowers/git-hooks/{post-checkout,post-merge}` via `core.hooksPath` | `git checkout`, `git pull`, `git switch` | All projects, once `core.hooksPath` is pointed at the tracked dir |

Both paths short-circuit immediately when the plugin clone is already
present (`plugins/symbiopowers/package.json` exists), so they don't slow
down routine `npm install` or `git pull` calls.

### Bootstrap sequence on a fresh clone

**Node project (has `package.json`):**

1. Teammate runs `git clone …`.
2. Teammate runs `npm install`.
3. `prepare` npm script fires → detects `.symbiopowers/installed-files.json` but no local plugin clone → runs `npx -y github:SYMBIO/symbiopowers install --non-interactive`.
4. Non-interactive install resolves platforms from the manifest (same set the team uses), clones `plugins/symbiopowers`, wires platform configs, and sets `core.hooksPath = .symbiopowers/git-hooks` locally.
5. Future `git checkout` / `git pull` fire the tracked hooks — but they no-op because the plugin clone is already present.

**Non-Node project (no `package.json`):**

1. Teammate runs `git clone …`.
2. Teammate runs `node .symbiopowers/bootstrap.mjs` (or `.symbiopowers\bootstrap.cmd` on Windows) once.
3. Same as step 4 above.
4. Same as step 5 above.

## The non-interactive install flag

```bash
npx github:SYMBIO/symbiopowers install --non-interactive
```

Aliases: `-y`, `--yes`, `--ci`. Env: `SYMBIO_NON_INTERACTIVE=1`.

In this mode the installer:

- **Resolves platforms automatically** — from `.symbiopowers/installed-files.json` if it exists (preserves the team's platform set), else from every platform CLI detected on `PATH`.
- **Skips the commit prompt** — always attempts `git add -A && git commit`.
- **Skips `project-init`** — the one-time `/symbiopowers:project-init` knowledge-base scaffold is interactive by design; on teammate clones the knowledge base is already in `docs/` in the repo.
- **Exits 0 if no platforms resolve** (no manifest, no detected CLIs) so that a `prepare` script on a machine without any supported CLI doesn't fail `npm install`.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `git pull` doesn't install the plugin on a new clone | `core.hooksPath` not set yet (only set on first manual bootstrap) | Run `npm install` (Node) or `node .symbiopowers/bootstrap.mjs` (non-Node) once |
| `prepare` script slow on every `npm install` | Early-exit guard failed to detect local plugin | Check `plugins/symbiopowers/package.json` exists; if so, open an issue |
| `Some platform CLIs were not found on PATH` warning on teammate's machine | That teammate hasn't installed the platform CLI yet | Install the CLI locally, or remove the platform from the manifest |
| `core.hooksPath` needs to stay at a different path (e.g. husky) | We chain after existing `prepare`, but `core.hooksPath` is last-writer-wins | After install, re-set `core.hooksPath` to your preferred path; the shim will no longer fire, but the `prepare` chain still works |

## Uninstall

`npx symbiopowers uninstall` reverses all bootstrap side effects:

- Unsets `core.hooksPath` only if it still points at `.symbiopowers/git-hooks` (user edits are preserved).
- Removes the `prepare` script entry only if it still byte-matches what we injected (user edits are preserved); restores the previous value if the user had one.
- Removes `.symbiopowers/git-hooks/`, `.symbiopowers/bootstrap.mjs`, `.symbiopowers/bootstrap.cmd`.

Docs (`docs/`), `CLAUDE.md`, and `AGENTS.md` are always left intact.

## Windows notes

- Git hooks are thin POSIX `sh` wrappers delegating to a Node shim (`run.mjs`). Git for Windows ships with MSYS `sh`, so the wrapper runs natively.
- Non-Node bootstrap ships both `bootstrap.mjs` and `bootstrap.cmd` — the `.cmd` is a batch wrapper that invokes `node %~dp0bootstrap.mjs`, giving Windows users a double-clickable entry point.
- Symlink creation on Windows (Cursor install path) already has a clone-fallback for developers without Developer Mode enabled — see [`bin/cli.mjs`](../../bin/cli.mjs) `install()` for the `cursor` platform.
