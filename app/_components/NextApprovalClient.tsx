'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Lock, RotateCcw } from '../../src/components/ui/d2-icons';
import type { PublicApprovalResponse } from '../../src/lib/types';

export function NextApprovalClient({ token }: { token: string }) {
  const [data, setData] = useState<PublicApprovalResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/acc/${encodeURIComponent(token)}`);
      const json = (await res.json().catch(() => ({}))) as PublicApprovalResponse & { error?: string };
      if (!res.ok) {
        setError(json.error || 'Tautan ACC tidak ditemukan.');
        return;
      }
      setData(json);
    } catch {
      setError('Gagal memuat data ACC.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (decision: 'approve' | 'revisi') => {
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch(`/api/acc/${encodeURIComponent(token)}/decision`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ decision, feedback }),
      });
      const json = (await res.json().catch(() => ({}))) as PublicApprovalResponse & { error?: string };
      if (!res.ok) {
        setError(json.error || 'Keputusan gagal disimpan.');
        return;
      }
      setData(json);
      setFeedback('');
    } catch {
      setError('Gagal menghubungi server.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !data) return <p className="text-sm text-[var(--text-muted)]">Memuat proof desain…</p>;
  if (!data) {
    return <p className="card p-5 text-sm text-[var(--danger-fg)]">{error || 'Data ACC tidak tersedia.'}</p>;
  }

  const a = data.approval;
  const canDecide = a.status === 'menunggu';
  const canRevise = canDecide && a.revision_remaining > 0;

  return (
    <div className="space-y-5">
      <div className="card space-y-3 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-mono text-xs text-[var(--text-muted)]">{a.order_code} · Proof v{a.version}</p>
            <h2 className="text-lg font-semibold">{a.service_label}</h2>
            <p className="text-sm text-[var(--text-secondary)]">{a.customer_name}</p>
          </div>
          <span className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1 font-mono text-xs">
            Revisi: {a.revision_used}/{a.revision_quota}
          </span>
        </div>
        {a.studio_note && <p className="text-sm text-[var(--text-secondary)]">{a.studio_note}</p>}
        <a
          href={a.mockup_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent)] hover:underline"
        >
          Buka Preview Mockup <ExternalLink className="size-3.5" />
        </a>
      </div>

      {a.status === 'disetujui' && (
        <div className="card space-y-1.5 border-[var(--success)]/40 bg-[var(--success)]/10 p-5">
          <p className="flex items-center gap-2 text-sm font-semibold text-[var(--success-fg)]">
            <Lock className="size-4" /> Desain Disetujui &amp; File Terkunci
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            File final telah dikunci dan pesanan dipindahkan ke siap cetak.
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-md border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 text-xs text-[var(--danger-fg)]">
          {error}
        </p>
      )}

      {canDecide && (
        <div className="card space-y-4 p-5">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void decide('approve')}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)] cursor-pointer"
          >
            <CheckCircle2 className="size-4" /> Setuju Cetak &amp; Kunci File
          </button>

          <div className="space-y-2 border-t border-[var(--border)] pt-4">
            <textarea
              rows={3}
              disabled={!canRevise || submitting}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Catatan revisi (minimal 3 karakter)..."
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={!canRevise || submitting}
              onClick={() => void decide('revisi')}
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[var(--border-strong)] px-4 text-sm font-medium disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="size-4" /> Ajukan Revisi ({a.revision_remaining}x tersisa)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
