import React, { useState } from 'react';
import { MessageSquare, Star } from 'lucide-react';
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

                  {rev.reply && replyTarget !== rev.id && (
                    <div className="rounded-md border border-[#0070f3]/25 bg-[#0070f3]/[0.05] p-3.5 space-y-1">
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0070f3] dark:text-[#3291ff]">
                          Balasan studio
                        </p>
                        <button
                          type="button"
                          onClick={() => startReply(rev)}
                          className="comfort-target rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                        >
                          Ubah
                        </button>
                      </div>
                      <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">
                        {rev.reply}
                      </p>
                    </div>
                  )}

                  {replyTarget === rev.id && (
                    <div className="rounded-md border border-[#0070f3]/30 bg-[#0070f3]/[0.04] p-3.5 space-y-2.5">
                      <label
                        htmlFor={`review-reply-${rev.id}`}
                        className="block text-xs font-medium text-[var(--text-primary)]"
                      >
                        Balasan studio untuk {rev.name}
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                          Template
                        </span>
                        {REPLY_TEMPLATES.map((template) => (
                          <button
                            key={template.label}
                            type="button"
                            onClick={() => setReplyDraft(template.text)}
                            className="comfort-target rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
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
                        <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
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
