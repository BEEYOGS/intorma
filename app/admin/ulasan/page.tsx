'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Star } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import type { Review } from '../../../src/lib/types';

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
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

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

  const toggleApproved = async (r: Review) => {
    const res = await fetch(`/api/admin/reviews/${r.id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ approved: !r.approved }),
    });
    if (res.ok) await load();
    else setError('Gagal memoderasi ulasan.');
  };

  const sendReply = async (id: string) => {
    const reply = (replyDrafts[id] ?? '').trim();
    const res = await fetch(`/api/admin/reviews/${id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ reply }),
    });
    if (res.ok) {
      setReplyDrafts((prev) => ({ ...prev, [id]: '' }));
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
            Setujui, sembunyikan, atau balas ulasan pelanggan yang masuk.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
        >
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          Muat ulang
        </button>
      </div>

      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}

      {loading ? (
        <p className="text-sm text-[var(--text-muted)]">Memuat ulasan…</p>
      ) : reviews.length === 0 ? (
        <p className="card p-6 text-sm text-[var(--text-muted)]">Belum ada ulasan.</p>
      ) : (
        <div className="space-y-4">
          {reviews.map((r) => (
            <article key={r.id} className="card space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">{r.name}</span>
                  <span className="inline-flex items-center gap-0.5 text-xs text-[var(--star)]">
                    <Star className="size-3.5 [&_path]:fill-current" />
                    {r.rating}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleApproved(r)}
                  className={`cursor-pointer rounded-full border px-2.5 py-0.5 font-mono text-[10px] ${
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
              <div className="flex gap-2">
                <input
                  value={replyDrafts[r.id] ?? ''}
                  onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))}
                  placeholder="Tulis balasan studio…"
                  className="min-h-10 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs"
                />
                <button
                  type="button"
                  onClick={() => void sendReply(r.id)}
                  className="min-h-10 cursor-pointer rounded-md border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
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
