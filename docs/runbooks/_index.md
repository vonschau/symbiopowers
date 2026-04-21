# Runbooks

Step-by-step guides for common operations.

## Contents

- [Onboarding](onboarding.md) -- New developer setup: prerequisites, repo setup, first build, key contacts.
- [Debugging](debugging.md) -- Common issues, log locations, debug tools, and environment-specific tips.
- [Incident Response](incident-response.md) -- Severity levels, escalation paths, and postmortem process.
- [Triage hook rollback](triage-hook-rollback.md) -- `git revert` happy path + manual `git checkout v1.13.2 -- hooks/ settings.json` pin for rolling back the triage-hook-redesign feature.
- [Triage hook platform verification](triage-hook-platform-verification.md) -- Pre-release manual smoke-test across Claude Code, Cursor, Codex, Gemini for the session-start triage rule.
