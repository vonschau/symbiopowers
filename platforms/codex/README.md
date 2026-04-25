# Codex

## Plugin structure

Codex uses `.codex-plugin/plugin.json` — same format as Claude Code.

## Hooks

Codex uses the same hook event names as Claude Code (`SessionStart`, `UserPromptSubmit`, `PreToolUse`).
Hooks config goes in `.codex/hooks.json` at the repo level (not in the plugin).
Timeouts are in **seconds** (not milliseconds).

Pre-built hooks config: `hooks/hooks-codex.json`

The pre-built config is for the standard project-local install at
`plugins/symbiopowers/`. It invokes `hooks/codex-run`, which derives the plugin
root from its own path and exports `CODEX_PLUGIN_ROOT` before dispatching to
`session-start` or `guard-baseline`. This keeps SessionStart JSON valid in both
Codex Desktop and Codex CLI even when Codex does not inject plugin env vars.

## Installation

See main [README](../../README.md) for workspace and user-level install options.
User-level installs need repo-level `.codex/hooks.json` commands that point at
the user-level `hooks/codex-run` path.

## AGENTS.md

Codex reads `AGENTS.md` natively with the same precedence as Claude Code.
Our `AGENTS.md` symlinks to `CLAUDE.md` — works for both platforms.
