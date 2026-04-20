# Plan: symbiopowers plugin self-update + uninstall

**Spec:** [../specs/2026-04-20-plugin-self-update.md](../specs/2026-04-20-plugin-self-update.md)
**Branch:** `feature/plugin-self-update`
**Estimated tasks:** 25

## File structure

```
Files to CREATE:
  hooks/lib/semver.mjs                                             (T1)
  hooks/lib/state.mjs                                              (T2)
  hooks/lib/notify.mjs                                             (T3)
  hooks/lib/github.mjs                                             (T4)
  hooks/lib/install-shape.mjs                                      (T5)
  hooks/lib/paths.mjs                                              (T6)
  hooks/lib/update-flow.mjs                                        (T7–T11)
  hooks/check-update.mjs                                           (T12–T14)
  scripts/tests/plugin-self-update/fixtures/make-scratch-repo.mjs  (T7 helper)
  scripts/tests/plugin-self-update/fixtures/gh-mock.mjs            (T11 helper)
  scripts/tests/plugin-self-update/semver.test.mjs                 (T1)
  scripts/tests/plugin-self-update/state.test.mjs                  (T2)
  scripts/tests/plugin-self-update/notify.test.mjs                 (T3)
  scripts/tests/plugin-self-update/github.test.mjs                 (T4)
  scripts/tests/plugin-self-update/install-shape.test.mjs          (T5)
  scripts/tests/plugin-self-update/paths.test.mjs                  (T6)
  scripts/tests/plugin-self-update/update-flow.test.mjs            (T7–T11)
  scripts/tests/plugin-self-update/check-update.test.mjs           (T12–T14)
  scripts/tests/plugin-self-update/session-start-hook.test.mjs     (T15)
  scripts/tests/plugin-self-update/installer-manifest.test.mjs     (T17)
  scripts/tests/plugin-self-update/installer-backup.test.mjs       (T18)
  scripts/tests/plugin-self-update/uninstall.test.mjs              (T20–T22)
  scripts/tests/plugin-self-update/round-trip.test.mjs             (T23)
  scripts/tests/plugin-self-update/no-llm-spawn.test.mjs           (T24)

Files to MODIFY:
  bin/cli.mjs                                                      (T16, T17, T18, T19, T20)
  hooks/session-start                                              (T15)
  .gitignore                                                       (T25 — upstream plugin repo)
  README.md                                                        (T25)
  CLAUDE.md                                                        (T25)
  scripts/package.json                                             (T0 — vitest dir expansion)
  package.json                                                     (T25 — version bump)

Files to DELETE:
  (none)
```

**Deviation from spec:** the spec's acceptance criteria reference `tests/plugin-self-update/`. We reuse the existing vitest infrastructure in `scripts/` by placing tests at `scripts/tests/plugin-self-update/`. The path change is cosmetic; AC content is preserved.

## Ordering rationale

1. **T0 wires vitest** to pick up the new test subdirectory. Without it, tests written in T1+ will not be executed by `npm --prefix scripts test`.
2. **Phase A — pure libs (T1–T6)**: side-effect-free modules (`semver`, `state`, `notify`, `github`, `install-shape`, `paths`). Each ends with passing unit tests. Dependencies: T6 (paths) uses T5 (shape).
3. **Phase B — update flow (T7–T11)**: builds `update-flow.mjs` incrementally, one exported function per task, each gated by tests against a local bare git repo + `gh` mock (harness from T7).
4. **Phase C — orchestrator (T12–T14)**: `check-update.mjs` wires everything. Tests cover the happy path (shape #1), shape variants, and graduated back-off.
5. **Phase D — hook integration (T15)**: bash wrapper that invokes the orchestrator and surfaces notifications.
6. **Phase E — installer (T16–T19)**: adds manifest writer, version-marker writer, gitignore preflight, backup-before-replace, Gemini `--auto-update`. Each piece testable in isolation.
7. **Phase F — uninstall (T20–T22)**: new `uninstall` command driven by the manifest from Phase E.
8. **Phase G — integration tests (T23–T24)**: round-trip install→uninstall and no-LLM-spawn static check.
9. **Phase H — docs + release (T25)**: README, CLAUDE.md exception note, upstream `.gitignore` entry, version bump.

**Build-green invariant:** after every task, `npm --prefix scripts test` still passes. Files that don't exist yet aren't referenced. Changes to `bin/cli.mjs` and `hooks/session-start` keep backward compatibility throughout (new code-paths are guarded by feature checks like "if lib file exists" or "if gh CLI present").

## Tasks

### T0: Smoke-check vitest picks up the new subtree

- **Files:** none
- **Changes:** No config edits. Verified empirically (feasibility-reviewer): vitest's default include glob (`**/*.{test,spec}.?(c|m)[jt]s?(x)`) already discovers any `.test.mjs` anywhere under `scripts/`. This task is a single sanity check.
- **Tests:** run `npm --prefix scripts test`. Assert: existing `sync-orchestrator.test.mjs` still passes. If this fails, STOP and investigate before writing any new tests.
- **Depends on:** none
- **Estimated time:** 1 minute

---

### T1: `hooks/lib/semver.mjs` — minimal semver compare

- **Files:** `hooks/lib/semver.mjs`, `scripts/tests/plugin-self-update/semver.test.mjs`
- **Changes:** Export `compare(a, b)` that strips optional leading `v`, splits on `.`, numeric-compares major/minor/patch, returns `-1 | 0 | 1`. Reject non-stable (any `-` or `+` in the version → throw so we never mis-treat prereleases).
- **Tests:** TDD — write failing cases first: `"1.11.1" < "1.12.0"`, `"v1.11.1" === "1.11.1"`, `"2.0.0" > "1.99.99"`, `"1.11.1-rc1"` throws, `"1.11"` throws (not 3 segments).
- **Depends on:** T0
- **Estimated time:** 3 minutes

---

### T2: `hooks/lib/state.mjs` — atomic I/O + lockfile

- **Files:** `hooks/lib/state.mjs`, `scripts/tests/plugin-self-update/state.test.mjs`
- **Changes:** Export:
  - `readStateJSON(path)` — `JSON.parse(readFileSync)` with graceful `{}` fallback on ENOENT / invalid JSON.
  - `writeStateJSONAtomic(path, obj)` — write `path + ".tmp"`, then `fs.renameSync(tmp, path)`.
  - `acquireLock(path, { timeoutMs })` — `fs.openSync(path, "wx")` returns fd or null on EEXIST; store `{pid, startedAt}` in lock body for diagnostics; stale lock (>10 min) is reclaimable.
  - `releaseLock(fd, path)` — close fd, unlink file.
- **Tests:** TDD — missing file returns `{}`; atomic write produces correct final content and no `.tmp` leftover; double-acquire returns null; stale lock (manually pre-written with old timestamp) is reclaimed.
- **Depends on:** T0
- **Estimated time:** 5 minutes

---

### T3: `hooks/lib/notify.mjs` — notification marker lifecycle

- **Files:** `hooks/lib/notify.mjs`, `scripts/tests/plugin-self-update/notify.test.mjs`
- **Changes:** Export:
  - `queueNotification(stateDir, msg)` — atomic write of `stateDir/update-notification.txt` (append with a separator if file already exists; multiple notifications may queue within a cadence window).
  - `consumeNotification(stateDir)` — returns content, atomically renames to `update-notification.consumed-<iso-ts>.txt`, then unlinks. Returns null if missing. If a `.consumed-*.txt` exists from a crashed earlier run, reclaim it on first call (read and unlink).
- **Tests:** TDD — queue → consume returns content and file gone; queue twice produces joined content; crashed-consumed file reclaimed on next call.
- **Depends on:** T2 (uses `writeStateJSONAtomic`-style rename)
- **Estimated time:** 4 minutes

---

### T4: `hooks/lib/github.mjs` — latest-release fetcher

- **Files:** `hooks/lib/github.mjs`, `scripts/tests/plugin-self-update/github.test.mjs`
- **Changes:** Export `fetchLatestRelease({ owner, repo, fetchImpl = globalThis.fetch })` returning `{ tag, sha, bodyText }`. Build URL `https://api.github.com/repos/<owner>/<repo>/releases/latest`. Send `User-Agent: symbiopowers-self-update`. On non-2xx or network throw, reject with a tagged error `Object.assign(new Error(msg), { code: "NETWORK" | "HTTP" })`. Truncate `bodyText` at 4 KiB with `\n… [truncated, full notes: <html_url>]`.
- **Tests:** TDD with `fetchImpl` stubbed — happy path returns parsed tag/sha/body; HTTP 500 rejects with `code: "HTTP"`; thrown fetch rejects with `code: "NETWORK"`; long body is truncated.
- **Depends on:** T0
- **Estimated time:** 4 minutes

---

### T5: `hooks/lib/install-shape.mjs` — shape detection via realpath

- **Files:** `hooks/lib/install-shape.mjs`, `scripts/tests/plugin-self-update/install-shape.test.mjs`
- **Changes:** Export `detectShape(rawPluginRoot)` returning one of `{ kind: "local-clone" | "cursor-fallback-clone" | "marketplace-cache" | "unknown", canonicalPluginRoot, consumerRoot | null }`. Rules:
  - `realpath` the input first. **All subsequent path comparisons use the canonicalized path**, so a Cursor symlink pointing into `plugins/symbiopowers/` classifies as `local-clone` (not `cursor-fallback-clone`).
  - Walk up from the canonical path looking for a `.git/` dir **not** belonging to the plugin; the plugin's own clone is identified by `package.json → name === "symbiopowers"` at that level.
  - Classify: shape #1 if the enclosing repo's canonical path-to-plugin is `plugins/symbiopowers`; shape #2 if it's `.cursor/plugins/symbiopowers` AND the path has no symlink component pointing at an already-classified shape #1 location; shape #3 if the canonical path is under `~/.claude/plugins/cache/`; shape #4 otherwise.
- **Tests:** TDD with `mkdtempSync` fixtures that build each shape on disk (real directories, real symlinks on *nix). Assert classification for: standard clone, cursor symlink to standard clone (→ "local-clone", not "cursor-fallback-clone"), cursor direct clone (→ "cursor-fallback-clone"), marketplace cache path, unknown path.
- **Depends on:** T0
- **Estimated time:** 5 minutes

---

### T6: `hooks/lib/paths.mjs` — path resolver per shape

- **Files:** `hooks/lib/paths.mjs`, `scripts/tests/plugin-self-update/paths.test.mjs`
- **Changes:** Export `resolveStateDir(shape)` returning the state-dir path per the spec:
  - local-clone / cursor-fallback-clone: `<canonicalPluginRoot>/.state`
  - marketplace-cache / unknown: `~/.claude/plugins/symbiopowers-state/` (per-user fallback)

  Export `resolveWorktreeDir(consumerRoot)` returning `<consumerRoot>/.git/symbiopowers-worktree`.
  Export `resolveVersionMarkerPath(consumerRoot)` returning `<consumerRoot>/.symbiopowers/version.json`.
  Export `resolveManifestPath(consumerRoot)` returning `<consumerRoot>/.symbiopowers/installed-files.json`.
- **Tests:** TDD — one test per exported function with a synthetic shape object.
- **Depends on:** T5
- **Estimated time:** 3 minutes

---

### T7: `hooks/lib/update-flow.mjs` — preflight + test harness

- **Files:** `hooks/lib/update-flow.mjs`, `scripts/tests/plugin-self-update/fixtures/make-scratch-repo.mjs`, `scripts/tests/plugin-self-update/update-flow.test.mjs`
- **Changes:**
  - Harness: `makeScratchRepo({ initial: { pluginVersion } })` — creates a temp dir with `.git/`, initial commit on `main`, a fake `plugins/symbiopowers/` clone (bare git repo + a `package.json` matching `initial.pluginVersion`), a `.symbiopowers/version.json`, and an `orchestrator-manifest.yaml` naming `main` as baseline. Returns paths.
  - `update-flow.mjs` exports `runPreflight({ consumerRoot, pluginRoot, env })` returning `{ ok: true, baseline } | { ok: false, reason, userMessage }`. Checks: `gh` on PATH, `gh auth status` succeeds (stub via env `SYMBIO_FAKE_GH_AUTH`), `origin` exists, host is `github.com`, baseline resolvable.
- **Tests:** TDD — each failure branch from the spec's decision tree: no-origin, non-github, no-gh, no-auth, no-baseline, version.json missing, version.json gitignored.
- **Depends on:** T6
- **Estimated time:** 5 minutes

---

### T8: `update-flow.mjs` — `createOrReuseWorktree`

- **Files:** `hooks/lib/update-flow.mjs`, `scripts/tests/plugin-self-update/update-flow.test.mjs`
- **Changes:** Export `createOrReuseWorktree({ consumerRoot, baseline })` that runs `git fetch origin <baseline>` then `git worktree add -B chore/symbiopowers-update <path> origin/<baseline>`. If worktree already exists, reuse via `git worktree list --porcelain`. Returns `{ worktreePath }`. On failure, surfaces a structured error consumable by `runPreflight`-style callers.
- **Tests:** TDD on scratch repo — fresh creation, re-use idempotency, recovery after a crashed previous worktree (pre-create an orphan `.git/symbiopowers-worktree` and assert it's reused/pruned).
- **Depends on:** T7 (scratch-repo harness + preflight)
- **Estimated time:** 5 minutes

---

### T9: `update-flow.mjs` — plugin-clone checkout + version.json rewrite

- **Files:** `hooks/lib/update-flow.mjs`, `scripts/tests/plugin-self-update/update-flow.test.mjs`
- **Changes:** Export:
  - `updatePluginClone({ pluginRoot, tag })` — `git fetch --tags origin && git checkout <tag>` on the plugin clone (detached HEAD).
  - `writeVersionMarker({ consumerRoot, tag, sha })` — writes `.symbiopowers/version.json` with new content atomically.
- **Tests:** TDD — scratch-repo setup with a fake upstream that has a `v1.12.0` tag; assert plugin clone HEAD moves to that tag; assert `version.json` content matches spec shape.
- **Depends on:** T8
- **Estimated time:** 4 minutes

---

### T10: `update-flow.mjs` — commit in worktree

- **Files:** `hooks/lib/update-flow.mjs`, `scripts/tests/plugin-self-update/update-flow.test.mjs`
- **Changes:** Export `commitVersionBump({ worktreePath, old, new: newVer })` that runs `git add .symbiopowers/version.json && git commit -m "chore(symbiopowers): update <old> → <new>"` inside the worktree. Uses `git -c user.email=symbiopowers@local -c user.name=symbiopowers` to avoid depending on the user's git config (the commit is machine-generated).
- **Tests:** TDD — commit message matches exactly; only `version.json` is in the commit.
- **Depends on:** T9
- **Estimated time:** 3 minutes

---

### T11: `update-flow.mjs` — push + PR via gh-mock

- **Files:** `hooks/lib/update-flow.mjs`, `scripts/tests/plugin-self-update/fixtures/gh-mock.mjs`, `scripts/tests/plugin-self-update/update-flow.test.mjs`
- **Changes:**
  - `gh-mock.mjs` — a small shell script template that records invocations to a JSON file and returns canned responses. The test writes the script to a tempdir, `chmod +x`, prepends it to `PATH`.
  - Export `pushAndOpenPR({ worktreePath, consumerRoot, tag, old, newVer, releaseBody, baseline })`:
    - `git push -u origin chore/symbiopowers-update --force-with-lease` (use a local bare repo as `origin` in tests).
    - `gh pr list --state open --head chore/symbiopowers-update` → if empty, `gh pr create --title ... --body ... --base <baseline>` **without** `--draft`.
- **Tests:** TDD — first run creates PR (gh-mock records `create`); second run (new commit, PR already open) records `list` but NOT `create`; force-with-lease aborts if a newer unseen commit exists on remote (verified by pre-seeding the remote branch with a differing commit). **Env hygiene:** use `vi.stubEnv('PATH', ...)` in the test setup so PATH mutations are auto-restored by vitest; call `vi.unstubAllEnvs()` in `afterEach`. Raw `process.env.PATH = ...` leaks across tests.
- **Depends on:** T10
- **Estimated time:** 5 minutes

---

### T12: `hooks/check-update.mjs` — orchestrator, shape #1 happy path

- **Files:** `hooks/check-update.mjs`, `scripts/tests/plugin-self-update/check-update.test.mjs`
- **Changes:** The script (run as `node hooks/check-update.mjs`). Flow:
  1. Acquire lock; on failure, exit 0.
  2. Read `last-check.json`; if within 7 days, release and exit 0.
  3. `detectShape(process.env.CLAUDE_PLUGIN_ROOT || process.env.CURSOR_PLUGIN_ROOT || …)` — resolve plugin root from any of the supported env vars, fall back to `path.dirname(fileURLToPath(import.meta.url))` and walk up.
  4. `fetchLatestRelease` → compare to `version.json`'s `installedVersion`.
  5. If newer AND shape in {local-clone, cursor-fallback-clone}: run preflight → worktree → clone-update → version.json bump → commit → push → PR → queue notification → cleanup worktree.
  6. Always write `last-check.json` at end (cadence rule).
- **Tests:** TDD (integration) — scratch repo at 1.11.1; mocked GitHub returns 1.12.0; run script; assert PR opened, version.json updated, notification queued, worktree removed.
- **Depends on:** T1–T11
- **Estimated time:** 5 minutes

---

### T13: `check-update.mjs` — shapes #2, #3, #4 branches

- **Files:** `hooks/check-update.mjs`, `scripts/tests/plugin-self-update/check-update.test.mjs`
- **Changes:** Add:
  - Shape #2 branch: same update path as #1 but pluginRoot is the Cursor fallback clone.
  - Shape #3: queue notification only (no preflight, no worktree).
  - Shape #4: queue notification only.
- **Tests:** TDD — three parameterized cases asserting the right branch runs and no extraneous filesystem writes occur.
- **Depends on:** T12
- **Estimated time:** 3 minutes

---

### T14: `check-update.mjs` — graduated back-off + concurrency

- **Files:** `hooks/check-update.mjs`, `scripts/tests/plugin-self-update/check-update.test.mjs`
- **Changes:**
  - On `fetchLatestRelease` throwing `code === "NETWORK"` or `"HTTP"`: write `lastCheckedAt = now - 6 * 86400e3` and exit 0 silently (no notification).
  - Wrap the whole orchestrator in `try/finally` that always releases the lockfile.
  - Add AC11 test: spawn two concurrent `node check-update.mjs` children; exactly one should perform the update (observable via the number of `gh pr create` invocations in gh-mock log).
- **Tests:** TDD — network-failure test asserts timestamp set to `now - 6d`; concurrency test spawns two children and asserts exactly one PR creation.
- **Depends on:** T13
- **Estimated time:** 4 minutes

---

### T15: Extend `hooks/session-start` — invoke check-update, surface notifications

- **Files:** `hooks/session-start`, `scripts/tests/plugin-self-update/session-start-hook.test.mjs`
- **Changes:** Append to the existing script (without breaking its current JSON output):
  1. If `node` is available AND `"$PLUGIN_ROOT/hooks/check-update.mjs"` exists: `nohup node "$PLUGIN_ROOT/hooks/check-update.mjs" >/dev/null 2>&1 &`
  2. Read `"$STATE_DIR/update-notification.txt"` (compute `STATE_DIR` from plugin root); if present, capture its content into a shell variable, atomically rename the file to `update-notification.consumed-<epoch>.txt`, unlink, prepend the captured content to the existing `content` variable used by the hook's JSON output. State-dir resolution in bash mirrors `paths.mjs` (simple `$PLUGIN_ROOT/.state` for shapes #1/#2; a `~/.claude/plugins/symbiopowers-state/` fallback if `$PLUGIN_ROOT` matches the cache glob).
- **Tests:** TDD — invoke the hook in a child shell with a pre-written notification file; assert the hook's JSON output contains the notification text; assert the notification file is removed afterward. Gate the test with `it.skipIf(process.platform === 'win32')(...)` — Windows bash hook wiring is covered manually per AC12.
- **Depends on:** T14
- **Estimated time:** 5 minutes

---

### T16: `bin/cli.mjs` — `writeVersionMarker` helper + call site

- **Files:** `bin/cli.mjs`, `scripts/tests/plugin-self-update/installer-manifest.test.mjs`
- **Changes:**
  - Add function `writeVersionMarker(consumerRoot, pluginClonePath)` that runs `git -C <pluginClone> describe --tags --exact-match` (fall back to `git rev-parse HEAD` on error → `sourceTag: null`), then writes `.symbiopowers/version.json`.
  - Call it after all selected platforms install, before `setupAgentsMd()`.
- **Tests:** TDD with scratch plugin clone set at a known tag; assert version.json contents.
- **Depends on:** T0
- **Estimated time:** 4 minutes

---

### T17: `bin/cli.mjs` — `writeInstalledFilesManifest` helper + call site

- **Files:** `bin/cli.mjs`, `scripts/tests/plugin-self-update/installer-manifest.test.mjs`
- **Changes:**
  - **Signature change**: `platforms[key].install()` at `bin/cli.mjs:399` currently takes no argument. Change to `platforms[key].install({ manifest })` and update all four platform `install()` methods to accept and mutate the shared manifest — each pushes its own `filesCreated` / `jsonKeysWritten` / `filesReplaced` / `gitignoreBlock.lines` / `geminiExtension` entries.
  - Add top-level `const manifest = createEmptyManifest()` in `main()` before the install loop.
  - Add `writeInstalledFilesManifest(consumerRoot, manifest)` writing `.symbiopowers/installed-files.json` in the shape defined by the spec (§Tracked artifacts).
  - Call after all platform installers run, alongside `writeVersionMarker`.
- **Tests:** TDD — run installer end-to-end on a scratch consumer project with claude-code + cursor selected; assert manifest lists all created paths, JSON keys, and gitignore lines that the installers actually wrote.
- **Depends on:** T16
- **Estimated time:** 5 minutes

---

### T18: `bin/cli.mjs` — backup-before-replace for codex + agents marketplace.json

- **Files:** `bin/cli.mjs`, `scripts/tests/plugin-self-update/installer-backup.test.mjs`
- **Changes:**
  - Before the `writeFileSync(join(codexDir, "hooks.json"), …)` call: if the target already exists with non-empty content, copy it to `<consumerRoot>/.symbiopowers/backups/.codex-hooks.json.before` first; record the pair in `manifest.filesReplaced`.
  - Same for `.agents/plugins/marketplace.json`.
  - Add gitignore entry `.symbiopowers/backups/` to the gitignore block written by `updateGitignore()`.
- **Tests:** TDD — pre-seed `.codex/hooks.json` with custom content; install; assert backup file exists with original content; assert manifest records the pair.
- **Depends on:** T17
- **Estimated time:** 4 minutes

---

### T19: `bin/cli.mjs` — gitignore preflight + Gemini auto-update + gitignore block

- **Files:** `bin/cli.mjs`, `scripts/tests/plugin-self-update/installer-manifest.test.mjs`
- **Changes:**
  - Before `writeVersionMarker`, run `git -C <consumerRoot> check-ignore .symbiopowers/version.json`. If it returns 0 (i.e., file WOULD BE ignored), print remediation and exit 1.
  - In Gemini installer, change `gemini extensions install "${REPO_URL}"` → `gemini extensions install "${REPO_URL}" --auto-update --consent`. Record `geminiExtension: true` in manifest.
  - `updateGitignore()` still adds `plugins/symbiopowers/` and `.claude/settings.local.json`; add `.symbiopowers/backups/`. Do NOT add `.symbiopowers/`.
- **Tests:** TDD — pre-seed consumer `.gitignore` with `.symbiopowers/`; run installer; assert exit 1 with remediation. Also assert the Gemini install call line includes `--auto-update --consent`.
- **Depends on:** T18
- **Estimated time:** 4 minutes

---

### T20: `bin/cli.mjs` — `uninstall` command dispatch + summary prompt

- **Files:** `bin/cli.mjs`, `scripts/tests/plugin-self-update/uninstall.test.mjs`
- **Changes:**
  - Add `if (command === "uninstall") { await uninstall(); process.exit(0); }` near the top of `main()`.
  - Implement `async function uninstall()` that reads `.symbiopowers/installed-files.json`; if missing, prints message and exits 1.
  - Present a summary table: files to delete, dirs to delete recursively, JSON keys to remove, backups to restore, Gemini ext to uninstall.
  - `confirm({ message: "Proceed?" })` — abort on no.
- **Tests:** TDD — no manifest present → exit 1 with message; with manifest, confirm shows all entries (stub confirm to return true).
- **Depends on:** T19
- **Estimated time:** 3 minutes

---

### T21: `uninstall` — perform removal (files, dirs, JSON keys)

- **Files:** `bin/cli.mjs`, `scripts/tests/plugin-self-update/uninstall.test.mjs`
- **Changes:**
  - For each `filesCreated`: `fs.rmSync(path, { recursive: true, force: true })` skipping `.symbiopowers/version.json` and the manifest (handled last).
  - For each `jsonKeysWritten`: read, delete the dotted-path key, rewrite. If file becomes `{}`, delete it.
  - For each `filesReplaced`: if `backupPath` exists, move it back over the target; else `fs.rmSync(target)`.
- **Tests:** TDD — install into a scratch project; run uninstall; assert every entry from `filesCreated/jsonKeysWritten/filesReplaced` is handled correctly.
- **Depends on:** T20
- **Estimated time:** 5 minutes

---

### T22: `uninstall` — Gemini + gitignore block + final cleanup

- **Files:** `bin/cli.mjs`, `scripts/tests/plugin-self-update/uninstall.test.mjs`
- **Changes:**
  - If `geminiExtension: true`: `execSync("gemini extensions uninstall symbiopowers", { stdio: "ignore" })` — swallow errors.
  - Remove the gitignore block by locating the `marker` line and removing it plus exactly the recorded `lines` immediately following. **Defensive check**: before removing, verify each of the N recorded lines immediately following the marker matches the recorded content byte-for-byte. If any mismatch (user inserted/edited a line inside the block), ABORT block removal and print "Gitignore block modified since install; skipping removal. Remove manually." Leave the file otherwise untouched. If the marker itself is missing, skip (user edited).
  - Finally `rm .symbiopowers/version.json`, `rm .symbiopowers/installed-files.json`, `rmdir .symbiopowers/` if empty.
  - Print: "symbiopowers uninstalled. Docs, CLAUDE.md, and AGENTS.md were not touched."
- **Tests:** TDD — pre-seed a `.gitignore` that has the symbiopowers block + unrelated user entries; assert the user entries survive untouched.
- **Depends on:** T21
- **Estimated time:** 4 minutes

---

### T23: Integration — round-trip install → uninstall (AC8 + AC9)

- **Files:** `bin/cli.mjs`, `scripts/tests/plugin-self-update/round-trip.test.mjs`
- **Changes:**
  - **Installer guard** (small code change to `bin/cli.mjs`): wrap the `runProjectInit(selected)` call at `bin/cli.mjs:432` in `if (!process.env.SYMBIO_SKIP_PROJECT_INIT) { runProjectInit(selected); }`. Without this, the round-trip test below would spawn an LLM CLI (`claude` / `cursor-agent` / etc.), which either fails in CI or writes `docs/` that pollutes the AC8 diff. Also wrap the automatic `git commit` in a similar guard (`if (!process.env.SYMBIO_SKIP_COMMIT)`) so the test can inspect the pre-commit working tree.
  - Two tests:
    - **AC8**: empty scratch project → install (claude-code + cursor selected, with `SYMBIO_SKIP_PROJECT_INIT=1 SYMBIO_SKIP_COMMIT=1`) → uninstall → `git status` diff should show only the initial commit's state; no symbiopowers residue.
    - **AC9**: scratch project pre-seeded with custom `.codex/hooks.json` → install (codex selected, same env guards) → uninstall → assert the custom `.codex/hooks.json` content is byte-identical to the pre-seeded content (backup restoration).
- **Tests:** the tasks above are themselves tests; run them against the previous tasks' implementation.
- **Depends on:** T22
- **Estimated time:** 5 minutes

---

### T24: AC10 — static no-LLM-spawn test

- **Files:** `scripts/tests/plugin-self-update/no-llm-spawn.test.mjs`
- **Changes:** Read `hooks/check-update.mjs` and every file under `hooks/lib/`. Assert the source contains no invocation of `spawn` / `exec` / `execFile` / `execSync` whose first argument is `claude`, `cursor-agent`, `codex`, or `gemini`.
  - **Scope note:** this test is explicitly scoped to `hooks/check-update.mjs` and `hooks/lib/**`. `bin/cli.mjs` is **deliberately excluded** because `runProjectInit` legitimately spawns these CLIs — that's part of the installer's contract, not the hot path.
  - **Regex construction:** build the pattern via `new RegExp(...)` (not as a literal) to avoid backtick escaping confusion:
    ```js
    const re = new RegExp(
      `(spawn|exec|execFile|execSync)\\s*\\(\\s*[\"'\`](claude|cursor-agent|codex|gemini)\\b`
    );
    ```
    Fail the test if any source file matches.
- **Tests:** the task itself is the test; implementation is a passing assertion.
- **Depends on:** T23
- **Estimated time:** 2 minutes

---

### T25: Docs + upstream gitignore + single version bump

- **Files:** `.gitignore` (plugin repo), `README.md`, `CLAUDE.md`, `package.json`
- **Changes:**
  - `.gitignore` (plugin repo root): append `/.state/` on its own line.
  - `README.md`: add a short section "Auto-update" describing the weekly check + `chore/symbiopowers-update` PR behaviour in consumer projects; add "Uninstall" section documenting `npx symbiopowers uninstall`; note Gemini CLI ≥ 0.37 prerequisite.
  - `CLAUDE.md`: under Git workflow, add a bullet: "Exception: the `chore/symbiopowers-update` PR opened by the plugin's self-update hook is created as **ready-for-review** (not draft), because it represents a completed upstream release, not in-progress work."
  - `package.json`: **single bump** for the whole PR — `1.11.2` → `1.12.0` (minor, new feature). Per `feedback_versioning.md`: one bump per PR, performed immediately before marking the PR ready-for-review. Intermediate task commits (T1–T24) do NOT bump.
  - Note: `1.11.2` (current branch state) was set by the spec commit that opened this PR — pragmatically accepted as the "work-in-progress" version; the `1.12.0` bump at T25 is the canonical feature-complete bump.
- **Tests:** `grep` assertions in a single test file check the presence of the required strings in README.md and CLAUDE.md.
- **Depends on:** T24
- **Estimated time:** 4 minutes

---

### T26: Final acceptance sweep + `verification-before-completion`

- **Files:** (none)
- **Changes:** Transition to `skills/verification-before-completion`. Walk the spec's 12 acceptance criteria and confirm each is covered by a passing test. Any AC that cannot be verified in CI (e.g., AC12 — Windows compat) is documented as manual-verify in `docs/solutions/2026-04-20-plugin-self-update-windows.md`.
- **Tests:** run `npm --prefix scripts test` — all green.
- **Depends on:** T25
- **Estimated time:** 5 minutes (verification only, no code)

---

## Sanity check

- **Every file in the file structure appears in at least one task.** Verified ✓
- **Every acceptance criterion maps to at least one task.**
  - AC1 (cadence) → T12/T14
  - AC2 (happy path shape #1) → T12, T23
  - AC3 (shape #2) → T13
  - AC4 (symlink single update) → T5, T14
  - AC5 (marketplace cache) → T13
  - AC6 (preflight failures) → T7
  - AC7 (network back-off) → T14
  - AC8 (round-trip install→uninstall) → T23
  - AC9 (uninstall with shared file) → T23
  - AC10 (no LLM spawn) → T24
  - AC11 (concurrency) → T14
  - AC12 (Windows) → documented manual in T26
- **No circular dependencies** — the DAG is linear T0 → T1–T6 → T7–T11 → T12–T14 → T15 → T16–T19 → T20–T22 → T23 → T24 → T25 → T26.
- **Could a developer unfamiliar with the codebase follow this plan with only the spec as context?** Yes — every task names its files, its test file, and its dependencies. Helper files (`make-scratch-repo.mjs`, `gh-mock.mjs`) are introduced at first-use (T7 and T11) with enough detail to implement.
