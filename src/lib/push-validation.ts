import { createECDH, timingSafeEqual } from "node:crypto";

export type BrowserPushSubscription = {
  endpoint: string;
  expirationTime: number | null;
  keys: { p256dh: string; auth: string };
};

const PUSH_HOSTS = new Set([
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
]);

export function validVapidConfiguration(
  publicKey: string,
  privateKey: string,
  subject: string,
): boolean {
  if (!/^[A-Za-z0-9_-]+$/.test(publicKey) || !/^[A-Za-z0-9_-]+$/.test(privateKey)) return false;
  const publicBytes = Buffer.from(publicKey, "base64url");
  const privateBytes = Buffer.from(privateKey, "base64url");
  if (publicBytes.length !== 65 || privateBytes.length !== 32) return false;

  try {
    const ecdh = createECDH("prime256v1");
    ecdh.setPrivateKey(privateBytes);
    if (!timingSafeEqual(ecdh.getPublicKey(), publicBytes)) return false;
    const parsedSubject = new URL(subject);
    return parsedSubject.protocol === "mailto:" || parsedSubject.protocol === "https:";
  } catch {
    return false;
  }
}

export function parseBrowserPushSubscription(value: unknown): BrowserPushSubscription | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.endpoint !== "string" || candidate.endpoint.length > 4096) return null;

  let endpoint: URL;
  try {
    endpoint = new URL(candidate.endpoint);
  } catch {
    return null;
  }
  const hostAllowed =
    PUSH_HOSTS.has(endpoint.hostname) ||
    endpoint.hostname === "notify.windows.com" ||
    endpoint.hostname.endsWith(".notify.windows.com");
  if (
    endpoint.protocol !== "https:" ||
    endpoint.username ||
    endpoint.password ||
    endpoint.port ||
    !hostAllowed
  ) {
    return null;
  }

  const keys = candidate.keys;
  if (!keys || typeof keys !== "object" || Array.isArray(keys)) return null;
  const keyValues = keys as Record<string, unknown>;
  if (
    typeof keyValues.p256dh !== "string" ||
    !/^[A-Za-z0-9_-]{40,100}={0,2}$/.test(keyValues.p256dh) ||
    typeof keyValues.auth !== "string" ||
    !/^[A-Za-z0-9_-]{16,64}={0,2}$/.test(keyValues.auth)
  ) {
    return null;
  }

  return {
    endpoint: endpoint.toString(),
    expirationTime:
      typeof candidate.expirationTime === "number" && Number.isFinite(candidate.expirationTime)
        ? candidate.expirationTime
        : null,
    keys: { p256dh: keyValues.p256dh, auth: keyValues.auth },
  };
}
