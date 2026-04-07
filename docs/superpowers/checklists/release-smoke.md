# Release smoke checklist

- [ ] `npm test` in `scripts/` passes
- [ ] `node scripts/sync-orchestrator.mjs` passes against repo root
- [ ] All agent paths in manifest exist on disk
- [ ] `vendor/SUPERPOWERS_VERSION` updated if upstream refreshed
