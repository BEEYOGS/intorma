'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, RefreshCw, XCircle } from '../../src/components/ui/d2-icons';
import type { PublicTrackingResponse } from '../../src/lib/types';

export function NextTrackClient({ token }: { token: string }) {
  const [data, setData] = useState<PublicTrackingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/track/${encodeURIComponent(token)}`);
      const json = (await res.json().catch(() => ({}))) as PublicTrackingResponse & { error?: string };
      if (!res.ok) {
        setError(json.error || 'Tautan tracking tidak ditemukan.');
        return;
      }
      setData(json);
    } catch {
      setError('Gagal memuat status pesanan.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return <p className="text-sm text-[var(--v2-text-faint)]">Memuat status pesanan…</p>;
  }
  if (error) {
    return (
      <div className="oc-card space-y-3 p-6">
        <p role="alert" className="text-sm font-semibold text-[var(--v2-danger-fg)]">{error}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="oc-btn-neutral inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[4px] px-3 text-xs font-medium"
        >
          <RefreshCw className="size-3.5" aria-hidden="true" /> Coba lagi
        </button>
      </div>
    );
  }
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="oc-card flex flex-wrap items-start justify-between gap-3 p-5">
        <div>
          <p className="font-mono text-xs tabular-nums text-[var(--v2-text-faint)]">{data.order.code}</p>
          <h2 className="text-lg font-semibold text-[var(--v2-text-base)]">{data.order.service_label}</h2>
          <p className="text-sm text-[var(--v2-text-muted)]">{data.order.customer_name}</p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="oc-btn-neutral inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[4px] px-3 text-xs font-medium"
        >
          <RefreshCw className="size-3.5" aria-hidden="true" /> Muat ulang
        </button>
      </div>

      <ol className="oc-card space-y-2.5 p-5">
        {data.timeline.map((step) => {
          const Icon =
            step.state === 'cancelled'
              ? XCircle
              : step.state === 'done'
                ? CheckCircle2
                : step.state === 'active'
                  ? Clock
                  : AlertCircle;
          const iconColor =
            step.state === 'cancelled'
              ? 'text-[var(--v2-danger-fg)]'
              : step.state === 'done'
                ? 'text-[var(--v2-success-fg)]'
                : step.state === 'active'
                  ? 'text-[var(--v2-text-accent)]'
                  : 'text-[var(--v2-text-faint)]';
          return (
            <li
              key={step.key}
              className={`flex items-start gap-3 rounded-[6px] border px-3.5 py-3 ${
                step.state === 'active'
                  ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)]'
                  : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]'
              }`}
            >
              <Icon className={`mt-0.5 size-4 shrink-0 ${iconColor}`} aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-[var(--v2-text-base)]">{step.label}</p>
                <p className="text-xs text-[var(--v2-text-muted)]">{step.detail}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
