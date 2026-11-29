/** Pure guards for backup/restore tooling. No credentials or DB access here. */

export function isSafeRestoreTarget(target: string, source: string, allowNeon = false): boolean {
  if (!target || !source || target === source) return false;

  let targetUrl: URL;
  let sourceUrl: URL;
  try {
    targetUrl = new URL(target);
    sourceUrl = new URL(source);
  } catch {
    return false;
  }

  // Same host and same database name is the production database itself.
  if (targetUrl.hostname === sourceUrl.hostname && targetUrl.pathname === sourceUrl.pathname) {
    return false;
  }

  // Neon restore is a destructive production-adjacent operation; require an explicit flag.
  if (!allowNeon && targetUrl.hostname.endsWith(".neon.tech")) return false;

  return true;
}

export function isSafeTableName(name: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);
}

export function redactUrls(text: string, urls: string[]): string {
  return urls
    .filter(Boolean)
    .reduce((output, url) => output.split(url).join("[redacted]"), text);
}
