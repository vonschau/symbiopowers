import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  readdirSync,
  existsSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  queueNotification,
  consumeNotification,
} from "../../../hooks/lib/notify.mjs";

let dir;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "symbio-notify-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("queueNotification", () => {
  it("creates the notification file with the given message", () => {
    queueNotification(dir, "symbiopowers 1.11.1 → 1.12.0: PR #42 opened");
    const result = consumeNotification(dir);
    expect(result).toContain("PR #42 opened");
  });

  it("joins multiple queued messages with a separator", () => {
    queueNotification(dir, "first");
    queueNotification(dir, "second");
    const result = consumeNotification(dir);
    expect(result).toMatch(/first[\s\S]+second/);
  });
});

describe("consumeNotification", () => {
  it("returns null when no notification is queued", () => {
    expect(consumeNotification(dir)).toBeNull();
  });

  it("removes the notification after consuming", () => {
    queueNotification(dir, "hello");
    consumeNotification(dir);
    expect(existsSync(join(dir, "update-notification.txt"))).toBe(false);
    // No leftover consumed-* file either.
    expect(readdirSync(dir).filter((n) => n.startsWith("update-notification"))).toEqual([]);
  });

  it("reclaims a crashed .consumed-* file from a prior run", () => {
    // Simulate a crash between rename and unlink: a .consumed-* file exists.
    writeFileSync(join(dir, "update-notification.consumed-2026-04-01.txt"), "stale");
    const result = consumeNotification(dir);
    expect(result).toBe("stale");
    expect(readdirSync(dir)).toEqual([]);
  });

  it("prefers the live notification over a crashed one when both exist", () => {
    writeFileSync(join(dir, "update-notification.consumed-2026-04-01.txt"), "stale");
    queueNotification(dir, "fresh");
    const result = consumeNotification(dir);
    expect(result).toBe("fresh");
    // After: no .consumed files and no live file.
    expect(readdirSync(dir)).toEqual([]);
  });
});
