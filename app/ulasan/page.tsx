'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Star } from '../../src/components/ui/d2-icons';
import { NextShell } from '../_components/NextShell';
import type { Review } from '../../src/lib/types';

export default function UlasanPage() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [role, setRole] = useState('Pelanggan');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/reviews');
      const json = (await res.json().catch(() => ({}))) as { reviews?: Review[] };
      setReviews(json.reviews ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const average = useMemo(
    () => (reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : null),
    [reviews],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, role, rating, comment }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Gagal mengirim ulasan.');
      setName('');
      setComment('');
      setMessage('Terima kasih! Ulasan Anda berhasil dikirim.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim ulasan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <NextShell>
      <section className="shell space-y-8 py-10 md:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-faint)]">
              Ulasan pelanggan
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--v2-text-base)]">Kata mereka tentang in.torma</h1>
          </div>
          <div className="inline-flex items-center gap-2 rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-3.5 py-2 text-sm">
            <Star
              className={`size-4 ${
                average === null
                  ? 'text-[var(--v2-text-faint)]'
                  : 'text-[var(--v2-warning-fg)] [&_path]:fill-[var(--v2-warning-fg)]'
              }`}
              aria-hidden="true"
            />
            <span className="font-mono font-semibold tabular-nums text-[var(--v2-text-base)]">
              {average === null ? '—' : average.toFixed(1)} / 5
            </span>
            <span className="tabular-nums text-[var(--v2-text-faint)]">({reviews.length} ulasan)</span>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {loading ? (
              <p className="text-sm text-[var(--v2-text-faint)]">Memuat ulasan…</p>
            ) : reviews.length === 0 ? (
              <p className="oc-card p-6 text-sm text-[var(--v2-text-faint)]">Belum ada ulasan.</p>
            ) : (
              reviews.map((r) => (
                <article key={r.id} className="oc-card space-y-3 p-5">
                  <div className="flex items-center gap-1">
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star
                        key={i}
                        className={`size-4 ${
                          i < r.rating
                            ? 'text-[var(--v2-warning-fg)] [&_path]:fill-[var(--v2-warning-fg)]'
                            : 'text-[var(--v2-border-strong)]'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--v2-text-muted)]">
                    &ldquo;{r.comment}&rdquo;
                  </p>
                  <div className="border-t border-[var(--v2-border-muted)] pt-3">
                    <p className="text-sm font-semibold text-[var(--v2-text-base)]">{r.name}</p>
                    <p className="text-xs text-[var(--v2-text-faint)]">{r.role}</p>
                  </div>
                </article>
              ))
            )}
          </div>

          <form onSubmit={handleSubmit} className="oc-card h-fit space-y-4 p-5">
            <h2 className="text-base font-semibold text-[var(--v2-text-base)]">Tulis ulasan</h2>
            <input
              required
              aria-label="Nama Anda"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama Anda"
              className="min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-sm text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)]"
            />
            <input
              aria-label="Profesi atau bisnis"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Profesi / Bisnis (opsional)"
              className="min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-sm text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)]"
            />
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRating(value)}
                  aria-label={`Rating ${value} bintang`}
                  className="inline-flex size-11 cursor-pointer items-center justify-center rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] hover:border-[var(--v2-border-strong)]"
                >
                  <Star
                    className={`size-4 ${
                      value <= rating
                        ? 'text-[var(--v2-warning-fg)] [&_path]:fill-[var(--v2-warning-fg)]'
                        : 'text-[var(--v2-text-faint)]'
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              required
              rows={4}
              aria-label="Komentar ulasan"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Ceritakan pengalaman Anda memesan di in.torma…"
              className="w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-sm text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)]"
            />
            {message && <p className="text-xs text-[var(--v2-success-fg)]">{message}</p>}
            {error && <p role="alert" className="text-xs text-[var(--v2-danger-fg)]">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="oc-btn-contrast min-h-11 w-full cursor-pointer rounded-[4px] px-4 text-sm font-semibold disabled:opacity-50"
            >
              {submitting ? 'Mengirim…' : 'Kirim Ulasan'}
            </button>
          </form>
        </div>
      </section>
    </NextShell>
  );
}
