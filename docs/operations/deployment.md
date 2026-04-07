---
title: "Deployment"
status: draft
last_verified: null
related:
  - tech-stack/infrastructure.md
  - operations/environments.md
---

# Deployment

## Pipeline Stages

<!-- TODO: Describe CI/CD pipeline -->

| Stage | What happens | Duration |
|-------|-------------|----------|
| 1. Lint & Type Check | <!-- TODO --> | <!-- TODO --> |
| 2. Test | <!-- TODO --> | <!-- TODO --> |
| 3. Build | <!-- TODO --> | <!-- TODO --> |
| 4. Deploy to staging | <!-- TODO --> | <!-- TODO --> |
| 5. Deploy to production | <!-- TODO --> | <!-- TODO --> |

## Deploy Commands

<!-- TODO: List exact commands to deploy -->

```bash
# Deploy to staging
# TODO

# Deploy to production
# TODO
```

## Rollback Procedure

<!-- TODO: Step-by-step rollback instructions -->

1. <!-- TODO: e.g. "Revert the merge commit on main" -->
2. <!-- TODO: e.g. "Pipeline auto-deploys the revert" -->
3. <!-- TODO: e.g. "If DB migration involved, run: ..." -->

## Database Migration Order

<!-- TODO: Describe when and how migrations run relative to deploys -->

- Migrations run: <!-- TODO: e.g. before deploy, as init container, manually -->
- Backward compatible: <!-- TODO: required? -->
- Rollback migrations: <!-- TODO: supported? how? -->
