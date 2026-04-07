---
title: "Environments"
status: draft
last_verified: null
related:
  - tech-stack/infrastructure.md
  - operations/deployment.md
---

# Environments

## Environment Matrix

<!-- TODO: Fill in differences between environments -->

| Aspect | Development | Staging | Production |
|--------|-------------|---------|------------|
| URL | <!-- TODO --> | <!-- TODO --> | <!-- TODO --> |
| Database | <!-- TODO: e.g. local Docker --> | <!-- TODO --> | <!-- TODO --> |
| Auth provider | <!-- TODO --> | <!-- TODO --> | <!-- TODO --> |
| Email sending | <!-- TODO: e.g. trapped locally --> | <!-- TODO --> | <!-- TODO --> |
| 3rd party APIs | <!-- TODO: e.g. sandbox --> | <!-- TODO --> | <!-- TODO: live --> |

## Feature Flags

<!-- TODO: Describe feature flag system -->

- Tool: <!-- TODO: e.g. LaunchDarkly, Unleash, env vars -->
- Flag naming: <!-- TODO: e.g. ENABLE_NEW_CHECKOUT -->
- Default state: <!-- TODO: e.g. off in prod, on in dev -->

## Secrets Management

<!-- TODO: Describe how secrets are stored and accessed -->

- Tool: <!-- TODO: e.g. AWS Secrets Manager, Vault, .env files -->
- Local development: <!-- TODO: e.g. .env.local (git-ignored) -->
- CI/CD: <!-- TODO: e.g. GitHub Secrets -->
- Production: <!-- TODO: e.g. injected as env vars by K8s --> |

## Environment Variable Naming

<!-- TODO: Define env var conventions -->

- Prefix: <!-- TODO: e.g. APP_, NEXT_PUBLIC_ -->
- Format: <!-- TODO: e.g. UPPER_SNAKE_CASE -->
- Required vars documented in: <!-- TODO: e.g. .env.example -->
