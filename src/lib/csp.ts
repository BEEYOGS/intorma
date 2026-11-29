/** Kebijakan kandidat yang memakai nonce per-request, belum enforcement. */
const NONCE_PATTERN = /^[A-Za-z0-9+/=_-]{16,}$/;

export function strictReportOnlyCsp(nonce: string): string {
  if (!NONCE_PATTERN.test(nonce)) throw new Error("Nonce CSP tidak valid.");
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "font-src 'self' data:",
    "connect-src 'self' https://*.googleapis.com",
    "worker-src 'self' blob:",
    "upgrade-insecure-requests",
  ].join("; ");
}
