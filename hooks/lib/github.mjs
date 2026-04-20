// GitHub Releases API client for the self-update hook.
// Single endpoint: /repos/:owner/:repo/releases/latest (auto-filters prereleases).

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
