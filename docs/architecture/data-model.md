---
title: "Data Model"
status: draft
last_verified: null
related:
  - architecture/containers.md
  - tech-stack/databases.md
---

# Data Model

Core entities, their relationships, and invariants.

## Entities

<!-- TODO: Add one section per core entity -->

### Entity Name

<!-- TODO: Copy this block for each entity -->

| Field | Type | Constraints | Notes |
|-------|------|-------------|-------|
| id | <!-- TODO --> | PK | <!-- TODO --> |
| <!-- TODO --> | <!-- TODO --> | <!-- TODO --> | <!-- TODO --> |

**Invariants:**
- <!-- TODO: e.g. "email must be unique per tenant" -->

## Relationships

<!-- TODO: Describe how entities relate -->

| From | To | Type | Notes |
|------|----|------|-------|
| <!-- TODO --> | <!-- TODO --> | <!-- TODO: 1:N, N:M, 1:1 --> | <!-- TODO --> |

## ER Diagram

<!-- TODO: Replace with actual ER diagram -->

```mermaid
erDiagram
    USER {
        uuid id PK
        string email
        string name
        timestamp created_at
    }

    ORGANIZATION {
        uuid id PK
        string name
    }

    USER ||--o{ ORGANIZATION : "belongs to"
```
