---
title: "Monitoring"
status: draft
last_verified: null
related:
  - operations/deployment.md
  - operations/environments.md
---

# Monitoring

## Key Metrics

<!-- TODO: List metrics that matter -->

| Metric | Source | Alert Threshold |
|--------|--------|----------------|
| Request latency (p99) | <!-- TODO --> | <!-- TODO: e.g. > 500ms --> |
| Error rate (5xx) | <!-- TODO --> | <!-- TODO: e.g. > 1% --> |
| CPU usage | <!-- TODO --> | <!-- TODO: e.g. > 80% --> |
| Memory usage | <!-- TODO --> | <!-- TODO: e.g. > 85% --> |
| Queue depth | <!-- TODO --> | <!-- TODO: e.g. > 1000 --> |

## Dashboards

<!-- TODO: List dashboards and their URLs -->

| Dashboard | URL | What it shows |
|-----------|-----|---------------|
| <!-- TODO --> | <!-- TODO --> | <!-- TODO --> |

## Alerting Rules

<!-- TODO: Describe alerting setup -->

- Tool: <!-- TODO: e.g. PagerDuty, Opsgenie, Slack alerts -->
- On-call rotation: <!-- TODO: link or description -->
- Escalation: <!-- TODO: e.g. "If not acked in 15min, escalate to team lead" -->

## Healthcheck Endpoints

<!-- TODO: List healthcheck URLs -->

| Endpoint | What it checks | Expected response |
|----------|---------------|-------------------|
| <!-- TODO: e.g. /health --> | <!-- TODO: e.g. app is running --> | <!-- TODO: e.g. 200 OK --> |
| <!-- TODO: e.g. /health/ready --> | <!-- TODO: e.g. DB + cache connected --> | <!-- TODO: e.g. 200 with details --> |

## SLO Targets

<!-- TODO: Define service level objectives -->

| SLO | Target | Measurement window |
|-----|--------|--------------------|
| Availability | <!-- TODO: e.g. 99.9% --> | <!-- TODO: e.g. rolling 30 days --> |
| Latency (p95) | <!-- TODO: e.g. < 200ms --> | <!-- TODO --> |
| Error budget | <!-- TODO: e.g. 0.1% --> | <!-- TODO --> |
