# Claude Code

Option A: Point plugin install to this repo and merge manifests manually.

Option B: Copy `vendor/superpowers/.claude-plugin` metadata and add `extraSkills` paths to `core/skills` — concrete JSON keys must match Claude Code version in use; validate with `plugin doctor` if available.
