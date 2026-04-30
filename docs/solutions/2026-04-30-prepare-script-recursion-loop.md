# `prepare` script recursion loop on `npx github:SYMBIO/symbiopowers install`

**Date:** 2026-04-30
**Affected versions:** 1.14.8 (introduced via #34)
**Fixed in:** 1.14.9

## Symptom

Every fresh `npx github:SYMBIO/symbiopowers install` ran by a consumer hung
indefinitely during npm's "git dep preparation" step. Interrupting it
produced:

```
npm error git dep preparation failed
npm error signal SIGINT
npm error > symbiopowers@1.14.8 prepare
npm error > node -e "...execSync('npx -y github:SYMBIO/symbiopowers install --non-interactive')..."
```

## Diagnosis

Three things, committed independently, combined into infinite recursion:

1. **The auto-bootstrap `prepare` script** (added in #28) is meant to be
   *injected by the installer into a consumer's* `package.json` so teammates
   get symbiopowers when they `npm install`. It guards on
   `.symbiopowers/installed-files.json` existing AND `plugins/symbiopowers/`
   being absent.
2. **In #34, `package.json` of the upstream symbiopowers repo itself was
   committed with that prepare script.** This happened because someone (or an
   agent) ran `symbiopowers install` inside the upstream repo for dogfooding,
   which made the installer write its own injection back into the source of
   truth.
3. **`.symbiopowers/installed-files.json` was tracked in the upstream repo**
   (committed since #32). `plugins/symbiopowers/` was — correctly —
   gitignored.

When `npx github:SYMBIO/symbiopowers install` runs, npm clones the repo to a
cache and runs `npm install` to prepare the git dep, which runs the prepare
script. Inside the cache:

- `.symbiopowers/installed-files.json` exists (committed) → first guard passes
- `plugins/symbiopowers/package.json` is missing (gitignored) → second guard passes
- The script spawns `npx -y github:SYMBIO/symbiopowers install --non-interactive`
- Which clones the repo again and recurses forever.

The same trap exists via the tracked `post-checkout` / `post-merge` git
hooks under `.symbiopowers/git-hooks/` — anyone with `core.hooksPath` set
locally to that dir would re-trigger the loop on `git checkout` / `git pull`.

## Fix

1. Removed `scripts.prepare` from upstream `package.json`.
2. Added `.symbiopowers/` to `.gitignore` and `git rm --cached` everything
   under it (`installed-files.json`, `version.json`, `git-hooks/`). Dogfooding
   artifacts must never live in the upstream repo.
3. Added a guard at the top of `installBootstrapHook` in
   [bin/lib/installer.mjs](../../bin/lib/installer.mjs): if the target's
   `package.json` has `name === "symbiopowers"`, skip the entire bootstrap
   write (no git-hooks dir, no `core.hooksPath`, no prepare injection, no
   `bootstrap.{mjs,cmd}`). Returns `mode: "skipped-self"`. This prevents the
   same dogfooding mistake from recurring.
4. Bumped to 1.14.9.

## Why the prepare script's own guard wasn't enough

The script checks `.symbiopowers/installed-files.json` and
`plugins/symbiopowers/`. Both tests live in the **cloned cache directory**,
not in any consumer project. By committing the manifest into the upstream
repo, condition (1) was satisfied inside every fresh clone — including npm's
internal cache — so the guard inverted from "this is a consumer that needs
bootstrapping" to "this clone always needs to recurse into itself".

The lesson generalizes: **a guard that depends on file presence in the
script's own working directory is fragile if that directory is *also* the
upstream repo**. The `pkg.name === "symbiopowers"` check is identity-based
and survives whatever combination of files happen to be in tree.

## Follow-ups

- Audit other "is this a consumer or the upstream?" surfaces for the same
  identity check pattern. Candidates: `bin/cli.mjs` install command,
  `bootstrap.mjs` shim, any future post-* hooks.
- Consider whether the upstream repo should ever be installable into itself
  at all. Today the installer happily writes `plugins/symbiopowers/` as a
  clone of itself — which is what the dogfooding scenario was reaching for.
  After this fix, that path returns `skipped-self` and writes nothing, which
  is the correct outcome.
- Consumer projects that ran `npm install` against 1.14.8 between release
  and now may have left the broken loop hanging. They self-recover once
  upstream is fixed (the `npx ... install --non-interactive` they spawn
  will now succeed), so no consumer-side migration is needed beyond bumping
  past 1.14.8.

## Process lesson — context-loader dispatch decision belongs in the agent

While running `finishing-a-development-branch` for this very fix, the main
agent skipped context-loader on the grounds that "this is a focused hotfix
and the relevant context is already in working memory from this session."
That was wrong, twice over:

1. The skill's Phase 0 said "(non-trivial prompts only) ... if the pack is
   marked `Trivial: yes`, proceed without KB context." That hedge let the
   caller pre-judge triviality before dispatching, which is exactly the
   wrong place to make that call. The dispatch round-trip is cheap; the
   triviality gate inside `agents/context-loader.md` (Step 1: ≤5 words +
   no action keyword, or pure acknowledgment, or pure meta-question) is
   already narrow and authoritative.
2. "I already have the relevant context in working memory" reverts to
   model-memory-as-source-of-truth, which is the antipattern the whole KB
   system is designed to replace. Even on a hotfix, the surrounding
   conventions (e.g. mandatory `gh release create` post-merge, version-bump
   discipline) and runbooks live in `docs/` and matter for closeout.

Fixed in this PR by tightening the three skill texts that carried the
caller-side hedge:

- `skills/finishing-a-development-branch/SKILL.md`
- `skills/executing-plans/SKILL.md`
- `skills/requesting-code-review/SKILL.md`

Each now reads "Deep context (always)" and explicitly states that the
skip decision belongs to `context-loader` itself. (`brainstorming`,
`writing-plans`, and `debugging` already used unconditional language and
needed no edits.)

The general principle: **"is this trivial?" decisions belong in the
specialized component that has clear, narrow rules, not in the general
caller that can rationalize either answer.** Cross-references this
pattern with the identity-vs-file-presence lesson above — both are
instances of putting the decision in the right place.
