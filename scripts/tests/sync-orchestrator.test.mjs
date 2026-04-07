import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { runSync } from "../sync-orchestrator.mjs";

let repoRoot;

beforeEach(() => {
  repoRoot = mkdtempSync(join(tmpdir(), "symbio-sync-"));
  mkdirSync(join(repoRoot, "core", "agents", "gates"), { recursive: true });
  writeFileSync(
    join(repoRoot, "core", "agents", "gates", "adversarial-document-reviewer.md"),
    "# ok\n"
  );
  writeFileSync(
    join(repoRoot, "orchestrator-manifest.yaml"),
    `version: 1
profile: B
agents:
  gates:
    - core/agents/gates/adversarial-document-reviewer.md
  pillars: []
sync:
  outputs:
    - platforms/cursor
`
  );
});

afterEach(() => {
  rmSync(repoRoot, { recursive: true, force: true });
});

describe("runSync", () => {
  it("writes orchestrator-sync-report.json under each output", () => {
    runSync(repoRoot);
    const reportPath = join(repoRoot, "platforms", "cursor", "orchestrator-sync-report.json");
    const json = JSON.parse(readFileSync(reportPath, "utf8"));
    expect(json.profile).toBe("B");
    expect(json.gates.length).toBe(1);
  });
});
