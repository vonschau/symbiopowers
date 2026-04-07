---
title: "Code Review"
status: draft
last_verified: null
related:
  - conventions/git.md
  - conventions/coding-standards.md
---

# Code Review

## Blocker vs Nice-to-Have

### Blockers (must fix before merge)

<!-- TODO: Define what counts as a blocker -->

- Security vulnerabilities
- Data loss risk
- Broken tests
- Missing error handling on critical paths
- <!-- TODO: add project-specific blockers -->

### Nice-to-Have (suggestions, not required)

- Minor naming improvements
- Alternative approaches that are roughly equivalent
- Style preferences not covered by linter
- <!-- TODO: add more -->

## Turnaround Expectations

<!-- TODO: Set expectations -->

| Priority | Expected response time |
|----------|----------------------|
| Normal | <!-- TODO: e.g. within 1 business day --> |
| Urgent | <!-- TODO: e.g. within 4 hours --> |
| Draft PR | <!-- TODO: e.g. no review needed until marked ready --> |

## Review Checklist

<!-- TODO: Customize this checklist -->

- [ ] Code compiles and tests pass
- [ ] New code has tests
- [ ] Error cases are handled
- [ ] No secrets or credentials in code
- [ ] Database migrations are reversible
- [ ] API changes are backward compatible
- [ ] Documentation updated if behavior changed
