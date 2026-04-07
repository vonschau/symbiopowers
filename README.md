# symbiopowers

**symbiopowers** is a multi-IDE enterprise orchestrator: shared skills, sync scripts, and platform adapters so teams can run the same agent workflows across **Cursor, Claude Code, Codex, and Gemini CLI** (and compatible environments).

## Documentation

- Design spec: [docs/superpowers/specs/2026-04-07-enterprise-orchestrator-plugin-design.md](docs/superpowers/specs/2026-04-07-enterprise-orchestrator-plugin-design.md)
- Implementation plan: [docs/superpowers/plans/2026-04-07-enterprise-orchestrator-plugin.md](docs/superpowers/plans/2026-04-07-enterprise-orchestrator-plugin.md)

## Quick start

1. `cd scripts && npm install`
2. From repo root: `node scripts/sync-orchestrator.mjs "$(pwd)"` (or from `scripts/`: `npm run sync`)
3. Point your IDE/agent at `AGENTS.md` and the skill paths in `orchestrator-manifest.yaml` (`core/skills`, `vendor/superpowers/skills`).

## Sync

Validates that all agent files from the manifest exist and writes `platforms/*/orchestrator-sync-report.json`.

## Tests

```bash
cd scripts && npm test
```

## License

See [LICENSE](LICENSE). Third-party attributions: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
