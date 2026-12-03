import React, { useState } from 'react';
import { Star } from 'lucide-react';
import { AdminShell } from '../../components/layout/AdminShell';
import { useAdminData } from './useAdminData';
import { api } from '../../lib/api';
import { useApp } from '../../lib/router';
import { tanggal } from '../../lib/format';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/Toast';
import type { Review } from '../../lib/types';

export function AdminReviewsPage() {
  const { data, loading, error, reload } = useAdminData();
  const { refreshBootstrap } = useApp();
  const { showToast } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const reviews = data?.reviews ?? [];
  const approvedCount = reviews.filter((r) => r.approved).length;
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : '0.0';

  const handleToggle = async (review: Review) => {
    setBusyId(review.id);
    try {
      await api.adminModerateReview(review.id, !review.approved);
      showToast(
        !review.approved
          ? `Ulasan dari ${review.name} ditampilkan di beranda.`
          : `Ulasan dari ${review.name} disembunyikan.`,
        'success',
      );
      await Promise.all([reload(), refreshBootstrap()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memoderasi ulasan.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminShell active="reviews" title="Ulasan Pelanggan">
      <div className="space-y-6">
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-px overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--border)]">
          <div className="bg-[var(--bg)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Total Ulasan</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
              {reviews.length}
            </p>
          </div>
          <div className="bg-[var(--bg)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Tampil di Beranda</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {approvedCount}
            </p>
          </div>
          <div className="bg-[var(--bg)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Rata-rata Rating</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
              {avgRating} / 5.0
            </p>
          </div>
        </section>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : error ? (
          <ErrorState description={error} onRetry={reload} />
        ) : reviews.length === 0 ? (
          <EmptyState
            title="Belum ada ulasan"
            description="Pelanggan dapat menulis ulasan setelah pesanan selesai dari halaman Lacak."
          />
        ) : (
          <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--bg)]">
            {reviews.map((rev) => (
              <article
                key={rev.id}
                className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-2 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-medium text-sm text-[var(--text-primary)]">
                      {rev.name}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">{rev.role}</span>
                    {rev.order_code && (
                      <span className="font-mono text-xs text-[var(--text-muted)]">{rev.order_code}</span>
                    )}
                    <span className="inline-flex items-center gap-0.5 text-amber-500">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="size-3 fill-current" />
                      ))}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    “{rev.comment}”
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">{tanggal(rev.created_at)}</p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`text-xs font-medium ${
                      rev.approved
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {rev.approved ? 'Tampil' : 'Disembunyikan'}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busyId === rev.id}
                    onClick={() => handleToggle(rev)}
                  >
                    {rev.approved ? 'Sembunyikan' : 'Tampilkan'}
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
