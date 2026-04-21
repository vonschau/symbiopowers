# Measurement discipline

Binding acceptance criteria must be **deterministic and network-free**. Any metric whose value depends on factors outside the PR's control (API latency, network RTT, model-side throughput, token-cache warmth, CI runner load) belongs in opt-in informational tests, **never** as a binding gate.

## Rule

| Metric type | Where it belongs |
|---|---|
| Byte size of a file or payload, number of lines, structural assertion, unit-test invariant | **Binding** AC |
| Wall-clock latency of a subprocess that hits an API or network | **Informational**, opt-in |
| Model output classification, `claude -p` behavior, anything that invokes an LLM | **Informational**, opt-in (extra: budget in $ per run) |
| CI runner timing, flakiness in general | **Informational**, watch but do not gate |

Opt-in gates use a repo convention: `SYMBIO_RUN_<TESTNAME>=1` env var, checked at the top of the `describe` block via `describe.skipIf(!enabled)(...)`. Default run of `npm --prefix scripts test` skips these tests entirely and finishes fast, free, and deterministic.

## Why

Two successive clusters (plugin self-update and triage hook redesign) shipped spec v1s with wall-time binding ACs. Both gate reviews pushed back, correctly:

- A wall-clock threshold on `claude -p` spawns at least one real API call — non-trivial $ cost per test run, and the median is dominated by API variance far more than by anything the PR changed.
- A 2 s faster-than-baseline threshold gives false fails on bad API days and false passes on cache-warm days. Binding on it wastes reviewer time and erodes trust in the test suite.

Byte-size and structural ACs have none of those problems. The hook output size (AC1 for triage hook) is deterministic, causal for context-load latency, and testable without any network call. That's the right shape for a binding gate.

## Patterns that match this rule

- `scripts/tests/triage-hook/hook-output.test.mjs` — asserts byte-size of the SessionStart hook output + no-`systemMessage` structural check. No network.
- `scripts/tests/triage-hook/classifier-fixture.test.mjs` — gated behind `SYMBIO_RUN_FIXTURE_TESTS=1`. Real `claude -p` calls only when opted in.
- `scripts/tests/triage-hook/wall-time-smoke.test.mjs` — gated behind `SYMBIO_RUN_WALLTIME_SMOKE=1`. Logs the delta; never fails the suite.
- `scripts/tests/plugin-self-update/check-update.test.mjs` — mocks `fetch` via injectable `fetchImpl`. No real GitHub API.

## Anti-patterns

- `expect(wallTimeMs).toBeLessThan(2500)` as a binding assertion in a test that runs in every CI invocation.
- "Tests that measure real API latency" with no opt-in gate.
- Disabled-in-CI-only tests that run in every `npm test` locally → each local run costs API calls.

## Related

- [`docs/solutions/2026-04-21-triage-hook-redesign-retrospective.md`](../solutions/2026-04-21-triage-hook-redesign-retrospective.md) — cluster where this rule was extracted.
- [`docs/solutions/2026-04-20-plugin-self-update-retrospective.md`](../solutions/2026-04-20-plugin-self-update-retrospective.md) — prior cluster where the same pattern appeared.
- [`docs/conventions/dependency-doctoring.md`](dependency-doctoring.md) — same retrospective-extracted-rule genre.
