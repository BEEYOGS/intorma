/**
 * Penjadwalan retry antrean WhatsApp (`wa_outbox`) dengan exponential backoff.
 * Murni (tanpa I/O) agar mudah diuji dan konsisten di cron/worker.
 */

export const WA_MAX_RETRIES = 5;
export const WA_BASE_DELAY_MS = 60_000; // 1 menit
export const WA_MAX_DELAY_MS = 60 * 60_000; // 1 jam

export type WaRetryStatus = 'pending' | 'sent' | 'failed';

export interface WaRetryDecision {
  status: WaRetryStatus;
  retryCount: number;
  nextRetryAt: string | null;
}

export function computeWaRetryDecision(input: {
  ok: boolean;
  currentRetryCount: number;
  now?: number;
  maxRetries?: number;
}): WaRetryDecision {
  const now = input.now ?? Date.now();
  const maxRetries = Math.max(1, input.maxRetries ?? WA_MAX_RETRIES);
  if (input.ok) {
    return { status: 'sent', retryCount: Math.max(0, input.currentRetryCount), nextRetryAt: null };
  }
  const nextCount = Math.max(0, input.currentRetryCount) + 1;
  if (nextCount >= maxRetries) {
    return { status: 'failed', retryCount: nextCount, nextRetryAt: null };
  }
  const delay = Math.min(WA_MAX_DELAY_MS, WA_BASE_DELAY_MS * 2 ** (nextCount - 1));
  return {
    status: 'pending',
    retryCount: nextCount,
    nextRetryAt: new Date(now + delay).toISOString(),
  };
}
