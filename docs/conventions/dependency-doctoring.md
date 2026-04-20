# Dependency doctoring

Any feature that introduces a new **runtime external-binary dependency** (git, gh, node, IDE-specific CLIs, etc.) MUST update `bin/lib/doctor.mjs` before it ships.

## Where to register a new dependency

| Nature of the binary | Register in | Effect at install time |
|---|---|---|
| Required for core functionality (install can't meaningfully succeed without it, or a post-install feature silently breaks) | `REQUIRED_TOOLS` | Installer aborts with structured remediation (install instructions for macOS / Linux / Windows + reason) when missing |
| Gates an optional path (e.g. one specific IDE platform) | `PLATFORM_TOOLS` or equivalent map | Corresponding selection is marked `disabled: "(install <cli> first)"` in the interactive checkbox so the user can't select it |

## Content requirements

For a `REQUIRED_TOOLS` entry, include:

- `name` — the binary as it appears on `PATH`
- `reason` — one sentence explaining *why* we refuse to install without it
- `install` — remediation block covering the three major OS families; for `gh`-class tools, include the post-install auth step (`gh auth login` etc.)

For `PLATFORM_TOOLS`, a single string mapping the platform key to its CLI binary name is sufficient. The installer wires it into the checkbox automatically.

## Why this is a hard rule

See [`docs/solutions/2026-04-20-plugin-self-update-retrospective.md`](../solutions/2026-04-20-plugin-self-update-retrospective.md). The plugin self-update feature shipped as `v1.12.0` without a doctor gate, which silently tolerated missing `gh` on fresh installs. Self-update then back-offed forever with no user-facing signal. `v1.13.0` retroactively added the doctor. The cost of the missing-from-day-one gate was one extra release + user-facing churn. We don't repeat that.

## Related

- [dependency-doctoring convention][this doc] (you are here)
- [`bin/lib/doctor.mjs`](../../bin/lib/doctor.mjs) — implementation
- [`bin/lib/installer.mjs`](../../bin/lib/installer.mjs) — where the doctor result is consumed
- [`docs/solutions/2026-04-20-plugin-self-update-retrospective.md`](../solutions/2026-04-20-plugin-self-update-retrospective.md) — incident context
