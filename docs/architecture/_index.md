# Architecture

System design documentation following the C4 model.

## Contents

- [Context](context.md) -- C4 Level 1: the system boundary, actors, and external dependencies.
- [Containers](containers.md) -- C4 Level 2: runtime units, technology choices, and communication patterns.
- [Components](components/_index.md) -- C4 Level 3: internal modules (auth, billing, etc.). Grows as the project evolves.
- [Crosscutting](crosscutting.md) -- Concerns that span all components: error handling, logging, caching, auth.
- [Data Model](data-model.md) -- Core entities, relationships, invariants, and ER diagram.
