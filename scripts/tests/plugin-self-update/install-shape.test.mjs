import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  symlinkSync,
  rmSync,
  realpathSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir, homedir } from "node:os";
import { execSync } from "node:child_process";
import { detectShape } from "../../../hooks/lib/install-shape.mjs";

let root;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "symbio-shape-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** Create a synthetic consumer project with the given relative path to a
 * plugin clone; the plugin clone is a real git repo with package.json
 * naming it "symbiopowers". */
function makeConsumer(relPluginPath) {
  const consumerRoot = join(root, "consumer");
  mkdirSync(consumerRoot, { recursive: true });
  execSync(`git init -q -b main`, { cwd: consumerRoot });
  execSync(`git commit -q --allow-empty -m init`, {
    cwd: consumerRoot,
    env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" },
  });
  const pluginDir = join(consumerRoot, relPluginPath);
  mkdirSync(pluginDir, { recursive: true });
  execSync(`git init -q -b main`, { cwd: pluginDir });
  writeFileSync(join(pluginDir, "package.json"), JSON.stringify({ name: "symbiopowers", version: "1.11.1" }));
  return { consumerRoot, pluginDir };
}

describe("detectShape", () => {
  it("classifies <consumer>/plugins/symbiopowers as local-clone", () => {
    const { consumerRoot, pluginDir } = makeConsumer("plugins/symbiopowers");
    const result = detectShape(pluginDir);
    expect(result.kind).toBe("local-clone");
    expect(realpathSync(result.canonicalPluginRoot)).toBe(realpathSync(pluginDir));
    expect(realpathSync(result.consumerRoot)).toBe(realpathSync(consumerRoot));
  });

  it("classifies <consumer>/.cursor/plugins/symbiopowers (direct clone) as cursor-fallback-clone", () => {
    const { consumerRoot, pluginDir } = makeConsumer(".cursor/plugins/symbiopowers");
    const result = detectShape(pluginDir);
    expect(result.kind).toBe("cursor-fallback-clone");
    expect(realpathSync(result.consumerRoot)).toBe(realpathSync(consumerRoot));
  });

  it("resolves Cursor symlink into plugins/symbiopowers as local-clone (NOT cursor-fallback)", () => {
    const { consumerRoot, pluginDir } = makeConsumer("plugins/symbiopowers");
    // Create .cursor/plugins/symbiopowers -> ../../plugins/symbiopowers
    const cursorDir = join(consumerRoot, ".cursor", "plugins");
    mkdirSync(cursorDir, { recursive: true });
    const symlinkPath = join(cursorDir, "symbiopowers");
    symlinkSync("../../plugins/symbiopowers", symlinkPath);

    const result = detectShape(symlinkPath);
    expect(result.kind).toBe("local-clone");
    expect(realpathSync(result.canonicalPluginRoot)).toBe(realpathSync(pluginDir));
  });

  it("classifies paths under ~/.claude/plugins/cache/ as marketplace-cache", () => {
    // Build a synthetic cache path by faking homedir-relative structure under root.
    // detectShape must match the *canonical* path against a cache-style pattern.
    // We test with a path that literally contains the segment
    // ".claude/plugins/cache/" under the real user's homedir if available,
    // otherwise skip. To keep this deterministic without touching $HOME,
    // we build the structure in a tempdir and pass it with a HOME override
    // via the optional 2nd argument.
    const fakeHome = root;
    const cachePath = join(fakeHome, ".claude", "plugins", "cache", "symbiopowers-marketplace", "symbiopowers", "1.11.0");
    mkdirSync(cachePath, { recursive: true });
    writeFileSync(join(cachePath, "package.json"), JSON.stringify({ name: "symbiopowers" }));

    const result = detectShape(cachePath, { homeDir: fakeHome });
    expect(result.kind).toBe("marketplace-cache");
    expect(result.consumerRoot).toBeNull();
  });

  it("classifies an unrelated path as unknown", () => {
    const stray = join(root, "somewhere", "else");
    mkdirSync(stray, { recursive: true });
    writeFileSync(join(stray, "package.json"), JSON.stringify({ name: "symbiopowers" }));
    const result = detectShape(stray);
    expect(result.kind).toBe("unknown");
    expect(result.consumerRoot).toBeNull();
  });

  it("uses realpath on the input before any classification", () => {
    const { consumerRoot, pluginDir } = makeConsumer("plugins/symbiopowers");
    // Create a symlink into plugins/ from elsewhere and pass the symlink path.
    const symDir = join(root, "indirect");
    symlinkSync(pluginDir, symDir);
    const result = detectShape(symDir);
    expect(result.kind).toBe("local-clone");
    expect(realpathSync(result.canonicalPluginRoot)).toBe(realpathSync(pluginDir));
  });
});
