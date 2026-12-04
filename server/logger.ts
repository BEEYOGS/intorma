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

function emit(level: LogLevel, msg: string, fields?: Record<string, unknown>): void {
  if (LEVEL_ORDER[level] < MIN_LEVEL) return;
  const payload = { ts: new Date().toISOString(), level, msg, ...fields };
  const line = PRETTY
    ? `${payload.ts} ${level.toUpperCase().padEnd(5)} ${msg}` +
      (fields && Object.keys(fields).length
        ? ' ' + JSON.stringify(fields, replaceError)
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

function replaceError(_key: string, value: unknown): unknown {
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  return value;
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
    const log = (level: LogLevel) => (msg: string, fields?: Record<string, unknown>) =>
      emit(level, msg, { ...bindings, ...fields });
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
