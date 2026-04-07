---
title: "Containers (C4 Level 2)"
status: draft
last_verified: null
related:
  - architecture/context.md
  - architecture/components/_index.md
---

# Containers

Runtime units that make up the system.

## Container Overview

<!-- TODO: Add one row per deployable unit -->

| Container | Technology | Purpose | Port / URL |
|-----------|-----------|---------|------------|
| <!-- TODO: e.g. Frontend --> | <!-- TODO: e.g. Next.js 14 --> | <!-- TODO --> | <!-- TODO --> |
| <!-- TODO: e.g. API --> | <!-- TODO: e.g. Node.js / Express --> | <!-- TODO --> | <!-- TODO --> |
| <!-- TODO: e.g. Database --> | <!-- TODO: e.g. PostgreSQL 16 --> | <!-- TODO --> | <!-- TODO --> |
| <!-- TODO: e.g. Queue --> | <!-- TODO: e.g. Redis / SQS --> | <!-- TODO --> | <!-- TODO --> |

## Communication Patterns

<!-- TODO: Describe how containers talk to each other -->

| From | To | Protocol | Auth | Notes |
|------|----|----------|------|-------|
| <!-- TODO --> | <!-- TODO --> | <!-- TODO --> | <!-- TODO --> | <!-- TODO --> |

## Container Diagram

<!-- TODO: Replace with actual diagram -->

```mermaid
C4Container
    title Container Diagram

    Person(user, "User")

    Container_Boundary(system, "System Name") {
        Container(frontend, "Frontend", "Tech", "Serves UI")
        Container(api, "API", "Tech", "Business logic")
        ContainerDb(db, "Database", "Tech", "Persistent storage")
    }

    Rel(user, frontend, "Uses", "HTTPS")
    Rel(frontend, api, "Calls", "HTTPS/JSON")
    Rel(api, db, "Reads/Writes", "TCP")
```
