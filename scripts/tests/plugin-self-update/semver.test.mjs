import { describe, it, expect } from "vitest";
import { compare } from "../../../hooks/lib/semver.mjs";

describe("compare", () => {
  it("returns -1 when left is smaller by patch", () => {
    expect(compare("1.11.1", "1.11.2")).toBe(-1);
  });

  it("returns 1 when left is greater by minor", () => {
    expect(compare("1.12.0", "1.11.99")).toBe(1);
  });

  it("returns 1 when left is greater by major across minor rollover", () => {
    expect(compare("2.0.0", "1.99.99")).toBe(1);
  });

  it("returns 0 when both sides equal", () => {
    expect(compare("1.11.1", "1.11.1")).toBe(0);
  });

  it("treats a leading v as equivalent to bare version", () => {
    expect(compare("v1.11.1", "1.11.1")).toBe(0);
    expect(compare("v1.11.2", "1.11.1")).toBe(1);
  });

  it("rejects prerelease versions", () => {
    expect(() => compare("1.11.1-rc1", "1.11.1")).toThrow(/prerelease/i);
  });

  it("rejects build metadata", () => {
    expect(() => compare("1.11.1+build.1", "1.11.1")).toThrow(/build/i);
  });

  it("rejects versions without three numeric segments", () => {
    expect(() => compare("1.11", "1.11.0")).toThrow();
    expect(() => compare("1.11.0.0", "1.11.0")).toThrow();
  });

  it("rejects non-numeric segments", () => {
    expect(() => compare("1.a.0", "1.0.0")).toThrow();
  });
});
