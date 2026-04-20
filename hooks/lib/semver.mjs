// Minimal semver comparison for stable releases only.
// Prerelease (foo-rc1) and build-metadata (foo+build.1) are intentionally
// rejected — symbiopowers self-update consumes only GitHub's `latest`
// endpoint, which filters prereleases.

function parse(v) {
  if (typeof v !== "string") {
    throw new Error(`semver: expected string, got ${typeof v}`);
  }
  const stripped = v.startsWith("v") ? v.slice(1) : v;
  if (stripped.includes("-")) {
    throw new Error(`semver: prerelease versions are not supported: "${v}"`);
  }
  if (stripped.includes("+")) {
    throw new Error(`semver: build metadata is not supported: "${v}"`);
  }
  const parts = stripped.split(".");
  if (parts.length !== 3) {
    throw new Error(`semver: expected 3 segments (major.minor.patch), got "${v}"`);
  }
  const [major, minor, patch] = parts.map((p) => {
    if (!/^\d+$/.test(p)) {
      throw new Error(`semver: non-numeric segment in "${v}"`);
    }
    return Number(p);
  });
  return { major, minor, patch };
}

export function compare(a, b) {
  const pa = parse(a);
  const pb = parse(b);
  for (const key of ["major", "minor", "patch"]) {
    if (pa[key] < pb[key]) return -1;
    if (pa[key] > pb[key]) return 1;
  }
  return 0;
}
