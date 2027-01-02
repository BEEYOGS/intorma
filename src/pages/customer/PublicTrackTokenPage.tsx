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
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />

      <main id="konten" className="shell flex-1 py-8 md:py-12">
        <div className="mx-auto max-w-2xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                <ShieldCheck aria-hidden="true" className="size-3.5" />
                Tracking Publik Bertoken
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] md:text-[1.75rem]">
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
              <section className="space-y-4 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-5 md:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs text-[var(--v2-text-faint)]">{data.order.code}</p>
                    <h2 className="mt-0.5 text-lg font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">{data.order.service_label}</h2>
                    <p className="mt-0.5 text-[13px] text-[var(--v2-text-muted)]">{data.order.customer_name}</p>
                  </div>
                  <StatusBadge status={data.order.status} />
                </div>

                <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-border-muted)] text-xs sm:grid-cols-3">
                  <div className="bg-[var(--v2-bg-base)] px-3 py-2.5">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">Pembayaran</dt>
                    <dd className="mt-0.5 font-medium text-[var(--v2-text-base)]">
                      {data.order.paid ? 'Terverifikasi' : 'Menunggu'}
                    </dd>
                  </div>
                  {data.order.width_cm && data.order.height_cm ? (
                    <div className="bg-[var(--v2-bg-base)] px-3 py-2.5">
                      <dt className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">Ukuran</dt>
                      <dd className="mt-0.5 font-mono font-medium tabular-nums text-[var(--v2-text-base)]">
                        {data.order.width_cm}×{data.order.height_cm} cm
                      </dd>
                    </div>
                  ) : data.order.qty ? (
                    <div className="bg-[var(--v2-bg-base)] px-3 py-2.5">
                      <dt className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">Jumlah</dt>
                      <dd className="mt-0.5 font-mono font-medium tabular-nums text-[var(--v2-text-base)]">
                        {data.order.qty} {data.order.unit_label}
                      </dd>
                    </div>
                  ) : null}
                  <div className="bg-[var(--v2-bg-base)] px-3 py-2.5">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">Target Selesai</dt>
                    <dd className="mt-0.5 font-medium text-[var(--v2-text-base)]">
                      {data.order.deadline_at ? tanggalJam(data.order.deadline_at) : 'Dikonfirmasi studio'}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-5 md:p-6">
                <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--v2-text-base)]">Timeline Produksi</h2>
                <ol className="mt-4 space-y-2" aria-label="Tahap produksi pesanan">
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
                        className={`flex items-start gap-3 rounded-[6px] border-[0.5px] px-3.5 py-3 ${
                          isActive
                            ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)]/60'
                            : isDone
                              ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)]/50'
                              : isCancelled
                                ? 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)]/60'
                                : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]'
                        }`}
                      >
                        <Icon
                          aria-hidden="true"
                          className={`mt-0.5 size-4 shrink-0 ${
                            isCancelled
                              ? 'text-[var(--v2-danger-fg)]'
                              : isDone
                                ? 'text-[var(--v2-success-fg)]'
                                : isActive
                                  ? 'text-[var(--v2-text-accent)]'
                                  : 'text-[var(--v2-text-faint)]'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[13px] font-medium text-[var(--v2-text-base)]">{step.label}</p>
                            {isActive && (
                              <span className="rounded-[4px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--v2-text-accent)]">
                                Berjalan
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--v2-text-muted)]">{step.detail}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>

              <p className="text-center text-xs text-[var(--v2-text-faint)]">
                Untuk upload bukti bayar, persetujuan proof, atau chat dengan studio,{' '}
                <AppLink href={`/lacak/${encodeURIComponent(data.order.code)}`} className="font-medium text-[var(--v2-text-accent)] hover:underline">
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
