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
    return <p className="text-sm text-[var(--text-muted)]">Memuat status pesanan…</p>;
  }
  if (error) {
    return (
      <div className="card space-y-3 p-6">
        <p className="text-sm font-semibold text-[var(--danger-fg)]">{error}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-10 items-center gap-2 rounded-md border border-[var(--border)] px-3 text-xs font-medium cursor-pointer"
        >
          <RefreshCw className="size-3.5" /> Coba lagi
        </button>
      </div>
    );
  }
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="card flex flex-wrap items-start justify-between gap-3 p-5">
        <div>
          <p className="font-mono text-xs text-[var(--text-muted)]">{data.order.code}</p>
          <h2 className="text-lg font-semibold">{data.order.service_label}</h2>
          <p className="text-sm text-[var(--text-secondary)]">{data.order.customer_name}</p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium cursor-pointer"
        >
          <RefreshCw className="size-3.5" /> Muat ulang
        </button>
      </div>

      <ol className="card space-y-2.5 p-5">
        {data.timeline.map((step) => {
          const Icon =
            step.state === 'cancelled'
              ? XCircle
              : step.state === 'done'
                ? CheckCircle2
                : step.state === 'active'
                  ? Clock
                  : AlertCircle;
          return (
            <li
              key={step.key}
              className={`flex items-start gap-3 rounded-lg border px-3.5 py-3 ${
                step.state === 'active'
                  ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)]'
                  : 'border-[var(--border)] bg-[var(--bg-subtle)]'
              }`}
            >
              <Icon className="mt-0.5 size-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium">{step.label}</p>
                <p className="text-xs text-[var(--text-secondary)]">{step.detail}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
