# Hooks semantics (cross-platform)

Map platform-specific hooks to these intents:

| Intent | When | Action |
|--------|------|--------|
| pre_write | Before editing secrets-prone files | Block if path matches `.env`, `*.pem`, known credential files |
| pre_commit | Before git commit | Run repo lint/test script if defined in package.json |
| post_implement | After task claims completion | Run validation-aggregator skill |

If a platform lacks hooks, enforce the same steps as a **mandatory checklist** in the active skill.
