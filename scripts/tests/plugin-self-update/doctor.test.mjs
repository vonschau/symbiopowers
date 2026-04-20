import { describe, it, expect } from "vitest";
import {
  checkTool,
  diagnoseEnvironment,
  REQUIRED_TOOLS,
  PLATFORM_TOOLS,
} from "../../../bin/lib/doctor.mjs";

function fakeWhich(availableSet) {
  return (cmd) => (availableSet.has(cmd) ? `/fake/bin/${cmd}` : null);
}

describe("REQUIRED_TOOLS and PLATFORM_TOOLS constants", () => {
  it("names git and gh as required", () => {
    const names = REQUIRED_TOOLS.map((t) => t.name);
    expect(names).toContain("git");
    expect(names).toContain("gh");
  });

  it("maps every platform key to a specific CLI name", () => {
    expect(PLATFORM_TOOLS["claude-code"]).toBe("claude");
    expect(PLATFORM_TOOLS["cursor"]).toBe("cursor-agent");
    expect(PLATFORM_TOOLS["codex"]).toBe("codex");
    expect(PLATFORM_TOOLS["gemini"]).toBe("gemini");
  });
});

describe("checkTool", () => {
  it("returns present:true with the resolved path when the tool is on PATH", () => {
    const result = checkTool("git", fakeWhich(new Set(["git"])));
    expect(result.present).toBe(true);
    expect(result.path).toBe("/fake/bin/git");
  });

  it("returns present:false with path:null when the tool is not on PATH", () => {
    const result = checkTool("gh", fakeWhich(new Set([])));
    expect(result.present).toBe(false);
    expect(result.path).toBeNull();
  });
});

describe("diagnoseEnvironment", () => {
  it("returns ok:true when all required tools are present", () => {
    const diag = diagnoseEnvironment(
      fakeWhich(new Set(["git", "gh", "claude", "cursor-agent", "codex", "gemini"])),
    );
    expect(diag.ok).toBe(true);
    expect(diag.missingRequired).toEqual([]);
  });

  it("returns ok:false and lists every missing required tool", () => {
    const diag = diagnoseEnvironment(fakeWhich(new Set(["git"]))); // missing gh
    expect(diag.ok).toBe(false);
    expect(diag.missingRequired.map((t) => t.name)).toContain("gh");
  });

  it("reports which optional platform CLIs are present or missing", () => {
    const diag = diagnoseEnvironment(
      fakeWhich(new Set(["git", "gh", "claude", "codex"])), // cursor-agent, gemini missing
    );
    expect(diag.platformTools["claude-code"].present).toBe(true);
    expect(diag.platformTools["cursor"].present).toBe(false);
    expect(diag.platformTools["codex"].present).toBe(true);
    expect(diag.platformTools["gemini"].present).toBe(false);
  });

  it("returns a helpful message per missing required tool", () => {
    const diag = diagnoseEnvironment(fakeWhich(new Set(["git"])));
    const ghEntry = diag.missingRequired.find((t) => t.name === "gh");
    expect(ghEntry.install).toMatch(/cli\.github\.com|brew|apt/i);
    expect(ghEntry.reason).toMatch(/auth|update|private/i);
  });
});
