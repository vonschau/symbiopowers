---
title: "API Design"
status: draft
last_verified: null
related:
  - architecture/containers.md
  - conventions/coding-standards.md
---

# API Design

## Style

<!-- TODO: Pick one or describe the mix -->

- [ ] REST
- [ ] GraphQL
- [ ] tRPC
- [ ] gRPC

## Versioning

<!-- TODO: Describe API versioning strategy -->

- Strategy: <!-- TODO: e.g. URL path (/v1/), header, none -->
- Current version: <!-- TODO -->

## Error Response Format

<!-- TODO: Define the standard error shape -->

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable message",
    "details": []
  }
}
```

## Pagination

<!-- TODO: Describe pagination approach -->

- Style: <!-- TODO: e.g. cursor-based, offset-based -->
- Default page size: <!-- TODO -->
- Max page size: <!-- TODO -->

## Authentication Headers

<!-- TODO: Describe how API auth works -->

- Header: <!-- TODO: e.g. Authorization: Bearer <token> -->
- API key header: <!-- TODO: e.g. X-API-Key, if applicable -->

## Common Patterns

### Filtering

<!-- TODO: Describe query parameter conventions for filtering -->

### Sorting

<!-- TODO: Describe sorting parameter format -->

### Bulk Operations

<!-- TODO: Describe how batch/bulk endpoints work, if applicable -->
