---
title: "Debugging"
status: draft
last_verified: null
related:
  - operations/monitoring.md
  - operations/environments.md
---

# Debugging

## Common Issues

<!-- TODO: Add rows as issues are discovered -->

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| <!-- TODO: e.g. "App crashes on startup" --> | <!-- TODO: e.g. "Missing DATABASE_URL" --> | <!-- TODO: e.g. "Copy .env.example to .env.local" --> |
| <!-- TODO --> | <!-- TODO --> | <!-- TODO --> |

## Log Locations

<!-- TODO: Where to find logs -->

| Environment | Location |
|-------------|----------|
| Local development | <!-- TODO: e.g. stdout, docker compose logs --> |
| Staging | <!-- TODO: e.g. CloudWatch, Datadog --> |
| Production | <!-- TODO: e.g. CloudWatch log group /prod/api --> |

## Debug Tools

<!-- TODO: List tools and how to use them -->

- **Browser DevTools:** <!-- TODO: any project-specific extensions or setup -->
- **API debugging:** <!-- TODO: e.g. "Use REST Client extension with .http files in /requests" -->
- **Database inspection:** <!-- TODO: e.g. "pgAdmin at localhost:5050" -->
- **Network tracing:** <!-- TODO: e.g. "Enable debug logging with DEBUG=app:*" -->

## Environment-Specific Tips

### Local Development

<!-- TODO: Tips for debugging locally -->

- <!-- TODO: e.g. "Hot reload sometimes fails; restart with `npm run dev`" -->

### Staging

<!-- TODO: Tips for debugging in staging -->

- <!-- TODO: e.g. "SSH tunnel: `kubectl port-forward svc/api 3000:3000`" -->

### Production

<!-- TODO: Tips for production debugging (read-only!) -->

- <!-- TODO: e.g. "Never connect directly to prod DB; use read replica" -->
