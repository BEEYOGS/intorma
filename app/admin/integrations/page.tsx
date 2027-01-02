'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import type { IntegrationProviderItem, IntegrationTestResult } from '../../../src/lib/types';

interface WebhookLogPayload {
  events: Array<{
    provider: string;
    event_key: string;
    order_code: string;
    transaction_status: string;
    status_code: string;
    received_at: string;
  }>;
  total: number;
  lastReceivedByProvider?: Record<string, string>;
  retryBackoffScheduleSec: number[];
  backoffEngine: string;
}

export default function NextAdminIntegrationsPage() {
  const [providers, setProviders] = useState<IntegrationProviderItem[]>([]);
  const [blood, setBlood] = useState<{ loaded: boolean; engine: string; bytes: number; exports: string[] } | null>(null);
  const [webhooks, setWebhooks] = useState<WebhookLogPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [testingId, setTestingId] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, IntegrationTestResult>>({});

  const load = useCallback(async () => {
    const token = getNextAdminToken();
    if (!token) {
      setError('Sesi admin belum aktif.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const headers = { authorization: `Bearer ${token}` };
      const [intRes, bloodRes, hookRes] = await Promise.all([
        fetch('/api/admin/integrations', { headers }),
        fetch('/api/admin/blood-status', { headers }),
        fetch('/api/admin/webhooks/events?limit=12', { headers }),
      ]);
      const intJson = (await intRes.json()) as { providers?: IntegrationProviderItem[]; error?: string };
      if (!intRes.ok) {
        setError(intJson.error || 'Gagal memuat status integrasi.');
        return;
      }
      setProviders(intJson.providers ?? []);
      if (bloodRes.ok) {
        setBlood((await bloodRes.json()) as NonNullable<typeof blood>);
      }
      if (hookRes.ok) {
        setWebhooks((await hookRes.json()) as WebhookLogPayload);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat status integrasi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runTest = async (id: string) => {
    const token = getNextAdminToken();
    if (!token) return;
    setTestingId(id);
    try {
      const res = await fetch(`/api/admin/integrations/test/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = (await res.json()) as IntegrationTestResult;
        setResults((prev) => ({ ...prev, [id]: json }));
      }
    } finally {
      setTestingId(null);
    }
  };

  return (
    <NextAdminShell title="Integrasi & API">
      <div className="space-y-4">
        <div className="oc-card flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--v2-text-base)]">
              Pusat Integrasi API (Next.js Parity)
            </h2>
            <p className="mt-1 text-[12px] text-[var(--v2-text-muted)]">
              Hanya menampilkan keberadaan variabel environment — tanpa nilai rahasia atau status palsu.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="oc-btn oc-btn-neutral min-h-9"
          >
            {loading ? 'Memuat…' : 'Muat ulang'}
          </button>
        </div>

        {error && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)]/60 p-3.5 text-xs">
            <span className="text-[var(--v2-danger-fg)]">{error}</span>
            <Link href="/admin/login" className="oc-btn oc-btn-primary min-h-9">
              Masuk Admin
            </Link>
          </div>
        )}

        {blood && blood.bytes != null && (
          <section className="oc-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-[var(--v2-text-base)]">
                Blood Lang WebAssembly Runtime
              </h3>
              <span className="oc-tag">{blood.engine}</span>
            </div>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-[var(--v2-text-muted)]">
              {blood.bytes.toLocaleString('id-ID')} B · {(blood.exports ?? []).length} ekspor aktif
            </p>
            <div className="mt-2 flex flex-wrap gap-1">
              {(blood.exports ?? []).map((sym) => (
                <span
                  key={sym}
                  className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--v2-text-muted)]"
                >
                  {sym}
                </span>
              ))}
            </div>
          </section>
        )}

        {webhooks && (
          <section className="oc-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[13px] font-semibold text-[var(--v2-text-base)]">
                  Log Webhook &amp; Jadwal Exponential Backoff
                </h3>
                <p className="mt-0.5 text-[11.5px] text-[var(--v2-text-muted)]">
                  Audit penerimaan webhook aktual dari tabel <span className="font-mono">webhook_events</span> (idempotency guard).
                </p>
              </div>
              <span className="oc-tag">backoff: {webhooks.backoffEngine}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {webhooks.retryBackoffScheduleSec.map((sec, idx) => (
                <span
                  key={idx}
                  className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-2 py-0.5 font-mono text-[10px] tabular-nums text-[var(--v2-text-muted)]"
                >
                  #{idx + 1}: {sec}s
                </span>
              ))}
            </div>
            {webhooks.events.length === 0 ? (
              <p className="mt-3 text-[11.5px] text-[var(--v2-text-faint)]">
                Belum ada event webhook tercatat di penyimpanan ini.
              </p>
            ) : (
              <div className="oc-chat-scrollbar mt-3 overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)]">
                <table className="w-full min-w-[520px] text-left font-mono text-[11px]">
                  <thead className="bg-[var(--v2-bg-base)] text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">
                    <tr>
                      <th className="px-3 py-2">Provider</th>
                      <th className="px-3 py-2">Order</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Event Key</th>
                      <th className="px-3 py-2">Diterima</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--v2-border-muted)]">
                    {webhooks.events.map((ev) => (
                      <tr key={`${ev.provider}-${ev.event_key}`}>
                        <td className="px-3 py-2 text-[var(--v2-text-base)]">{ev.provider}</td>
                        <td className="px-3 py-2 text-[var(--v2-text-accent)]">{ev.order_code}</td>
                        <td className="px-3 py-2 text-[var(--v2-text-muted)]">
                          {ev.transaction_status || ev.status_code || '-'}
                        </td>
                        <td className="max-w-[180px] truncate px-3 py-2 text-[var(--v2-text-faint)]">
                          {ev.event_key}
                        </td>
                        <td className="px-3 py-2 tabular-nums text-[var(--v2-text-faint)]">
                          {new Date(ev.received_at).toLocaleString('id-ID')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {providers.map((p) => {
            const latest = results[p.id];
            const status = latest?.status ?? p.status;
            const badgeClass =
              status === 'connected'
                ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                : status === 'degraded'
                  ? 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
                  : status === 'error'
                    ? 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]'
                    : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]';
            return (
              <article key={p.id} className="oc-card flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[13px] font-semibold text-[var(--v2-text-base)]">{p.name}</h3>
                    <span className={`rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] ${badgeClass}`}>
                      {status}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[12px] text-[var(--v2-text-muted)]">{p.summary}</p>
                  <p className="mt-2 text-[11px] text-[var(--v2-text-faint)]">
                    {latest?.message ?? p.detail}
                  </p>
                  {(() => {
                    const map = webhooks?.lastReceivedByProvider;
                    const ts =
                      map?.[p.id] ?? (p.id === 'gowa' ? map?.whatsapp ?? map?.wa : undefined);
                    if (!ts) return null;
                    return (
                      <p className="mt-1 font-mono text-[10px] tabular-nums text-[var(--v2-text-muted)]">
                        Webhook terakhir: {new Date(ts).toLocaleString('id-ID')}
                      </p>
                    );
                  })()}
                </div>
                <button
                  type="button"
                  onClick={() => void runTest(p.id)}
                  disabled={testingId === p.id}
                  className="oc-btn oc-btn-neutral mt-3 min-h-9 w-full text-[12px]"
                >
                  {testingId === p.id ? 'Menguji…' : 'Tes Koneksi'}
                </button>
              </article>
            );
          })}
        </div>
      </div>
    </NextAdminShell>
  );
}
