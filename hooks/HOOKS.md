# Hooks semantics (cross-platform)

Map platform-specific hooks to these intents:

| Intent | When | Action |
|--------|------|--------|
| pre_write | Before editing secrets-prone files | Block if path matches `.env`, `*.pem`, known credential files |
| pre_commit | Before git commit | Run repo lint/test script if defined in package.json |
| post_edit | After any code file is modified | Dispatch context-keeper agent to check if docs/ needs updating |
| post_implement | After task claims completion | Run validation-aggregator skill |

## Hook weight: post_edit vs post_implement

- **post_edit** triggers the `context-keeper` agent — a **lightweight check** that scans changes and updates project documentation (`docs/`) if needed. Runs after every file edit. The agent decides what (if anything) to update, but the check itself always runs. Cost is low: read a few files, possibly append a line or two.
- **post_implement** triggers the `validation-aggregator` skill — a **heavy review** that runs linters, tests, and architecture checks. Runs only when a task claims completion.

The two hooks are complementary: `post_edit` keeps context fresh continuously, while `post_implement` validates correctness at task boundaries.

If a platform lacks hooks, enforce the same steps as a **mandatory checklist** in the active skill.
