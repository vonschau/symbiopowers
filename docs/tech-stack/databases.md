---
title: "Databases"
status: draft
last_verified: null
related:
  - architecture/data-model.md
  - operations/environments.md
---

# Databases

<!-- TODO: Add one section per database -->

## Database Name

<!-- TODO: Copy this block for each database -->

| Field | Value |
|-------|-------|
| Engine | <!-- TODO: e.g. PostgreSQL --> |
| Version | <!-- TODO: e.g. 16.2 --> |
| Hosted on | <!-- TODO: e.g. RDS, Supabase, local Docker --> |

### Schema Conventions

- Naming: <!-- TODO: e.g. snake_case tables and columns -->
- Timestamps: <!-- TODO: e.g. created_at / updated_at on every table -->
- Soft deletes: <!-- TODO: yes/no, column name -->

### Migration Approach

- Tool: <!-- TODO: e.g. Prisma Migrate, Flyway, Alembic -->
- Migration location: <!-- TODO: e.g. prisma/migrations/ -->
- Naming convention: <!-- TODO: e.g. YYYYMMDDHHMMSS_description -->

### Connection Patterns

- Pool size: <!-- TODO -->
- Connection string source: <!-- TODO: e.g. DATABASE_URL env var -->
- SSL required: <!-- TODO: yes/no per environment -->
