---
title: "System Context (C4 Level 1)"
status: draft
last_verified: null
related:
  - architecture/containers.md
---

# System Context

<!-- TODO: Replace placeholder name and purpose with actual system details -->

## System

| Field   | Value |
|---------|-------|
| Name    | <!-- TODO: system name --> |
| Purpose | <!-- TODO: one-sentence purpose --> |

## Users and Actors

<!-- TODO: List each actor that interacts with the system -->

| Actor | Role | Interaction |
|-------|------|-------------|
| <!-- TODO --> | <!-- TODO --> | <!-- TODO --> |

## External Systems

<!-- TODO: List every system this project talks to -->

| System | Purpose | Protocol | Owner |
|--------|---------|----------|-------|
| <!-- TODO --> | <!-- TODO --> | <!-- TODO --> | <!-- TODO --> |

## System Boundary Diagram

<!-- TODO: Replace with actual C4 context diagram -->

```mermaid
C4Context
    title System Context Diagram

    Person(user, "User", "Primary user of the system")

    System(system, "System Name", "One-line description")

    System_Ext(ext1, "External System", "Description")

    Rel(user, system, "Uses")
    Rel(system, ext1, "Sends data to")
```
