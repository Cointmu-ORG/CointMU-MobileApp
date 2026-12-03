const VERSION_CORE = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/;

function parseVersion(version: string): readonly number[] | null {
  const match = VERSION_CORE.exec(version);
  return match ? match.slice(1).map(Number) : null;
}

/** True for `MAJOR.MINOR.PATCH`, optionally with a `-suffix` (prerelease or codename). */
export function isVersion(version: string): boolean {
  return parseVersion(version) !== null;
}

/**
 * Compares two release versions by their core; a suffix is ignored.
 * @returns Negative, zero or positive like a sort comparator; null when either is malformed.
 */
export function compareVersions(a: string, b: string): number | null {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) return null;
  const index = left.findIndex((part, i) => part !== right[i]);
  return index === -1 ? 0 : (left[index] ?? 0) - (right[index] ?? 0);
}
