import { describe, it, expect } from "vitest";
import {
  fetchLatestRelease,
  createGhApiFetch,
} from "../../../hooks/lib/github.mjs";

function makeFetch(impl) {
  return impl;
}

describe("fetchLatestRelease", () => {
  it("parses tag, sha, and body from GitHub's response", async () => {
    const fetchImpl = makeFetch(async (url) => ({
      ok: true,
      status: 200,
      async json() {
        return {
          tag_name: "v1.12.0",
          target_commitish: "df42798eabc1234567890",
          body: "## 1.12.0\n\n- self-update support\n",
          html_url: "https://github.com/SYMBIO/symbiopowers/releases/tag/v1.12.0",
        };
      },
    }));
    const result = await fetchLatestRelease({
      owner: "SYMBIO",
      repo: "symbiopowers",
      fetchImpl,
    });
    expect(result.tag).toBe("v1.12.0");
    expect(result.sha).toBe("df42798eabc1234567890");
    expect(result.bodyText).toContain("self-update support");
  });

  it("rejects with code:HTTP on non-2xx", async () => {
    const fetchImpl = makeFetch(async () => ({ ok: false, status: 500, async json() { return {}; } }));
    await expect(
      fetchLatestRelease({ owner: "a", repo: "b", fetchImpl }),
    ).rejects.toMatchObject({ code: "HTTP" });
  });

  it("rejects with code:NETWORK when fetch throws", async () => {
    const fetchImpl = makeFetch(async () => {
      throw new Error("ENETUNREACH");
    });
    await expect(
      fetchLatestRelease({ owner: "a", repo: "b", fetchImpl }),
    ).rejects.toMatchObject({ code: "NETWORK" });
  });

  it("truncates release bodies larger than 4 KiB with a link", async () => {
    const longBody = "x".repeat(10_000);
    const fetchImpl = makeFetch(async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          tag_name: "v1.12.0",
          target_commitish: "sha",
          body: longBody,
          html_url: "https://example.com/release",
        };
      },
    }));
    const result = await fetchLatestRelease({ owner: "a", repo: "b", fetchImpl });
    expect(result.bodyText.length).toBeLessThanOrEqual(4 * 1024 + 200);
    expect(result.bodyText).toContain("[truncated");
    expect(result.bodyText).toContain("https://example.com/release");
  });

  it("builds the request URL correctly", async () => {
    let capturedUrl;
    const fetchImpl = makeFetch(async (url) => {
      capturedUrl = url;
      return {
        ok: true,
        status: 200,
        async json() {
          return { tag_name: "v1.0.0", target_commitish: "sha", body: "", html_url: "" };
        },
      };
    });
    await fetchLatestRelease({ owner: "SYMBIO", repo: "symbiopowers", fetchImpl });
    expect(capturedUrl).toBe("https://api.github.com/repos/SYMBIO/symbiopowers/releases/latest");
  });

  it("sends a User-Agent header", async () => {
    let capturedHeaders;
    const fetchImpl = makeFetch(async (_url, init) => {
      capturedHeaders = init?.headers ?? {};
      return {
        ok: true,
        status: 200,
        async json() {
          return { tag_name: "v1.0.0", target_commitish: "sha", body: "", html_url: "" };
        },
      };
    });
    await fetchLatestRelease({ owner: "a", repo: "b", fetchImpl });
    const ua = capturedHeaders["User-Agent"] || capturedHeaders["user-agent"];
    expect(ua).toMatch(/symbiopowers/i);
  });
});

describe("createGhApiFetch", () => {
  function makeExec(impl) {
    return impl;
  }

  it("transforms api.github.com URL into a gh api path", async () => {
    let capturedArgs;
    const execImpl = makeExec((cmd, args) => {
      capturedArgs = { cmd, args };
      return JSON.stringify({ tag_name: "v1.0.0" });
    });
    const ghFetch = createGhApiFetch(execImpl);
    await ghFetch("https://api.github.com/repos/SYMBIO/symbiopowers/releases/latest");
    expect(capturedArgs.cmd).toBe("gh");
    expect(capturedArgs.args).toEqual(["api", "repos/SYMBIO/symbiopowers/releases/latest"]);
  });

  it("returns a Response-like object whose json() yields the gh stdout as parsed JSON", async () => {
    const execImpl = makeExec(() => JSON.stringify({ tag_name: "v1.12.0", sha: "abc" }));
    const ghFetch = createGhApiFetch(execImpl);
    const res = await ghFetch("https://api.github.com/repos/a/b/releases/latest");
    expect(res.ok).toBe(true);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ tag_name: "v1.12.0", sha: "abc" });
  });

  it("returns ok:false with a parsed status when gh exits non-zero with an HTTP code in stderr", async () => {
    const execImpl = makeExec(() => {
      const err = new Error("exited 1");
      err.stderr = Buffer.from("gh: Not Found (HTTP 404)\n");
      throw err;
    });
    const ghFetch = createGhApiFetch(execImpl);
    const res = await ghFetch("https://api.github.com/repos/a/b/releases/latest");
    expect(res.ok).toBe(false);
    expect(res.status).toBe(404);
  });

  it("throws (for fetchLatestRelease to map to NETWORK) when gh is not installed", async () => {
    const execImpl = makeExec(() => {
      const err = new Error("spawn gh ENOENT");
      err.code = "ENOENT";
      throw err;
    });
    const ghFetch = createGhApiFetch(execImpl);
    await expect(ghFetch("https://api.github.com/repos/a/b/releases/latest")).rejects.toMatchObject({
      code: "ENOENT",
    });
  });

  it("composes with fetchLatestRelease to produce parsed tag/sha/body", async () => {
    const execImpl = makeExec(() =>
      JSON.stringify({
        tag_name: "v1.12.0",
        target_commitish: "deadbeef",
        body: "hi",
        html_url: "https://github.com/x/y/releases/tag/v1.12.0",
      }),
    );
    const fetchImpl = createGhApiFetch(execImpl);
    const result = await fetchLatestRelease({ owner: "x", repo: "y", fetchImpl });
    expect(result.tag).toBe("v1.12.0");
    expect(result.sha).toBe("deadbeef");
    expect(result.bodyText).toBe("hi");
  });
});
