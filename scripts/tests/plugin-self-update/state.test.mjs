import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
  existsSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  readStateJSON,
  writeStateJSONAtomic,
  acquireLock,
  releaseLock,
} from "../../../hooks/lib/state.mjs";

let dir;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "symbio-state-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("readStateJSON", () => {
  it("returns {} when file does not exist", () => {
    expect(readStateJSON(join(dir, "missing.json"))).toEqual({});
  });

  it("returns {} on invalid JSON rather than throwing", () => {
    const path = join(dir, "broken.json");
    writeFileSync(path, "not-json{{{");
    expect(readStateJSON(path)).toEqual({});
  });

  it("parses a valid JSON file", () => {
    const path = join(dir, "good.json");
    writeFileSync(path, JSON.stringify({ lastCheckedAt: "2026-04-20" }));
    expect(readStateJSON(path)).toEqual({ lastCheckedAt: "2026-04-20" });
  });
});

describe("writeStateJSONAtomic", () => {
  it("writes the final content and leaves no .tmp leftover", () => {
    const path = join(dir, "out.json");
    writeStateJSONAtomic(path, { foo: "bar" });
    expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({ foo: "bar" });
    expect(readdirSync(dir).filter((n) => n.endsWith(".tmp"))).toHaveLength(0);
  });

  it("overwrites an existing file atomically", () => {
    const path = join(dir, "out.json");
    writeStateJSONAtomic(path, { a: 1 });
    writeStateJSONAtomic(path, { a: 2 });
    expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({ a: 2 });
  });
});

describe("acquireLock / releaseLock", () => {
  it("acquires a fresh lock and then releases it", () => {
    const lock = join(dir, "check.lock");
    const fd = acquireLock(lock);
    expect(fd).not.toBeNull();
    expect(existsSync(lock)).toBe(true);
    releaseLock(fd, lock);
    expect(existsSync(lock)).toBe(false);
  });

  it("refuses to acquire when lock is already held", () => {
    const lock = join(dir, "check.lock");
    const fd1 = acquireLock(lock);
    expect(fd1).not.toBeNull();
    const fd2 = acquireLock(lock);
    expect(fd2).toBeNull();
    releaseLock(fd1, lock);
  });

  it("reclaims a stale lock older than 10 minutes", () => {
    const lock = join(dir, "check.lock");
    const ancient = new Date(Date.now() - 20 * 60_000).toISOString();
    writeFileSync(lock, JSON.stringify({ pid: 99999, startedAt: ancient }));
    const fd = acquireLock(lock);
    expect(fd).not.toBeNull();
    releaseLock(fd, lock);
  });

  it("stores pid and startedAt in the lock body", () => {
    const lock = join(dir, "check.lock");
    const fd = acquireLock(lock);
    const body = JSON.parse(readFileSync(lock, "utf8"));
    expect(body.pid).toBe(process.pid);
    expect(typeof body.startedAt).toBe("string");
    releaseLock(fd, lock);
  });
});
