# Codex

## Plugin structure

Codex uses `.codex-plugin/plugin.json` — same format as Claude Code.

## Hooks

Codex uses the same hook event names as Claude Code (`SessionStart`, `UserPromptSubmit`, `PreToolUse`).
Hooks config goes in `.codex/hooks.json` at the repo level (not in the plugin).
Timeouts are in **seconds** (not milliseconds).

Pre-built hooks config: `hooks/hooks-codex.json`

## Installation

See main [README](../../README.md) for workspace and user-level install options.

## AGENTS.md

Codex reads `AGENTS.md` natively with the same precedence as Claude Code.
Our `AGENTS.md` symlinks to `CLAUDE.md` — works for both platforms.
