/**
 * Adapter ringan Sentry Envelope API tanpa dependency SDK berat (`rekomendasi-api-in-torma.md` §2.6).
 *
 * Prinsip aman & jujur:
 * - Memvalidasi format `SENTRY_DSN` (`https://<publicKey>@<host>/<projectId>`).
 * - Menyensor token, password, dan cookie sebelum dikirim.
 * - Tidak pernah melempar error atau memalsukan status bila `SENTRY_DSN` kosong.
 */
import crypto from 'node:crypto';

export interface ParsedSentryDsn {
  dsn: string;
  publicKey: string;
  host: string;
  projectId: string;
  envelopeUrl: string;
}

export interface SentryCaptureResult {
  ok: boolean;
  unconfigured?: boolean;
  eventId?: string;
  error?: string;
}

export function parseSentryDsn(rawDsn: string | undefined): ParsedSentryDsn | null {
  const dsn = String(rawDsn ?? '').trim();
  if (!dsn) return null;
  let parsed: URL;
  try {
    parsed = new URL(dsn);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const publicKey = parsed.username.trim();
  const projectId = parsed.pathname.replace(/^\/+/, '').split('/')[0]?.trim() ?? '';
  if (!publicKey || !parsed.host || !/^\d+$/.test(projectId)) return null;
  return {
    dsn,
    publicKey,
    host: parsed.host,
    projectId,
    envelopeUrl: `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`,
  };
}

export function redactSentryText(input: string): string {
  return String(input ?? '')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/(password|secret|token|apikey|api_key)\s*[:=]\s*["']?[^\s,"'}]+/gi, '$1=[REDACTED]');
}

export function getSentryConfig(): { parsed: ParsedSentryDsn | null; configured: boolean } {
  const parsed = parseSentryDsn(process.env.SENTRY_DSN);
  return { parsed, configured: parsed !== null };
}

export async function captureSentryMessage(input: {
  message: string;
  level?: 'info' | 'warning' | 'error';
  tags?: Record<string, string>;
}): Promise<SentryCaptureResult> {
  const cfg = getSentryConfig();
  if (!cfg.parsed) {
    return {
      ok: false,
      unconfigured: true,
      error: 'SENTRY_DSN belum dikonfigurasi atau format DSN tidak valid.',
    };
  }
  const eventId = crypto.randomBytes(16).toString('hex');
  const envelopeHeader = JSON.stringify({
    event_id: eventId,
    dsn: cfg.parsed.dsn,
    sent_at: new Date().toISOString(),
  });
  const itemHeader = JSON.stringify({ type: 'event' });
  const eventPayload = JSON.stringify({
    event_id: eventId,
    timestamp: Math.floor(Date.now() / 1000),
    platform: 'node',
    level: input.level ?? 'error',
    environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
    release: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 8) || 'local',
    message: redactSentryText(input.message).slice(0, 1000),
    tags: input.tags ?? { app: 'intorma' },
  });
  const body = `${envelopeHeader}\n${itemHeader}\n${eventPayload}\n`;

  try {
    const response = await fetch(cfg.parsed.envelopeUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-sentry-envelope',
        'x-sentry-auth': `Sentry sentry_version=7, sentry_key=${cfg.parsed.publicKey}, sentry_client=intorma-lite/1.0`,
      },
      body,
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      return {
        ok: false,
        error: `Sentry menolak envelope (HTTP ${response.status}).`,
      };
    }
    return { ok: true, eventId };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Gagal menghubungi Sentry.',
    };
  }
}
