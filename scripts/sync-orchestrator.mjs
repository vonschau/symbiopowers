import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";

export function loadManifest(repoRoot) {
  const raw = readFileSync(join(repoRoot, "orchestrator-manifest.yaml"), "utf8");
  return yaml.load(raw);
}

export function assertAgentPaths(repoRoot, manifest) {
  const missing = [];
  for (const p of manifest.agents?.gates ?? []) {
    const abs = join(repoRoot, p);
    if (!existsSync(abs)) missing.push(p);
  }
  for (const p of manifest.agents?.pillars ?? []) {
    const abs = join(repoRoot, p);
    if (!existsSync(abs)) missing.push(p);
  }
  if (missing.length) {
    throw new Error(`Missing agent files: ${missing.join(", ")}`);
  }
}

export function writePlatformManifests(repoRoot, manifest) {
  for (const out of manifest.sync?.outputs ?? []) {
    const dir = join(repoRoot, out);
    mkdirSync(dir, { recursive: true });
    const report = {
      generated_at: new Date().toISOString(),
      profile: manifest.profile,
      gates: manifest.agents?.gates ?? [],
      pillars: manifest.agents?.pillars ?? [],
    };
    writeFileSync(join(dir, "orchestrator-sync-report.json"), JSON.stringify(report, null, 2));
  }
}

export function runSync(repoRoot) {
  const manifest = loadManifest(repoRoot);
  assertAgentPaths(repoRoot, manifest);
  writePlatformManifests(repoRoot, manifest);
}

const invokedAsCli =
  process.argv[1] && process.argv[1].endsWith("sync-orchestrator.mjs");

if (invokedAsCli) {
  const here = dirname(fileURLToPath(import.meta.url));
  const repoRoot = process.argv[2] || join(here, "..");
  runSync(repoRoot);
  console.log("sync complete");
}
