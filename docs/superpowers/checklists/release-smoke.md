# Release smoke checklist

- [ ] `npm test` in `scripts/` passes
- [ ] `node scripts/sync-orchestrator.mjs` passes against repo root
- [ ] All agent paths in manifest exist on disk
- [ ] Plugin version bumped in all manifests (.claude-plugin, .cursor-plugin, marketplace.json)
