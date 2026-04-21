# 2026-04-21 — Cursor plugin discovery path retrospective

**Status:** fixed in [PR #23](https://github.com/SYMBIO/symbiopowers/pull/23), released in v1.13.3.

## What happened

Since the Cursor-platform installer was first written (v1.0.x), it has created a symlink at `<project>/.cursor/plugins/symbiopowers → ../../plugins/symbiopowers`, on the assumption that this is Cursor's project-scoped plugin discovery path.

It is not. Cursor only scans two paths:

- `~/.cursor/plugins/local/` — user-level, documented for local dev ([docs](https://cursor.com/docs/plugins)).
- `~/.cursor/plugins/cache/` — marketplace cache.

A project-local `.cursor/plugins/` is not a documented discovery path, so every symbiopowers install on Cursor shipped a symlink that Cursor silently ignored. Users who installed via `npx symbiopowers install` and then opened Cursor saw no skills, no hooks, no agents — unless they happened to have a separate copy in `~/.cursor/plugins/cache/` from the marketplace.

User reported it on 2026-04-21 after noticing Cursor was loading the plugin from the marketplace cache but not from the project install.

## Why the wrong assumption slipped in

Cursor's plugin discovery has never been widely documented; the `<project>/.cursor/plugins/` convention was extrapolated from Claude Code's `.claude/plugins/` pattern without verification against the Cursor docs. Installer tests confirmed the symlink was *created* correctly but did not confirm Cursor actually *loaded* it.

This is the same failure mode as the April 2026 self-update retrospective: a distribution-channel claim shipped without evidence. That retrospective added the policy "**distribution-channel claims require evidence**" ([CLAUDE.md](../../CLAUDE.md)) — this incident is a second instance of the same class.

## Fix

[PR #23](https://github.com/SYMBIO/symbiopowers/pull/23):

- Installer creates the symlink at `~/.cursor/plugins/local/symbiopowers → <project>/plugins/symbiopowers`.
- `manifest.externalFilesCreated[]` tracks absolute paths outside the project so uninstall stays precise.
- Reinstall cleans up the legacy `<project>/.cursor/plugins/symbiopowers` entry.
- Self-update shape detection still resolves the new symlink to `plugins/symbiopowers` via `realpathSync`, so the `local-clone` shape classification is unchanged.

## Lessons

- **Don't cross-apply plugin conventions across platforms.** `.claude/plugins/` is not `.cursor/plugins/`. Each platform's discovery rules need their own verification.
- **Installer tests must verify the effect, not just the action.** "Symlink created at path X" is not the same as "target app loads plugin from path X". A smoke test that opens the target CLI and checks for a plugin-scoped skill would have caught this.
- The **distribution-channel-claims-require-evidence** policy from the April 20 retrospective applies here — same failure class, different channel.
