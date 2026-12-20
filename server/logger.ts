/**
 * Logger terstruktur untuk server in.torma.
 *
 * Tujuan:
 * - Menggantikan `console.log` ad-hoc dan `.catch(() => null)` silent.
 * - Format konsisten (JSON di produksi, human-readable di dev) agar mudah
 *   di-aggregasi oleh Vercel Logs / Logflare / Loki.
 * - Mendukung child logger dengan request ID untuk correlation.
 *
 * Level: 'debug' | 'info' | 'warn' | 'error'.
 * Set LOG_LEVEL env (default: 'info'). Set LOG_PRETTY=1 untuk pretty output.
 */
import { randomUUID } from 'node:crypto';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
const LEVEL_ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

function resolveMinLevel(): number {
  const raw = (process.env.LOG_LEVEL ?? 'info').toLowerCase() as LogLevel;
  return LEVEL_ORDER[raw] ?? LEVEL_ORDER.info;
}

const MIN_LEVEL = resolveMinLevel();
const PRETTY = process.env.LOG_PRETTY === '1' || process.env.NODE_ENV !== 'production';

const PHONE_FIELD_KEYS = new Set([
  'wa', 'phone', 'whatsapp', 'customer_wa', 'customerWa', 'to', 'from', 'recipient',
]);

function maskPhoneString(value: string): string {
  // Hanya angka yang tampak seperti nomor telepon Indonesia (08..., 628..., +628..., 021...)
  if (!/(?<!\d)(?:\+?62|0)\d{8,13}\b/.test(value)) return value;
  return value.replace(/(?<!\d)(?:\+?62|0)\d{8,13}\b/g, (m) => {
    const d = m.replace(/\D/g, '');
    if (d.length <= 4) return '****';
    return `***${d.slice(-4)}`;
  });
}

function sanitizeValue(value: unknown, keyHint?: string, seen?: WeakSet<object>): unknown {
  if (typeof value === 'string') {
    if (keyHint && PHONE_FIELD_KEYS.has(keyHint)) return maskPhoneString(value);
    return maskPhoneString(value);
  }
  if (value instanceof Error) {
    return { name: value.name, message: maskPhoneString(value.message), stack: value.stack };
  }
  if (Array.isArray(value)) return value.map((v) => sanitizeValue(v, undefined, seen));
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const s = seen ?? new WeakSet<object>();
    if (s.has(obj)) return '[Circular]';
    s.add(obj);
    return sanitizeFields(obj, s);
  }
  return value;
}

export function sanitizeFields(fields: Record<string, unknown>, seen?: WeakSet<object>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = sanitizeValue(v, k, seen);
  }
  return out;
}

function replaceError(_key: string, value: unknown): unknown {
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  return value;
}

function emit(level: LogLevel, msg: string, fields?: Record<string, unknown>): void {
  if (LEVEL_ORDER[level] < MIN_LEVEL) return;
  const safeFields = fields ? sanitizeFields(fields) : undefined;
  const safeMsg = maskPhoneString(msg);
  const payload = { ts: new Date().toISOString(), level, msg: safeMsg, ...(safeFields ?? {}) };
  const line = PRETTY
    ? `${payload.ts} ${level.toUpperCase().padEnd(5)} ${safeMsg}` +
      (safeFields && Object.keys(safeFields).length
        ? ' ' + JSON.stringify(safeFields, replaceError)
        : '')
    : JSON.stringify(payload, replaceError);
  // Pakai stderr untuk warn/error, stdout untuk debug/info agar konsisten
  // dengan konvensi container log aggregator.
  if (level === 'warn' || level === 'error') {
    process.stderr.write(line + '\n');
  } else {
    process.stdout.write(line + '\n');
  }
}

export const logger = {
  debug: (msg: string, fields?: Record<string, unknown>) => emit('debug', msg, fields),
  info: (msg: string, fields?: Record<string, unknown>) => emit('info', msg, fields),
  warn: (msg: string, fields?: Record<string, unknown>) => emit('warn', msg, fields),
  error: (msg: string, fields?: Record<string, unknown>) => emit('error', msg, fields),
  /**
   * Buat child logger dengan request ID tetap untuk correlation antar log.
   */
  child: (bindings: Record<string, unknown>) => {
    const safeBindings = sanitizeFields(bindings);
    const log = (level: LogLevel) => (msg: string, fields?: Record<string, unknown>) =>
      emit(level, msg, { ...safeBindings, ...fields });
    return {
      debug: log('debug'),
      info: log('info'),
      warn: log('warn'),
      error: log('error'),
    };
  },
  /** Convenience: log error + return fallback supaya promise chain tidak pecah. */
  swallow: <T>(fallback: T, context: { msg: string; fields?: Record<string, unknown> }) =>
    (err: unknown) => {
      logger.error(context.msg, {
        ...context.fields,
        err: err instanceof Error ? { message: err.message, stack: err.stack } : { value: String(err) },
      });
      return fallback;
    },
};

export function newRequestId(): string {
  return randomUUID();
}
