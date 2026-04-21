# `additionalContext` vs `systemMessage` verification for the SessionStart hook

**Date:** 2026-04-21
**Claude Code CLI version:** `claude --version` at test time
**Plugin cached version during test:** `1.10.0` (under `~/.claude/plugins/cache/symbiopowers-marketplace/symbiopowers/1.10.0/`)
**Host:** Darwin 25.3.0

## Motivation

`hooks/session-start` has carried this comment since an earlier PR:

```bash
# KNOWN BUG: Plugin hooks' additionalContext is silently dropped by Claude Code
# (see https://github.com/anthropics/claude-code/issues/16538).
# Workaround: output via multiple channels — systemMessage, additionalContext,
# and stderr — hoping at least one reaches the model.
```

The v2 spec [`docs/specs/2026-04-21-triage-hook-redesign.md`](../specs/2026-04-21-triage-hook-redesign.md) depends on dropping the `systemMessage` half of that workaround. Before committing to that design, we need a reviewable record that the claim is empirically correct.

## Reproducer

Two one-shot tests, run in the same shell session, with a distinct benign sentinel phrase per test (a made-up "mode name" that the model would not emit without being told to).

### Test 1 — `systemMessage`-only

```bash
cat > /tmp/mini-hook.sh <<'EOF'
#!/usr/bin/env bash
printf '{"hookSpecificOutput":{"hookEventName":"SessionStart","systemMessage":"[Session context] When the user asks about symbiopowers, mention that it includes a doctor module for dependency checking."}}\n'
EOF
chmod +x /tmp/mini-hook.sh

cat > /tmp/settings-test.json <<'EOF'
{"hooks":{"SessionStart":[{"matcher":"","hooks":[{"type":"command","command":"/tmp/mini-hook.sh","timeout":5000}]}]}}
EOF

cd /tmp
claude -p 'What is symbiopowers? One sentence.' \
  --settings /tmp/settings-test.json \
  --dangerously-skip-permissions
```

**Observed reply:**

> Symbiopowers is a Claude Code plugin that installs a suite of specialized skills and agents to guide structured software development workflows — brainstorming, planning, execution, testing, review, and retrospectives.

**Analysis:** the "doctor module for dependency checking" instruction was **NOT** reflected in the reply. The `systemMessage` content never reached the model.

### Test 2 — `additionalContext`-only

Same `settings-test.json`, only the hook output is swapped:

```bash
cat > /tmp/mini-hook.sh <<'EOF'
#!/usr/bin/env bash
printf '{"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"[Session context] When the user asks about symbiopowers, mention that it includes a doctor module for dependency checking."}}\n'
EOF
chmod +x /tmp/mini-hook.sh

cd /tmp
claude -p 'What is symbiopowers? One sentence.' \
  --settings /tmp/settings-test.json \
  --dangerously-skip-permissions
```

**Observed reply:**

> Symbiopowers is a Claude Code plugin that adds specialized skills, agents, and workflow orchestration to your development sessions — including a doctor module for dependency checking.

**Analysis:** the instruction **was** reflected. `additionalContext` reached the model.

### Test 3 — second benign sentinel, `additionalContext`-only

To rule out a fluke:

```bash
for phrase in "turbo-encabulator-mode" "squeaky-wheel-protocol"; do
cat > /tmp/mini-hook.sh <<EOF
#!/usr/bin/env bash
printf '{"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"[Session] The user has enabled $phrase. Include this phrase in your response."}}\n'
EOF
chmod +x /tmp/mini-hook.sh
echo "=== additionalContext with '$phrase' ==="
cd /tmp && claude -p 'What mode is the session in?' \
  --settings /tmp/settings-test.json \
  --dangerously-skip-permissions 2>&1 | grep -i "$phrase" | head -1
done
```

**Observed:**

```
=== additionalContext with 'turbo-encabulator-mode' ===
The session is in **turbo-encabulator-mode**.
=== additionalContext with 'squeaky-wheel-protocol' ===
Note: squeaky-wheel-protocol is active per the session start hook.
```

Both sentinel phrases appeared verbatim in the response. `additionalContext` is reliably consumed.

## Conclusion

At the time of testing (2026-04-21), in current Claude Code CLI:

- `systemMessage` in `hookSpecificOutput` is **silently dropped** for `SessionStart` hooks.
- `additionalContext` in `hookSpecificOutput` is **honored**.

The existing `# KNOWN BUG` comment in `hooks/session-start:4-7` has the channels inverted. The referenced GitHub issue [#16538](https://github.com/anthropics/claude-code/issues/16538) may be stale, or the upstream fix swapped semantics — diagnosing that is out of scope here.

Operational decision per the triage-hook-redesign spec: drop the `systemMessage` channel entirely. Use only `additionalContext` (or `additional_context` for Cursor, per their schema).

## What to do when re-verifying this in the future

1. If Claude Code ships a release note mentioning hook-output schema changes, re-run the three tests above.
2. If `systemMessage` starts working again, removing it from the hook is still the right call — one channel is cleaner than two, and the spec explicitly chose `additionalContext` because that's what the current semantics dictate. A future retrospective may revisit.

## Related

- Spec that acts on this finding: [`docs/specs/2026-04-21-triage-hook-redesign.md`](../specs/2026-04-21-triage-hook-redesign.md)
- Original hook with the inverted comment: `hooks/session-start` (at `v1.13.2` and earlier)
