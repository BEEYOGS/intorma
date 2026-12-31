/**
 * Adapter presigned URL Cloudflare R2 (S3 SigV4 murni Node `node:crypto`)
 * mengacu pada `rekomendasi-api-in-torma.md` §2.3.
 *
 * Prinsip:
 * - Zero dependency tambahan (HMAC-SHA256 native `node:crypto`).
 * - File master cetak tidak dikompresi/diubah; hanya menghasilkan URL upload/download sementara.
 * - Sanitasi object key ketat mencegah path traversal (`..`, leading slash, dll.).
 */
import crypto from 'node:crypto';

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  configured: boolean;
}

export interface R2PresignResult {
  ok: boolean;
  unconfigured?: boolean;
  method?: 'GET' | 'PUT';
  url?: string;
  objectKey?: string;
  expiresInSec?: number;
  error?: string;
}

export function getR2Config(): R2Config {
  const accountId = (process.env.R2_ACCOUNT_ID ?? '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID ?? '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY ?? '').trim();
  const bucket = (process.env.R2_BUCKET ?? '').trim();
  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    configured: Boolean(accountId && accessKeyId && secretAccessKey && bucket),
  };
}

export function sanitizeR2ObjectKey(rawKey: string): string | null {
  const normalized = String(rawKey ?? '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .trim();
  if (!normalized || normalized.length > 240) return null;
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0) return null;
  for (const part of parts) {
    if (part === '.' || part === '..') return null;
    if (!/^[A-Za-z0-9._-]+$/.test(part)) return null;
  }
  return parts.join('/');
}

function hmac(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data: string): string {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) =>
    `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

/**
 * Bangun presigned URL AWS SigV4 untuk Cloudflare R2 (`GET` atau `PUT`).
 */
export function createR2PresignedUrl(input: {
  method: 'GET' | 'PUT';
  objectKey: string;
  expiresInSec?: number;
  now?: Date;
}): R2PresignResult {
  const cfg = getR2Config();
  if (!cfg.configured) {
    return {
      ok: false,
      unconfigured: true,
      error: 'Konfigurasi R2 (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET) belum lengkap.',
    };
  }
  const safeKey = sanitizeR2ObjectKey(input.objectKey);
  if (!safeKey) {
    return { ok: false, error: 'Nama path file objek R2 tidak valid.' };
  }
  const expiresInSec = Math.max(60, Math.min(3600, Math.round(input.expiresInSec ?? 900)));
  const now = input.now ?? new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'auto';
  const service = 's3';
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const canonicalUri = `/${encodeRfc3986(cfg.bucket)}/${safeKey.split('/').map(encodeRfc3986).join('/')}`;

  const queryParams: Array<[string, string]> = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${cfg.accessKeyId}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expiresInSec)],
    ['X-Amz-SignedHeaders', 'host'],
  ];
  queryParams.sort((a, b) => a[0].localeCompare(b[0]));
  const canonicalQuery = queryParams
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join('&');

  const canonicalRequest = [
    input.method,
    canonicalUri,
    canonicalQuery,
    `host:${host}\n`,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmac(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  return {
    ok: true,
    method: input.method,
    objectKey: safeKey,
    expiresInSec,
    url: `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`,
  };
}
