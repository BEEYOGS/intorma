'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, Star } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { summarizeRatings } from '../../../src/lib/review-score';
import type { Review } from '../../../src/lib/types';

type ReviewFilter = 'all' | 'approved' | 'hidden' | 'unreplied';

function authHeaders(): HeadersInit {
  return {
    'content-type': 'application/json',
    authorization: `Bearer ${getNextAdminToken()}`,
  };
}

export default function AdminUlasanPage() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ReviewFilter>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/dashboard', { headers: authHeaders() });
      const json = (await res.json().catch(() => ({}))) as { reviews?: Review[]; error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal (${res.status})`);
      setReviews(json.reviews ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat ulasan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => summarizeRatings(reviews.map((r) => r.rating)), [reviews]);
  const approvedCount = useMemo(() => reviews.filter((r) => r.approved).length, [reviews]);
  const unrepliedCount = useMemo(() => reviews.filter((r) => !r.reply?.trim()).length, [reviews]);
  const satisfactionPct = useMemo(() => {
    if (stats.count === 0) return 0;
    const positive = (stats.distribution[4] ?? 0) + (stats.distribution[5] ?? 0);
    return Math.round((positive / stats.count) * 100);
  }, [stats]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reviews.filter((r) => {
      if (filter === 'approved' && !r.approved) return false;
      if (filter === 'hidden' && r.approved) return false;
      if (filter === 'unreplied' && r.reply?.trim()) return false;
      if (!q) return true;
      return `${r.name} ${r.comment} ${r.reply ?? ''}`.toLowerCase().includes(q);
    });
  }, [reviews, query, filter]);

  const toggleApproved = async (r: Review) => {
    setError('');
    setNotice('');
    const res = await fetch(`/api/admin/reviews/${r.id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ approved: !r.approved }),
    });
    if (res.ok) {
      setNotice(`Ulasan ${r.name} ${!r.approved ? 'ditampilkan' : 'disembunyikan'}.`);
      await load();
    } else {
      setError('Gagal memoderasi ulasan.');
    }
  };

  const sendReply = async (id: string) => {
    const reply = (replyDrafts[id] ?? '').trim();
    if (!reply) {
      setError('Balasan tidak boleh kosong.');
      return;
    }
    setError('');
    setNotice('');
    const res = await fetch(`/api/admin/reviews/${id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ reply }),
    });
    if (res.ok) {
      setReplyDrafts((prev) => ({ ...prev, [id]: '' }));
      setNotice('Balasan studio berhasil disimpan.');
      await load();
    } else {
      setError('Gagal menyimpan balasan.');
    }
  };

  return (
    <NextAdminShell title="Ulasan">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Moderasi Ulasan</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Pantau kepuasan pelanggan, saring ulasan masuk, dan balas langsung dari studio.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3.5 text-xs font-medium hover:bg-[var(--surface-hover)]"
        >
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          Muat ulang
        </button>
      </div>

      {/* Ringkasan Skor Ulasan */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">Rata-rata Rating</p>
          <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-2xl font-semibold text-[var(--star)] tabular-nums">
            <Star className="size-5 [&_path]:fill-current" aria-hidden="true" />
            {stats.average.toFixed(1)}
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">Dari {stats.count} ulasan</p>
        </div>
        <div className="card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">Kepuasan (4–5★)</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--success-fg)] tabular-nums">{satisfactionPct}%</p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">Rasio ulasan positif</p>
        </div>
        <div className="card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">Ditampilkan</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{approvedCount}</p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">Tayang di halaman publik</p>
        </div>
        <div className="card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">Belum Dibalas</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--accent)] tabular-nums">{unrepliedCount}</p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">Perlu tindak lanjut studio</p>
        </div>
      </section>

      {/* Filter & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {([
            { id: 'all', label: `Semua (${reviews.length})` },
            { id: 'approved', label: `Ditampilkan (${approvedCount})` },
            { id: 'hidden', label: `Disembunyikan (${Math.max(0, reviews.length - approvedCount)})` },
            { id: 'unreplied', label: `Belum Dibalas (${unrepliedCount})` },
          ] as Array<{ id: ReviewFilter; label: string }>).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-11 cursor-pointer rounded-md border px-3 text-xs font-medium transition-colors ${
                filter === tab.id
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama atau isi ulasan…"
            aria-label="Cari ulasan"
            className="min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] pl-8 pr-3 text-xs"
          />
        </div>
      </div>

      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}
      {notice && <p className="text-xs text-[var(--success-fg)]">{notice}</p>}

      {loading ? (
        <p className="text-sm text-[var(--text-muted)]">Memuat ulasan…</p>
      ) : filtered.length === 0 ? (
        <p className="card p-6 text-sm text-[var(--text-muted)]">
          {reviews.length === 0 ? 'Belum ada ulasan.' : 'Tidak ada ulasan yang cocok dengan filter.'}
        </p>
      ) : (
        <div className="space-y-4">
          {filtered.map((r) => (
            <article key={r.id} className="card space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">{r.name}</span>
                  <span className="inline-flex items-center gap-0.5 text-xs font-mono text-[var(--star)]">
                    <Star className="size-3.5 [&_path]:fill-current" aria-hidden="true" />
                    {r.rating}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleApproved(r)}
                  className={`inline-flex min-h-11 cursor-pointer items-center rounded-full border px-3.5 font-mono text-[10px] font-semibold ${
                    r.approved
                      ? 'border-[var(--success)]/40 bg-[var(--success)]/15 text-[var(--success-fg)]'
                      : 'border-[var(--border)] text-[var(--text-muted)]'
                  }`}
                >
                  {r.approved ? 'DITAMPILKAN' : 'DISEMBUNYIKAN'}
                </button>
              </div>
              <p className="text-sm text-[var(--text-secondary)]">{r.comment}</p>
              {r.reply && (
                <p className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                  <strong>Balasan studio:</strong> {r.reply}
                </p>
              )}
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={replyDrafts[r.id] ?? ''}
                  onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))}
                  placeholder={r.reply ? 'Perbarui balasan studio…' : 'Tulis balasan studio…'}
                  aria-label={`Balas ulasan ${r.name}`}
                  className="min-h-11 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs"
                />
                <button
                  type="button"
                  onClick={() => void sendReply(r.id)}
                  className="min-h-11 cursor-pointer rounded-md border border-[var(--border-strong)] px-4 text-xs font-medium hover:bg-[var(--surface-hover)]"
                >
                  Simpan Balasan
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </NextAdminShell>
  );
}
