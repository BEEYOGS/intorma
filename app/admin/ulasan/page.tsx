'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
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
  const [unauthorized, setUnauthorized] = useState(false);
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ReviewFilter>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/dashboard', { headers: authHeaders() });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin belum aktif. Masuk terlebih dahulu.');
      }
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
    setBusyId(r.id);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/reviews/${encodeURIComponent(r.id)}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ approved: !r.approved }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk memoderasi ulasan.');
      }
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || 'Gagal memoderasi ulasan.');
      }
      setNotice(`Ulasan ${r.name} ${!r.approved ? 'ditampilkan' : 'disembunyikan'}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memoderasi ulasan.');
    } finally {
      setBusyId(null);
    }
  };

  const sendReply = async (id: string) => {
    const reply = (replyDrafts[id] ?? '').trim();
    if (!reply) {
      setError('Balasan tidak boleh kosong.');
      return;
    }
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/reviews/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ reply }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk menyimpan balasan.');
      }
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || 'Gagal menyimpan balasan.');
      }
      setReplyDrafts((prev) => ({ ...prev, [id]: '' }));
      setNotice('Balasan studio berhasil disimpan.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan balasan.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <NextAdminShell title="Ulasan">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Moderasi Ulasan
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)] tabular-nums">
            Pantau kepuasan pelanggan, saring ulasan masuk, dan balas langsung dari studio.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
        >
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          Muat ulang
        </button>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="oc-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
            Rata-rata Rating
          </p>
          <p className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-warning-fg)]">
            <Star className="size-5 [&_path]:fill-current" aria-hidden="true" />
            {stats.average.toFixed(1)}
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-[var(--v2-text-muted)]">
            Dari {stats.count} ulasan
          </p>
        </div>
        <div className="oc-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
            Kepuasan (4–5★)
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-success-fg)]">
            {satisfactionPct}%
          </p>
          <p className="mt-0.5 text-xs text-[var(--v2-text-muted)]">Rasio ulasan positif</p>
        </div>
        <div className="oc-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
            Ditampilkan
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">
            {approvedCount}
          </p>
          <p className="mt-0.5 text-xs text-[var(--v2-text-muted)]">Tayang di halaman publik</p>
        </div>
        <div className="oc-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
            Belum Dibalas
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-accent)]">
            {unrepliedCount}
          </p>
          <p className="mt-0.5 text-xs text-[var(--v2-text-muted)]">Perlu tindak lanjut studio</p>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `Semua (${reviews.length})` },
              { id: 'approved', label: `Ditampilkan (${approvedCount})` },
              { id: 'hidden', label: `Disembunyikan (${Math.max(0, reviews.length - approvedCount)})` },
              { id: 'unreplied', label: `Belum Dibalas (${unrepliedCount})` },
            ] as Array<{ id: ReviewFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-9 cursor-pointer rounded-[4px] border-[0.5px] px-3 text-xs font-medium tabular-nums transition-colors ${
                filter === tab.id
                  ? 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                  : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--v2-text-faint)]"
            aria-hidden="true"
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama atau isi ulasan…"
            aria-label="Cari ulasan"
            className="oc-input h-9 w-full rounded-[4px] pl-8 pr-3 text-xs"
          />
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-[6px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-3 py-2 text-xs text-[var(--v2-success-fg)]"
        >
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2.5 text-xs text-[var(--v2-danger-fg)]"
        >
          <span>{error}</span>
          {unauthorized && (
            <Link
              href="/admin/login"
              className="rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-2.5 py-1 text-[11px] font-semibold text-[var(--v2-text-inverse)]"
            >
              Masuk Admin
            </Link>
          )}
        </div>
      )}

      {loading ? (
        <p className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-6 text-sm text-[var(--v2-text-muted)]">
          Memuat ulasan…
        </p>
      ) : filtered.length === 0 ? (
        <p className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-6 text-center text-sm text-[var(--v2-text-faint)]">
          {reviews.length === 0 ? 'Belum ada ulasan.' : 'Tidak ada ulasan yang cocok dengan filter.'}
        </p>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => (
            <article key={r.id} className="oc-card space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--v2-text-base)]">{r.name}</span>
                  <span className="inline-flex items-center gap-0.5 font-mono text-xs tabular-nums text-[var(--v2-warning-fg)]">
                    <Star className="size-3.5 [&_path]:fill-current" aria-hidden="true" />
                    {r.rating}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => void toggleApproved(r)}
                  className={`inline-flex min-h-8 cursor-pointer items-center rounded-[4px] border-[0.5px] px-2.5 font-mono text-[10px] font-semibold disabled:opacity-50 ${
                    r.approved
                      ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                      : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]'
                  }`}
                >
                  {r.approved ? 'DITAMPILKAN' : 'DISEMBUNYIKAN'}
                </button>
              </div>
              <p className="text-sm text-[var(--v2-text-muted)]">{r.comment}</p>
              {r.reply && (
                <p className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 py-2 text-xs text-[var(--v2-text-muted)]">
                  <strong className="text-[var(--v2-text-base)]">Balasan studio:</strong> {r.reply}
                </p>
              )}
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={replyDrafts[r.id] ?? ''}
                  disabled={busyId === r.id}
                  onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))}
                  placeholder={r.reply ? 'Perbarui balasan studio…' : 'Tulis balasan studio…'}
                  aria-label={`Balas ulasan ${r.name}`}
                  className="oc-input h-9 flex-1 rounded-[4px] px-3 text-xs disabled:opacity-50"
                />
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => void sendReply(r.id)}
                  className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3.5 text-xs font-medium disabled:opacity-50"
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
