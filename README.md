# symbiopowers

**symbiopowers** is a multi-IDE enterprise orchestrator: shared skills, sync scripts, and platform adapters so teams can run the same agent workflows across **Cursor, Claude Code, Codex, and Gemini CLI** (and compatible environments).

## Documentation

- Design spec: [docs/superpowers/specs/2026-04-07-enterprise-orchestrator-plugin-design.md](docs/superpowers/specs/2026-04-07-enterprise-orchestrator-plugin-design.md)
- Implementation plan: [docs/superpowers/plans/2026-04-07-enterprise-orchestrator-plugin.md](docs/superpowers/plans/2026-04-07-enterprise-orchestrator-plugin.md)

## Sync (after Task 13)

Orchestrator content will be synced into a target repo with:

```bash
node scripts/sync-orchestrator.mjs <repo-root>
```

(Introduced in plan Task 13; not available until that task is complete.)

## License

See [LICENSE](LICENSE). Third-party attributions: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
