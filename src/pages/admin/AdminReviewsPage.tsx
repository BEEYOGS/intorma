import React, { useState } from 'react';
import { MessageSquare, Star } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { useAdminData } from './useAdminData';
import { api } from '../../lib/api';
import { useApp } from '../../lib/router';
import { tanggal } from '../../lib/format';
import { Button } from '../../components/ui/Button';
import { Textarea } from '../../components/ui/Input';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/Toast';
import type { Review } from '../../lib/types';

const REPLY_TEMPLATES = [
  {
    label: 'Terima kasih',
    text: 'Terima kasih atas ulasan dan kepercayaannya. Senang sekali hasilnya sesuai harapan. Sampai jumpa di pesanan berikutnya!',
  },
  {
    label: 'Apresiasi detail',
    text: 'Terima kasih sudah menulis ulasan sedetail ini. Masukan seperti ini membantu kami menjaga kualitas cetak dan pelayanan.',
  },
  {
    label: 'Minta masukan',
    text: 'Terima kasih atas ulasannya. Kami terus berbenah — kalau ada bagian yang bisa kami tingkatkan, silakan hubungi kami lewat WhatsApp ya.',
  },
] as const;

export function AdminReviewsPage() {
  const { data, loading, error, reload } = useAdminData();
  const { refreshBootstrap } = useApp();
  const { showToast } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [replyTarget, setReplyTarget] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [replySaving, setReplySaving] = useState(false);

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

  const startReply = (review: Review) => {
    setReplyTarget(review.id);
    setReplyDraft(review.reply ?? '');
  };

  const saveReply = async () => {
    if (!replyTarget) return;
    setReplySaving(true);
    try {
      await api.adminReplyReview(replyTarget, replyDraft.trim());
      showToast(
        replyDraft.trim() ? 'Balasan studio disimpan.' : 'Balasan studio dihapus.',
        'success',
      );
      setReplyTarget(null);
      await Promise.all([reload(), refreshBootstrap()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan balasan.', 'error');
    } finally {
      setReplySaving(false);
    }
  };

  return (
    <AdminShell active="reviews" title="Ulasan Pelanggan">
      <div className="space-y-6">
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-px overflow-hidden rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-border-base)]">
          <div className="bg-[var(--v2-bg-base)] p-4">
            <p className="text-xs text-[var(--v2-text-muted)]">Total Ulasan</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">
              {reviews.length}
            </p>
          </div>
          <div className="bg-[var(--v2-bg-base)] p-4">
            <p className="text-xs text-[var(--v2-text-muted)]">Tampil di Beranda</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-success-fg)]">
              {approvedCount}
            </p>
          </div>
          <div className="bg-[var(--v2-bg-base)] p-4">
            <p className="text-xs text-[var(--v2-text-muted)]">Rata-rata Rating</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">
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
          <div className="divide-y divide-[var(--v2-border-base)] rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)]">
            {reviews.map((rev) => (
              <article
                key={rev.id}
                className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-2 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-medium text-sm text-[var(--v2-text-base)]">
                      {rev.name}
                    </span>
                    <span className="text-xs text-[var(--v2-text-muted)]">{rev.role}</span>
                    {rev.order_code && (
                      <span className="font-mono text-xs text-[var(--v2-text-muted)]">{rev.order_code}</span>
                    )}
                    <span
                      className="inline-flex items-center gap-0.5 text-[var(--star)]"
                      aria-label={`Rating ${Number(rev.rating).toFixed(Number.isInteger(rev.rating) ? 0 : 1)} dari 5`}
                    >
                      {Array.from({ length: 5 }).map((_, idx) => {
                        const value = Number(rev.rating) || 0;
                        const full = value >= idx + 1;
                        const half = !full && value >= idx + 0.5;
                        if (half) {
                          return (
                            <span key={idx} className="relative inline-flex size-3" aria-hidden="true">
                              <Star className="size-3 text-[var(--v2-text-faint)] opacity-45" />
                              <span className="absolute inset-y-0 left-0 w-1/2 overflow-hidden">
                                <Star className="size-3 [&_path]:fill-current" />
                              </span>
                            </span>
                          );
                        }
                        return (
                          <Star
                            key={idx}
                            aria-hidden="true"
                            className={
                              full
                                ? 'size-3 [&_path]:fill-current'
                                : 'size-3 text-[var(--v2-text-faint)] opacity-45'
                            }
                          />
                        );
                      })}
                      {!Number.isInteger(Number(rev.rating)) && (
                        <span className="ml-1 font-mono text-[10px] tabular-nums text-[var(--v2-text-muted)]">
                          {Number(rev.rating).toFixed(1)}
                        </span>
                      )}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--v2-text-muted)]">
                    “{rev.comment}”
                  </p>
                  <p className="text-[11px] text-[var(--v2-text-muted)]">{tanggal(rev.created_at)}</p>

                  {rev.reply && replyTarget !== rev.id && (
                    <div className="space-y-1 rounded-[6px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] p-3.5">
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--v2-info-fg)]">
                        Balasan studio
                      </p>
                      <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--v2-text-base)]">
                        {rev.reply}
                      </p>
                    </div>
                  )}

                  {replyTarget === rev.id && (
                    <div className="space-y-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] p-3.5">
                      <label
                        htmlFor={`review-reply-${rev.id}`}
                        className="block text-xs font-medium text-[var(--v2-text-base)]"
                      >
                        Balasan studio untuk {rev.name}
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--v2-text-muted)]">
                          Template
                        </span>
                        {REPLY_TEMPLATES.map((template) => (
                          <button
                            key={template.label}
                            type="button"
                            disabled={replySaving}
                            onClick={() => setReplyDraft(template.text)}
                            className="comfort-target rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 py-1 text-[11px] font-medium text-[var(--v2-text-muted)] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)] cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {template.label}
                          </button>
                        ))}
                      </div>
                      <Textarea
                        id={`review-reply-${rev.id}`}
                        rows={3}
                        maxLength={1000}
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        placeholder="Terima kasih atas ulasannya..."
                        className="min-h-20 text-sm"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[10px] text-[var(--v2-text-muted)] tabular-nums">
                          {replyDraft.length}/1000 · kosongkan untuk menghapus balasan
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => setReplyTarget(null)}
                            disabled={replySaving}
                          >
                            Batal
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            loading={replySaving}
                            onClick={saveReply}
                          >
                            Simpan Balasan
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-end gap-2 shrink-0">
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-xs font-medium ${
                        rev.approved
                          ? 'text-[var(--v2-success-fg)]'
                          : 'text-[var(--v2-text-muted)]'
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
                  {replyTarget !== rev.id && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => startReply(rev)}
                    >
                      <MessageSquare aria-hidden="true" className="size-3.5" />
                      <span>{rev.reply ? 'Ubah balasan' : 'Balas ulasan'}</span>
                    </Button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
