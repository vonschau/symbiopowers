---
title: "Infrastructure"
status: draft
last_verified: null
related:
  - operations/deployment.md
  - operations/environments.md
---

# Infrastructure

## Containerization

| Field | Value |
|-------|-------|
| Runtime | <!-- TODO: e.g. Docker 24 --> |
| Compose | <!-- TODO: e.g. Docker Compose v2 --> |
| Dockerfile location | <!-- TODO: e.g. Dockerfile, docker/ --> |
| Base image | <!-- TODO: e.g. node:20-alpine --> |

## Orchestration

<!-- TODO: Remove section if not applicable -->

| Field | Value |
|-------|-------|
| Tool | <!-- TODO: e.g. Kubernetes, ECS, none --> |
| Config location | <!-- TODO: e.g. k8s/, terraform/ --> |
| Namespace strategy | <!-- TODO --> |

## Cloud Provider

| Field | Value |
|-------|-------|
| Provider | <!-- TODO: e.g. AWS, GCP, Vercel --> |
| Regions | <!-- TODO: e.g. eu-west-1 --> |
| IaC tool | <!-- TODO: e.g. Terraform, Pulumi, CDK, none --> |
| IaC location | <!-- TODO: e.g. infra/ --> |

## Resource Naming

<!-- TODO: Describe naming convention for cloud resources -->

- Pattern: <!-- TODO: e.g. {project}-{env}-{service}-{resource} -->
- Example: <!-- TODO: e.g. myapp-prod-api-lambda -->
