# Conventions

How we write code in this project.

## Contents

- [Coding Standards](coding-standards.md) -- Naming, imports, file structure, and common patterns.
- [Testing](testing.md) -- Framework, file naming, mocking strategy, and coverage requirements.
- [Git](git.md) -- Commit messages, branch naming, PR template, and merge strategy.
- [API Design](api-design.md) -- REST/GraphQL conventions, versioning, error format, and pagination.
- [Code Review](code-review.md) -- Blocker vs nice-to-have, turnaround expectations, and checklist.
- [Dependency Doctoring](dependency-doctoring.md) -- Rules for registering new runtime external-binary dependencies in `bin/lib/doctor.mjs` (required vs per-platform).
- [Measurement Discipline](measurement-discipline.md) -- Binding ACs must be deterministic and network-free; wall-clock and API-backed metrics are informational-only behind opt-in env vars.
