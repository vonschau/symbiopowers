# Spec: symbiopowers plugin self-update + uninstall

**Date:** 2026-04-20
**Branch (dev):** `feature/plugin-self-update`
**Runtime branch (in consumer projects):** `chore/symbiopowers-update` — created only when a newer plugin version is detected; `chore/` prefix matches the `chore(symbiopowers):` commit type and CLAUDE.md branch-prefix conventions
**Status:** Approved — adversarial-document-reviewer verdict `pass` on v2; this v3 incorporates advisory polish

## Goal

The symbiopowers plugin, once installed into a consumer project, should periodically (≈ weekly) check whether a newer release is available on GitHub and, if so, update itself automatically. The update must produce a **reviewable, mergeable Pull Request** in the consumer project — not a silent side effect. A companion `uninstall` command must remove the plugin cleanly while leaving user-owned content (docs, CLAUDE.md) intact.

**Success looks like:** In a consumer project idle for a week, the next session auto-pulls the latest plugin release (without touching the user's current working tree) and opens a ready-for-review PR titled `chore(symbiopowers): update X → Y` against the project's baseline branch. If no newer release exists, the only side effect is an updated timestamp file (gitignored inside the plugin clone). The entire check-and-update flow runs without any LLM/agent involvement — pure script.

## Scope

### In scope

- Weekly version check at `SessionStart` (hook → bash wrapper → Node script).
- Per-install timestamp file enforcing cadence (one GitHub API call per install per 7 days).
- GitHub **release tag** as the single source of truth for "latest version".
- Auto-update for **git-clone install shapes** (both the standard `plugins/symbiopowers/` and the Cursor Windows-fallback clone at `.cursor/plugins/symbiopowers/`).
- **Git worktree-based update**: plugin update, commit, branch, push, and PR creation happen in a temporary worktree checked out from the consumer project's baseline branch — the user's active working tree is never touched.
- Notification-only for the Claude Code marketplace cache.
- **Gemini extension: not handled by our check-update script at all.** The installer passes `--auto-update` so Gemini CLI manages its own updates natively. Uninstall delegates to `gemini extensions uninstall`.
- Tracked files in consumer project: `.symbiopowers/version.json` (version marker) and `.symbiopowers/installed-files.json` (**ownership manifest** — see below).
- `npx symbiopowers uninstall` subcommand that reverses the installer's side effects using the ownership manifest.
- Windows support (via Git Bash / WSL, same baseline the plugin already requires for its bash hooks).

### Out of scope (explicit non-goals)

- Automatic deletion of `docs/`, `CLAUDE.md`, `AGENTS.md` on uninstall.
- Rollback to a prior version if the update produces a broken state — user reverts the PR.
- Auto-merge of the update PR.
- Supporting any install shape not created by this repo's `bin/cli.mjs` installer.
- Prerelease / beta channel.
- Opt-out env var or setting. Uninstall is the exit.
- Backoff when a user closes an update PR without merging — the next cadence will re-open the same PR. (Trade-off chosen deliberately: avoids silent "stuck on old version" state; user may need to remove the branch/PR if genuinely unwanted.)

## Install shapes — detection table

Shape detection runs against `realpath($PLUGIN_ROOT)` so that symlink-mode installs (Cursor on macOS/Linux pointing into `plugins/symbiopowers/`) resolve to a single canonical location.

| # | Shape | Detection rule (applied in order) | Update action |
|---|---|---|---|
| 1 | Standard project-local clone | `realpath` matches `<consumer-root>/plugins/symbiopowers` AND has `.git/` | **Full auto-update** via worktree |
| 2 | Cursor Windows-fallback clone | `realpath` matches `<consumer-root>/.cursor/plugins/symbiopowers` AND has `.git/` AND is NOT a symlink target of shape #1 | **Full auto-update** via worktree |
| 3 | Claude Code marketplace cache | `realpath` is under `~/.claude/plugins/cache/**` | **Notify only** (stderr + marker file): "latest is Y; run `npx symbiopowers install` to refresh your local clone OR restart Claude Code to refresh its cache" |
| 4 | Unknown | anything else | **Notify only** with the latest version |

The "consumer root" is discovered by walking up from `realpath($PLUGIN_ROOT)` until a `.git/` directory is found that is **not** the plugin's own clone. The plugin clone boundary is identified by `package.json → name === "symbiopowers"` at that level. If no enclosing git repo is found above the plugin clone, classify as shape #4.

## Chosen approach (Approach 2 — version marker committed, update via worktree)

### Tracked artifacts in the consumer project

Two files live under `.symbiopowers/` at the consumer project root and are **committed to the consumer's git repo**:

**`.symbiopowers/version.json`** — current plugin version marker:
```json
{
  "installedVersion": "1.11.1",
  "installedAt": "2026-04-20T14:30:00.000Z",
  "sourceTag": "v1.11.1",
  "sourceSha": "df42798eabc..."
}
```

**`.symbiopowers/installed-files.json`** — ownership manifest: every path, file, or JSON key the installer wrote. Uninstall is a precise reverse operation driven by this file.
```json
{
  "schemaVersion": 1,
  "installedAt": "2026-04-20T14:30:00.000Z",
  "platforms": ["claude-code", "cursor"],
  "filesCreated": [
    "plugins/symbiopowers",
    ".cursor/plugins/symbiopowers",
    ".symbiopowers/version.json",
    ".symbiopowers/installed-files.json"
  ],
  "jsonKeysWritten": [
    { "file": ".claude/settings.local.json", "path": "extraKnownMarketplaces.symbiopowers-marketplace" },
    { "file": ".claude/settings.local.json", "path": "enabledPlugins.symbiopowers@symbiopowers-marketplace" }
  ],
  "filesReplaced": [
    { "file": ".codex/hooks.json", "backupPath": ".symbiopowers/backups/.codex-hooks.json.before" }
  ],
  "gitignoreBlock": {
    "marker": "# symbiopowers (local plugin clone + per-user settings)",
    "lines": ["plugins/symbiopowers/", ".claude/settings.local.json"]
  },
  "geminiExtension": false
}
```

When the installer REPLACES a file wholesale (as it does today for `.codex/hooks.json` per `bin/cli.mjs:215–218`), it first copies the original to `.symbiopowers/backups/` and records the pair in `filesReplaced`. Uninstall restores backups if they exist, or deletes the file if it had no prior content.

### Plugin-internal state (gitignored)

Inside the plugin clone, **not** tracked by the consumer project (already gitignored as `plugins/symbiopowers/`) and also added to the plugin's own upstream `.gitignore`:

```
<plugin-clone>/.state/
  last-check.json            # { lastCheckedAt, lastKnownLatest, lastInstallShape }
  update-notification.txt    # queued message for next session's hook to surface
  check.lock                 # lockfile to serialize concurrent check runs
  update.log                 # rotated to last 50 KiB
```

For marketplace cache (shape #3) the check script cannot write inside the managed cache dir reliably. It falls back to `~/.claude/plugins/symbiopowers-state.json` (per-user). This is acceptable because shape #3 is notify-only — the state file only tracks cadence, not ownership.

### Weekly cadence

Rule on entry:

1. Acquire non-blocking lock on `.state/check.lock`. If already held, exit 0 silently (another session is checking).
2. Read `lastCheckedAt`. If `now - lastCheckedAt < 7 days`, release lock and exit 0.
3. Otherwise continue with the GitHub API call.
4. On success or on a **"clean refusal"** (e.g., user is in a state we can't update from — see decision tree below), write `lastCheckedAt = now`.
5. On network failure / transient error, write `lastCheckedAt = now - 6 days` (**graduated back-off**: retry in ~24h, not 7d). Release lock.

### Version source of truth

- Single endpoint: `GET https://api.github.com/repos/SYMBIO/symbiopowers/releases/latest`.
- Parse `tag_name`, strip leading `v`. Record both the tag and the commit SHA (fetch from `target_commitish` or a follow-up `/git/refs/tags/<tag>` call).
- The **installed version** is always read from `.symbiopowers/version.json` (tracked). The plugin's `package.json` is never consulted for version comparison — it can drift and is not the contract.
- Semver compare: numeric split on `.`, major/minor/patch. Stable releases only (GitHub's `latest` endpoint filters prereleases).

### Update flow (shapes #1 and #2 — full auto-update)

Executed only when GitHub reports a strictly newer version AND install shape is #1 or #2:

1. **Preflight safety checks.** If any fails, write a notification and exit 0 (no commit, no branch creation):
   - `gh` CLI is installed AND `gh auth status` succeeds.
   - Consumer project has a remote named `origin` AND the URL host matches `github.com` (parse from `git remote get-url origin`).
   - `.symbiopowers/version.json` exists and is tracked (not gitignored).
   - A baseline branch is resolvable: prefer the baseline list from consumer's `orchestrator-manifest.yaml` if present; else detect among `main`, `master`, `test` (first that exists locally or on origin).
2. **Refresh baseline** in the consumer's git repo: `git fetch origin <baseline>` (no checkout — user's working tree is untouched).
3. **Create or reuse worktree** at `<consumer-root>/.git/symbiopowers-worktree/` (inside `.git/`, which is always ignored by git itself — immune to `git clean -fdx` on the tracked tree, and requires no gitignore entry):
   - If worktree exists and is clean: reuse it.
   - Otherwise: `git worktree add -B chore/symbiopowers-update <path> origin/<baseline>` (resets the branch to baseline HEAD even if it existed).
4. **Update the plugin clone itself**: `git -C <plugin-clone> fetch --tags origin && git -C <plugin-clone> checkout <new-tag>` (detached HEAD on the tag; plugin clone is a vendored artifact, users don't branch inside it).
5. **In the worktree**: rewrite `.symbiopowers/version.json` with the new tag, SHA, and timestamp. `git add .symbiopowers/version.json`.
6. **Commit**: `git commit -m "chore(symbiopowers): update <old> → <new>"`.
7. **Push**: `git push -u origin chore/symbiopowers-update --force-with-lease`. Force-with-lease is safe because if a previous run pushed a commit we didn't see, we abort the push rather than clobber it.
8. **Open or update PR**: `gh pr list --state open --head chore/symbiopowers-update` — if one exists, leave it (new commit already attached); else `gh pr create --title "chore(symbiopowers): update <old> → <new>" --body <release-notes-truncated-to-4KiB-plus-link> --base <baseline>` **without `--draft`**.
9. **Cleanup**: `git worktree remove <path> --force`. Even on step failure, remove worktree to avoid stale state.
10. **Queue notification**: write atomic `.state/update-notification.txt` (write to `.tmp` then `rename()`) with "symbiopowers X → Y: PR #N opened".

> **Note on draft-vs-ready rule:** The orchestrator's general policy (`CLAUDE.md`) is draft-first PRs. The self-update PR is an **explicit exception** because it represents a completed upstream release, not in-progress work. The exception is documented here; the Dependencies section tracks updating `CLAUDE.md` to reference this exception as a follow-up.

### Decision tree — when something blocks the update

| Condition | Action |
|---|---|
| No `origin` remote | Notify only, no commit. |
| `origin` is not `github.com` | Notify only. v1 does not support GitLab/Bitbucket/self-hosted forges. |
| `gh` not installed or not authenticated | Notify only. Tell user to install/auth `gh`. |
| Baseline branch not resolvable | Notify only with the list of baselines tried. |
| Baseline branch has protection that blocks force-with-lease on the feature branch (unrelated to baseline) | Push fails; the script catches, notifies, and exits 0. |
| `.symbiopowers/version.json` missing or gitignored | Notify only. Tell user to re-run `npx symbiopowers install` to regenerate the marker. |
| Worktree conflict (`.git/symbiopowers-worktree/` contains locked data from an earlier crash) | Notify only. Include cleanup instruction: `git worktree remove --force .git/symbiopowers-worktree && git worktree prune`. |
| Network failure on GitHub API | Graduated back-off (set `lastCheckedAt = now - 6 days`), no notification (avoids noise on flaky networks). |

All "notify only" paths write a line to `.state/update-notification.txt` and exit 0. **No commit, no branch, no push ever happens outside the happy path.**

### Concurrency and atomic writes

- **Lockfile** `.state/check.lock` acquired via `fs.open(path, 'wx')` (exclusive create). If acquisition fails, exit silently.
- **Atomic writes** for every state and notification file: write to `<path>.tmp` first, then `fs.rename()`. `rename` is atomic on the same filesystem on all supported OSes.
- **Marker file lifecycle**: hook reads `.state/update-notification.txt` at session start, injects content into `additionalContext` / `systemMessage`, then **atomically renames** the file to `.state/update-notification.consumed-<ts>.txt` before deleting. If a crash interrupts the rename-then-delete, the next session sees the `.consumed-*` file name and reclaims it (treated as already-surfaced).

### Install shape classification uses `realpath`

All shape detection calls `fs.realpathSync($PLUGIN_ROOT)` first. This ensures:

- Cursor symlink installs (macOS/Linux) resolve to the same canonical path as Claude Code's `plugins/symbiopowers/`, producing **one** state file and **one** update per update cycle regardless of which tool's session fires the hook.
- Cursor Windows-fallback clones (no symlink, separate full clone) classify as shape #2 and get their own independent update cycle.

## Installer-side changes (`bin/cli.mjs`)

1. **Always write `.symbiopowers/version.json` on install** — reading the version from the tag that was just cloned (`git -C plugins/symbiopowers describe --tags --exact-match` on the cloned HEAD). If no tag is exactly at HEAD (dev install from `main`), write `sourceTag: null` and use the commit SHA.
2. **Always write `.symbiopowers/installed-files.json`** — listing every path and JSON-key the installer wrote, plus the gitignore block it added.
3. **Preflight check** before writing the marker: run `git check-ignore .symbiopowers/version.json` in the consumer project. If it returns a match (user's `.gitignore` globally excludes `.symbiopowers/`), WARN the user with remediation instructions and exit 1 — the feature cannot work without tracking the marker.
4. **Gitignore block updates**:
   - **Keep** `plugins/symbiopowers/` (the clone is gitignored as today).
   - **Keep** `.claude/settings.local.json`.
   - **Add** `.symbiopowers/backups/` (pre-replace backup files — not for users to track).
   - **Do NOT add** `.symbiopowers/` (the parent directory must be tracked).
   - Worktree at `.git/symbiopowers-worktree/` needs no gitignore entry — `.git/` is inherently outside the tracked tree.
5. **Backup-before-replace**: when the installer writes `.codex/hooks.json` or `.agents/plugins/marketplace.json` and the file previously existed with content, copy the original to `.symbiopowers/backups/<original-name>.before` first and record the pair in `installed-files.json`.
6. **Gemini pass-through**: when the user selects Gemini, run `gemini extensions install "${REPO_URL}" --auto-update --consent`. Record `geminiExtension: true` in `installed-files.json`. Gemini's own updater takes over from there.
7. **Add `.state/`** to the **upstream plugin repo's** `.gitignore` (separate commit to this spec's branch).

## Uninstall command (`npx symbiopowers uninstall`)

Reads `.symbiopowers/installed-files.json`. If missing, prints: "Cannot find ownership manifest. Either the plugin wasn't installed by this CLI, or it's an older install. Uninstall manually." and exits 1.

Then, in order:

1. Print a summary of what will be removed and ask for confirmation.
2. For each entry in `filesCreated` that still exists and is not `.symbiopowers/version.json` or the manifest itself: remove. Directory entries (e.g. `plugins/symbiopowers`) are removed recursively with `rm -rf`; the confirmation prompt in step 1 distinguishes files from directories so the user can see the scope of removal.
3. For each entry in `jsonKeysWritten`: read the file, delete the JSON path. If the file becomes empty (`{}`) afterward, delete it.
4. For each entry in `filesReplaced`: if a `backupPath` exists, move the backup back over the live file; else delete the live file.
5. If `geminiExtension: true`: run `gemini extensions uninstall symbiopowers` (ignore non-zero exit — extension may already be gone).
6. Remove the `gitignoreBlock` from `.gitignore` by matching the `marker` line and removing it plus exactly the recorded `lines` immediately following. Leave untouched if marker is missing (user edited manually).
7. Finally, remove `.symbiopowers/version.json` and `.symbiopowers/installed-files.json`. Remove `.symbiopowers/` if empty.
8. Print: "symbiopowers uninstalled. Docs, CLAUDE.md, and AGENTS.md were not touched." Does NOT commit — user chooses whether to commit the removal.

## Hook wiring

Extend existing `hooks/session-start`:

1. After the existing initialized/uninitialized branching, if `node` is available AND `$PLUGIN_ROOT/hooks/check-update.mjs` exists, invoke it in the background: `nohup node "$PLUGIN_ROOT/hooks/check-update.mjs" >/dev/null 2>&1 &`. (On Windows Git Bash, `nohup` is available via MSYS2; fall back to `start /B node ...` via a cmd wrapper if not.)
2. Read `.state/update-notification.txt` if present, atomically rename it to `.consumed-<ts>.txt`, delete, and inject its content into the existing hook's `additionalContext` / `systemMessage` output.

Hook remains bash; it never waits for the check script. Worst case, an update becomes visible on the session AFTER the one during which the check actually ran. This is acceptable — cadence is weekly, the user isn't waiting.

## Acceptance criteria

1. **Cadence enforcement.** Two runs of `check-update.mjs` within a week result in exactly one GitHub API call. Verified by `tests/plugin-self-update/cadence.test.mjs` mocking `fetch` and `Date.now()`.
2. **Happy-path full update (shape #1).** Given a scratch consumer project at 1.11.1 and a mocked newer release 1.12.0:
   - `plugins/symbiopowers/` checks out tag `v1.12.0` (detached HEAD).
   - `.symbiopowers/version.json` updated.
   - Branch `chore/symbiopowers-update` exists on origin with commit `chore(symbiopowers): update 1.11.1 → 1.12.0`.
   - PR exists on GitHub, ready-for-review, against `main`.
   - User's working tree / current branch is unchanged.
   - Worktree at `.git/symbiopowers-worktree/` is removed after the run.
   - Verified by integration test using `gh-mock` (local fake `gh` binary on `PATH`) and a local bare git repo as `origin`.
3. **Cursor Windows-fallback clone (shape #2).** Separate worktree-based update against the Cursor clone, independent of any `plugins/symbiopowers/` clone. Verified by test.
4. **Symlink-resolved single update (Cursor on *nix).** When both Claude and Cursor fire the hook against the same physical clone (via symlink), only one update runs per cadence window — verified by concurrent-invocation test + lockfile assertion.
5. **Marketplace cache (shape #3).** No filesystem writes except the per-user state file; stderr notification is produced.
6. **Preflight failure paths.** For each row in the decision tree, the script exits 0 with only a notification written. Verified by parameterized test.
7. **Network failure graduated back-off.** On simulated `fetch` throw, `lastCheckedAt` = `now - 6 days`; next call 24h later retries. Verified by test.
8. **Round-trip install/uninstall (manifest-driven).** `install` then `uninstall` on a scratch project leaves the project diff equal to `{docs/, CLAUDE.md, AGENTS.md}` only — no other residue. Verified by snapshot test.
9. **Uninstall with shared file.** `install` on a project that previously had a non-symbiopowers `.codex/hooks.json`; `uninstall` restores the backup so the original content returns intact. Verified by test.
10. **No LLM/agent in the hot path.** Static check: `check-update.mjs` source must not import or spawn `claude`, `cursor-agent`, `codex`, `gemini`. Test greps the source and fails the suite if any match.
11. **Concurrency.** Two parallel invocations of `check-update.mjs` result in exactly one performing work; the other exits 0 silently. Verified by test spawning two child processes.
12. **Windows compatibility.** AC 1, 2, and 8 pass under Git Bash on Windows (manual verification for v1; a GitHub Actions matrix job is a follow-up).

## Open questions (deferred, non-blocking)

- **OQ1:** Release-notes truncation format — truncate at 4 KiB with `… [truncated, full notes: <url>]`. Decided; noted here to lock it.
- **OQ2:** If multiple consumer projects update in the same week on one machine, each makes its own GitHub request. 60 req/hr public-API limit leaves huge headroom; coalescing is out of scope for v1.
- **OQ3:** Whether `gh pr create` body should include `Co-authored-by: symbiopowers-self-update` — pending team convention.

## Rejected alternatives

- **Approach 1 (empty branch as signal):** no diff to review.
- **Approach 3 (plugin-clone-internal branching only):** not user-visible enough.
- **Opt-out env var / setting:** user explicitly declined.
- **npm registry as version source:** distribution uses git clone, so keep check and update on the same rail.
- **Daily cadence:** weekly matches the ask; users can `rm .state/last-check.json` to force.
- **Hard-abort when user is on a working branch (v1 proposal):** replaced with worktree so user is never blocked.
- **Per-user state for local-clone mode:** conflicts with "jen pro aktualni slozku".
- **Custom semver library:** not needed; stable-release numeric split is sufficient.
- **Merging partial JSON for uninstall of shared files:** replaced with ownership manifest + backups, which is deterministic.
- **Writing our own Gemini update logic:** Gemini CLI handles it natively with `--auto-update`; we delegate.
- **Supporting non-GitHub forges in v1:** out of scope; decision-tree routes them to notify-only.
- **Back-off after user-closes-PR:** rejected by user (Q8 answer b) — each cadence re-opens the PR if the underlying version is still newer.

## Dependencies / follow-ups

- Implementation plan: `docs/plans/2026-04-20-plugin-self-update.md` (next step, via `skills/writing-plans`).
- Test harness (shared): scratch consumer project creator + mocked `gh` binary + local bare remote + mocked GitHub API responses.
- Upstream `.gitignore` change: add `/.state/` to the plugin repo root.
- Release notes on the next symbiopowers release must flag: "future releases will auto-update in consumer projects that re-install from this version."
- GitHub Actions matrix job for Windows compatibility (Git Bash runner) — follow-up after v1 ships.
- Gemini pass-through (`--auto-update`) requires Gemini CLI ≥ 0.37 — record in `README.md`.
- Update `CLAUDE.md` git-workflow section to reference the `chore/symbiopowers-update` self-update PR as an explicit exception to the draft-first rule.
