---
title: "Incident Response"
status: draft
last_verified: null
related:
  - operations/monitoring.md
  - operations/deployment.md
---

# Incident Response

## Severity Levels

<!-- TODO: Define severity levels for your team -->

| Severity | Definition | Response Time | Examples |
|----------|-----------|---------------|----------|
| SEV1 - Critical | <!-- TODO: e.g. "Service fully down, data loss" --> | <!-- TODO: e.g. "15 min" --> | <!-- TODO --> |
| SEV2 - Major | <!-- TODO: e.g. "Degraded for many users" --> | <!-- TODO: e.g. "1 hour" --> | <!-- TODO --> |
| SEV3 - Minor | <!-- TODO: e.g. "Minor feature broken, workaround exists" --> | <!-- TODO: e.g. "Next business day" --> | <!-- TODO --> |

## Escalation Paths

<!-- TODO: Define who to contact -->

| Step | Action | Contact |
|------|--------|---------|
| 1 | Alert on-call engineer | <!-- TODO: e.g. PagerDuty rotation --> |
| 2 | If not resolved in 30 min | <!-- TODO: e.g. Escalate to team lead --> |
| 3 | If customer-facing > 1 hour | <!-- TODO: e.g. Notify engineering manager --> |

## Communication Channels

<!-- TODO: Where to communicate during incidents -->

| Channel | Purpose |
|---------|---------|
| <!-- TODO: e.g. #incidents Slack channel --> | Real-time coordination |
| <!-- TODO: e.g. Status page --> | Customer-facing updates |
| <!-- TODO: e.g. Email list --> | Stakeholder notifications |

## During an Incident

1. **Acknowledge** the alert.
2. **Assess** severity using the table above.
3. **Communicate** in the incident channel: what is happening, who is looking at it.
4. **Mitigate** -- prioritize restoring service over finding root cause.
5. **Resolve** and confirm service is restored.
6. **Schedule postmortem** within 48 hours for SEV1/SEV2.

## Postmortem Template

<!-- TODO: Link to postmortem template or include inline -->

Use the following structure:

- **Incident title and date**
- **Duration and severity**
- **Summary** (2-3 sentences)
- **Timeline** (timestamped events)
- **Root cause**
- **Impact** (users affected, data affected)
- **Action items** (with owners and due dates)
- **Lessons learned**
