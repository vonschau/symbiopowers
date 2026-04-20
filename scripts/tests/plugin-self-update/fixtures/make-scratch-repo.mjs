// Test fixture: build a synthetic consumer project + plugin clone + bare origin.
// Used by update-flow.test.mjs and downstream integration tests.

import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
  chmodSync,
  existsSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execSync } from "node:child_process";

const GIT_ENV = {
  GIT_AUTHOR_NAME: "test",
  GIT_AUTHOR_EMAIL: "test@local",
  GIT_COMMITTER_NAME: "test",
  GIT_COMMITTER_EMAIL: "test@local",
};

function gitRun(cwd, cmd) {
  return execSync(`git ${cmd}`, {
    cwd,
    env: { ...process.env, ...GIT_ENV },
    stdio: "pipe",
  });
}

/**
 * Creates: root/
 *   consumer/            — consumer project (git repo, on main, has an initial commit)
 *     plugins/symbiopowers/
 *                        — plugin clone (git repo pointing at upstream-plugin)
 *     .symbiopowers/version.json  — matches initial.pluginVersion
 *     orchestrator-manifest.yaml  — lists main as baseline
 *   origin.git/          — bare repo serving as consumer's `origin`
 *   upstream-plugin.git/ — bare repo serving as the plugin's `origin`
 *   upstream-plugin-work/
 *                        — a working copy used to seed tags on upstream-plugin.git
 *
 * Returns absolute paths for each piece and a teardown() that rmSyncs root.
 */
export function makeScratchRepo({ initial = { pluginVersion: "1.11.1" } } = {}) {
  const root = mkdtempSync(join(tmpdir(), "symbio-scratch-"));

  // 1. Bare origin for the consumer project.
  const consumerOrigin = join(root, "origin.git");
  mkdirSync(consumerOrigin);
  gitRun(consumerOrigin, "init --bare -q -b main");

  // 2. Upstream plugin repo (bare) + a working copy to seed tags.
  const pluginOrigin = join(root, "upstream-plugin.git");
  mkdirSync(pluginOrigin);
  gitRun(pluginOrigin, "init --bare -q -b main");

  const pluginWork = join(root, "upstream-plugin-work");
  mkdirSync(pluginWork);
  gitRun(pluginWork, "init -q -b main");
  writeFileSync(
    join(pluginWork, "package.json"),
    JSON.stringify({ name: "symbiopowers", version: initial.pluginVersion }, null, 2),
  );
  gitRun(pluginWork, "add .");
  gitRun(pluginWork, `commit -q -m "initial"`);
  gitRun(pluginWork, `tag v${initial.pluginVersion}`);
  gitRun(pluginWork, `remote add origin "${pluginOrigin}"`);
  gitRun(pluginWork, "push -q origin main --tags");

  // 3. Consumer project.
  const consumerRoot = join(root, "consumer");
  mkdirSync(consumerRoot);
  gitRun(consumerRoot, "init -q -b main");
  gitRun(consumerRoot, `remote add origin "${consumerOrigin}"`);
  writeFileSync(join(consumerRoot, "README.md"), "# consumer\n");
  writeFileSync(
    join(consumerRoot, "orchestrator-manifest.yaml"),
    "baselines:\n  - main\n",
  );
  mkdirSync(join(consumerRoot, ".symbiopowers"), { recursive: true });
  writeFileSync(
    join(consumerRoot, ".symbiopowers", "version.json"),
    JSON.stringify(
      {
        installedVersion: initial.pluginVersion,
        installedAt: new Date().toISOString(),
        sourceTag: `v${initial.pluginVersion}`,
        sourceSha: getHead(pluginWork),
      },
      null,
      2,
    ),
  );
  gitRun(consumerRoot, "add .");
  gitRun(consumerRoot, `commit -q -m "initial"`);
  gitRun(consumerRoot, "push -q -u origin main");

  // 4. Plugin clone inside consumer.
  const pluginClone = join(consumerRoot, "plugins", "symbiopowers");
  mkdirSync(join(consumerRoot, "plugins"), { recursive: true });
  execSync(`git clone -q "${pluginOrigin}" "${pluginClone}"`, { env: { ...process.env, ...GIT_ENV } });

  return {
    root,
    consumerRoot,
    consumerOrigin,
    pluginClone,
    pluginOrigin,
    pluginWork,
    gitEnv: GIT_ENV,
    teardown() {
      rmSync(root, { recursive: true, force: true });
    },
  };
}

function getHead(repo) {
  return execSync("git rev-parse HEAD", { cwd: repo, env: { ...process.env, ...GIT_ENV } })
    .toString()
    .trim();
}

/**
 * Publish a new tag on the upstream plugin (simulates a release).
 * Bumps package.json, commits, tags, pushes.
 */
export function publishUpstreamRelease(fixture, newVersion) {
  const { pluginWork, gitEnv } = fixture;
  const pkgPath = join(pluginWork, "package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  pkg.version = newVersion;
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2));
  execSync("git add . && git commit -q -m release", {
    cwd: pluginWork,
    env: { ...process.env, ...gitEnv },
  });
  execSync(`git tag v${newVersion}`, { cwd: pluginWork, env: { ...process.env, ...gitEnv } });
  execSync("git push -q origin main --tags", { cwd: pluginWork, env: { ...process.env, ...gitEnv } });
  return getHead(pluginWork);
}

/**
 * Write a minimal gh-mock script that records every invocation to a JSON file
 * and returns canned responses from a provided fixtures dir. Returns the
 * directory whose PATH prefix yields this gh.
 */
export function setupGhMock(root, responses = {}) {
  const binDir = join(root, "gh-mock-bin");
  mkdirSync(binDir, { recursive: true });
  const logFile = join(root, "gh-mock-log.json");
  const responsesFile = join(root, "gh-mock-responses.json");
  writeFileSync(responsesFile, JSON.stringify(responses));

  const script = `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
const logFile = ${JSON.stringify(logFile)};
const responsesFile = ${JSON.stringify(responsesFile)};

let log = [];
try { log = JSON.parse(fs.readFileSync(logFile, "utf8")); } catch {}
log.push({ args, when: new Date().toISOString() });
fs.writeFileSync(logFile, JSON.stringify(log, null, 2));

const responses = JSON.parse(fs.readFileSync(responsesFile, "utf8"));
const key = args.join(" ");
// Longest-prefix-match on keys.
const match = Object.keys(responses)
  .filter((k) => key.startsWith(k))
  .sort((a, b) => b.length - a.length)[0];
if (match) {
  const r = responses[match];
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  process.exit(r.exit ?? 0);
}
// Default: success, empty output.
process.exit(0);
`;
  const ghPath = join(binDir, "gh");
  writeFileSync(ghPath, script);
  chmodSync(ghPath, 0o755);
  return { binDir, logFile, responsesFile };
}

export function readGhLog(logFile) {
  if (!existsSync(logFile)) return [];
  return JSON.parse(readFileSync(logFile, "utf8"));
}
