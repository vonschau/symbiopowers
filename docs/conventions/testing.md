---
title: "Testing"
status: draft
last_verified: null
related:
  - tech-stack/tooling.md
  - conventions/coding-standards.md
---

# Testing

## Framework

| Field | Value |
|-------|-------|
| Test runner | <!-- TODO: e.g. Vitest, Jest, pytest --> |
| Assertion library | <!-- TODO: e.g. built-in, Chai --> |
| E2E framework | <!-- TODO: e.g. Playwright, Cypress, none --> |

## File Naming

<!-- TODO: Pick one and document it -->

- Unit tests: <!-- TODO: e.g. *.test.ts next to source -->
- Integration tests: <!-- TODO: e.g. __tests__/*.integration.test.ts -->
- E2E tests: <!-- TODO: e.g. e2e/*.spec.ts -->

## Mocking Strategy

<!-- TODO: Describe how mocks are handled -->

- External services: <!-- TODO: e.g. MSW for HTTP, manual mocks for SDKs -->
- Database: <!-- TODO: e.g. test database, in-memory, mocked repository -->
- Time/dates: <!-- TODO: e.g. vi.useFakeTimers() -->

## Coverage Requirements

<!-- TODO: Define minimum coverage thresholds -->

| Metric | Minimum |
|--------|---------|
| Line coverage | <!-- TODO: e.g. 80% --> |
| Branch coverage | <!-- TODO: e.g. 70% --> |
| Critical paths | <!-- TODO: e.g. 100% --> |

## Test Data Patterns

<!-- TODO: Describe how test data is created -->

- Factories: <!-- TODO: e.g. using @faker-js/faker, factory functions in test/factories/ -->
- Fixtures: <!-- TODO: e.g. JSON files in test/fixtures/ -->
- Database seeding: <!-- TODO: e.g. seed script, beforeEach setup -->
