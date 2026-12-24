/**
 * Halaman publik `/track/:token` berbasis token acak non-urut.
 *
 * Menampilkan timeline produksi 8 tahap secara real-time tanpa mewajibkan
 * nomor WA dan tanpa membocorkan data pribadi pelanggan (nomor telepon, brief,
 * atau catatan internal).
 */
import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { Button } from '../../components/ui/Button';
import { ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { AppLink } from '../../lib/router';
import { api } from '../../lib/api';
import { tanggalJam } from '../../lib/format';
import type { PublicTrackingResponse } from '../../lib/types';

export function PublicTrackTokenPage({ token }: { token: string }) {
  const [data, setData] = useState<PublicTrackingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getPublicTracking(token);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tautan tracking tidak valid atau tidak ditemukan.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />

      <main id="konten" className="shell flex-1 py-10 md:py-14">
        <div className="mx-auto max-w-2xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                <ShieldCheck aria-hidden="true" className="size-3.5" />
                Tracking Publik Bertoken
              </p>
              <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight md:text-3xl">
                Status Pesanan Real-Time
              </h1>
            </div>
            <Button size="sm" variant="secondary" onClick={() => void load()} loading={loading}>
              <RefreshCw aria-hidden="true" className="size-3.5" />
              Muat ulang
            </Button>
          </div>

          {loading && !data ? (
            <LoadingSkeleton rows={6} />
          ) : error ? (
            <ErrorState
              title="Tautan tracking tidak ditemukan"
              description={error}
              onRetry={() => void load()}
            />
          ) : data ? (
            <>
              <section className="card space-y-4 p-5 md:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs text-[var(--text-muted)]">{data.order.code}</p>
                    <h2 className="mt-0.5 font-display text-lg font-semibold">{data.order.service_label}</h2>
                    <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{data.order.customer_name}</p>
                  </div>
                  <StatusBadge status={data.order.status} />
                </div>

                <dl className="grid grid-cols-2 gap-3 border-t border-[var(--border)] pt-4 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="text-[var(--text-muted)]">Pembayaran</dt>
                    <dd className="mt-0.5 font-medium text-[var(--text-primary)]">
                      {data.order.paid ? 'Terverifikasi' : 'Menunggu'}
                    </dd>
                  </div>
                  {data.order.width_cm && data.order.height_cm ? (
                    <div>
                      <dt className="text-[var(--text-muted)]">Ukuran</dt>
                      <dd className="mt-0.5 font-mono font-medium tabular-nums">
                        {data.order.width_cm}×{data.order.height_cm} cm
                      </dd>
                    </div>
                  ) : data.order.qty ? (
                    <div>
                      <dt className="text-[var(--text-muted)]">Jumlah</dt>
                      <dd className="mt-0.5 font-mono font-medium tabular-nums">
                        {data.order.qty} {data.order.unit_label}
                      </dd>
                    </div>
                  ) : null}
                  <div>
                    <dt className="text-[var(--text-muted)]">Target Selesai</dt>
                    <dd className="mt-0.5 font-medium">
                      {data.order.deadline_at ? tanggalJam(data.order.deadline_at) : 'Dikonfirmasi studio'}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="card p-5 md:p-6">
                <h2 className="font-display text-base font-semibold">Timeline Produksi</h2>
                <ol className="mt-4 space-y-3" aria-label="Tahap produksi pesanan">
                  {data.timeline.map((step) => {
                    const isDone = step.state === 'done';
                    const isActive = step.state === 'active';
                    const isCancelled = step.state === 'cancelled';
                    const Icon = isCancelled
                      ? XCircle
                      : isDone
                        ? CheckCircle2
                        : isActive
                          ? Clock
                          : AlertCircle;
                    return (
                      <li
                        key={step.key}
                        className={`flex items-start gap-3 rounded-lg border px-3.5 py-3 ${
                          isActive
                            ? 'border-[var(--accent)]/40 bg-[image:var(--gradient-brand)]/8'
                            : isDone
                              ? 'border-[var(--success)]/30 bg-[var(--success)]/5'
                              : isCancelled
                                ? 'border-[var(--danger)]/30 bg-[var(--danger)]/5'
                                : 'border-[var(--border)] bg-[var(--bg-subtle)]'
                        }`}
                      >
                        <Icon
                          aria-hidden="true"
                          className={`mt-0.5 size-4 shrink-0 ${
                            isCancelled
                              ? 'text-[var(--danger-fg)]'
                              : isDone
                                ? 'text-[var(--success-fg)]'
                                : isActive
                                  ? 'text-[var(--accent)]'
                                  : 'text-[var(--text-muted)]'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-medium text-[var(--text-primary)]">{step.label}</p>
                            {isActive && (
                              <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--on-accent)]">
                                Berjalan
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{step.detail}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>

              <p className="text-center text-xs text-[var(--text-muted)]">
                Untuk upload bukti bayar, persetujuan proof, atau chat dengan studio,{' '}
                <AppLink href={`/lacak/${encodeURIComponent(data.order.code)}`} className="font-medium text-[var(--accent)] hover:underline">
                  buka halaman pesanan {data.order.code}
                </AppLink>
                .
              </p>
            </>
          ) : null}
        </div>
      </main>

      <Footer />
    </div>
  );
}
