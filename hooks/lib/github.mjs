// GitHub Releases API client for the self-update hook.
// Single endpoint: /repos/:owner/:repo/releases/latest (auto-filters prereleases).

import { execFileSync } from "node:child_process";

const MAX_BODY_BYTES = 4 * 1024;

export async function fetchLatestRelease({
  owner,
  repo,
  fetchImpl = globalThis.fetch,
}) {
  const url = `https://api.github.com/repos/${owner}/${repo}/releases/latest`;
  let res;
  try {
    res = await fetchImpl(url, {
      headers: {
        "User-Agent": "symbiopowers-self-update",
        Accept: "application/vnd.github+json",
      },
    });
  } catch (err) {
    throw Object.assign(new Error(`network error fetching ${url}: ${err.message}`), {
      code: "NETWORK",
      cause: err,
    });
  }
  if (!res.ok) {
    throw Object.assign(new Error(`GitHub returned HTTP ${res.status} for ${url}`), {
      code: "HTTP",
      status: res.status,
    });
  }
  const json = await res.json();
  return {
    tag: json.tag_name,
    sha: json.target_commitish,
    bodyText: truncateBody(json.body ?? "", json.html_url ?? ""),
  };
}

function truncateBody(body, htmlUrl) {
  if (Buffer.byteLength(body, "utf8") <= MAX_BODY_BYTES) return body;
  // Truncate to a safe boundary below the cap, then append a link line.
  const sliced = body.slice(0, MAX_BODY_BYTES - 200);
  return `${sliced}\n… [truncated, full notes: ${htmlUrl}]`;
}

/**
 * Factory returning a Fetch-API-shaped function that delegates to the `gh`
 * CLI (`gh api <path>`). This is the production default because the
 * symbiopowers repo is private — anonymous api.github.com requests 404.
 * `gh` transparently uses whatever auth the user configured (`gh auth login`).
 *
 * The returned function accepts a full api.github.com URL so it stays
 * drop-in compatible with the existing `fetchImpl` contract in
 * fetchLatestRelease. Query strings are preserved; non-github URLs throw.
 *
 * @param {(cmd: string, args: string[]) => string} execImpl — injectable
 *        for tests. Default: execFileSync with gh on PATH, returning stdout
 *        as a utf8 string. ENOENT (gh missing) bubbles up and is mapped to
 *        a NETWORK error by fetchLatestRelease's catch block.
 */
export function createGhApiFetch(execImpl = defaultExec) {
  return async (url /* opts ignored */) => {
    const apiPath = toApiPath(url);
    let stdout;
    try {
      stdout = execImpl("gh", ["api", apiPath]);
    } catch (err) {
      // spawn-level errors (ENOENT etc.) re-throw so the caller treats
      // them as network-class errors. gh non-zero exits carry a status in
      // stderr we can surface as an HTTP error.
      if (err.code === "ENOENT") throw err;
      const status = parseHttpStatusFromStderr(err.stderr);
      return {
        ok: false,
        status: status ?? 500,
        async json() {
          return {};
        },
      };
    }
    return {
      ok: true,
      status: 200,
      async json() {
        return JSON.parse(stdout);
      },
    };
  };
}

function defaultExec(cmd, args) {
  return execFileSync(cmd, args, { stdio: ["ignore", "pipe", "pipe"] }).toString();
}

function toApiPath(url) {
  const prefix = /^https?:\/\/api\.github\.com\//;
  if (!prefix.test(url)) {
    throw Object.assign(new Error(`createGhApiFetch: only api.github.com URLs supported: ${url}`), {
      code: "BAD_URL",
    });
  }
  return url.replace(prefix, "");
}

function parseHttpStatusFromStderr(stderr) {
  if (!stderr) return null;
  const text = Buffer.isBuffer(stderr) ? stderr.toString() : String(stderr);
  const m = text.match(/HTTP (\d{3})/);
  return m ? Number(m[1]) : null;
}
