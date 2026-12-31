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

  if (loading && !data) return <p className="text-sm text-[var(--v2-text-faint)]">Memuat proof desain…</p>;
  if (!data) {
    return <p role="alert" className="oc-card p-5 text-sm text-[var(--v2-danger-fg)]">{error || 'Data ACC tidak tersedia.'}</p>;
  }

  const a = data.approval;
  const canDecide = a.status === 'menunggu';
  const canRevise = canDecide && a.revision_remaining > 0;

  return (
    <div className="space-y-5">
      <div className="oc-card space-y-3 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-mono text-xs tabular-nums text-[var(--v2-text-faint)]">{a.order_code} · Proof v{a.version}</p>
            <h2 className="text-lg font-semibold text-[var(--v2-text-base)]">{a.service_label}</h2>
            <p className="text-sm text-[var(--v2-text-muted)]">{a.customer_name}</p>
          </div>
          <span className="rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-2.5 py-1 font-mono text-[11px] tabular-nums text-[var(--v2-text-muted)]">
            Revisi: {a.revision_used}/{a.revision_quota}
          </span>
        </div>
        {a.studio_note && <p className="text-sm text-[var(--v2-text-muted)]">{a.studio_note}</p>}
        <a
          href={a.mockup_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-[var(--v2-text-accent)] hover:underline"
        >
          Buka Preview Mockup <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      </div>

      {a.status === 'disetujui' && (
        <div className="rounded-[6px] border border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] space-y-1.5 p-5">
          <p className="flex items-center gap-2 text-sm font-semibold text-[var(--v2-success-fg)]">
            <Lock className="size-4" aria-hidden="true" /> Desain Disetujui &amp; File Terkunci
          </p>
          <p className="text-xs text-[var(--v2-text-muted)]">
            File final telah dikunci dan pesanan dipindahkan ke siap cetak.
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-[4px] border border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] p-3 text-xs text-[var(--v2-danger-fg)]">
          {error}
        </p>
      )}

      {canDecide && (
        <div className="oc-card space-y-4 p-5">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void decide('approve')}
            className="oc-btn-contrast inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[4px] px-4 text-sm font-semibold disabled:opacity-50"
          >
            <CheckCircle2 className="size-4" aria-hidden="true" /> Setuju Cetak &amp; Kunci File
          </button>

          <div className="space-y-2 border-t border-[var(--v2-border-muted)] pt-4">
            <textarea
              rows={3}
              disabled={!canRevise || submitting}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Catatan revisi (minimal 3 karakter)..."
              className="w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 py-2 text-sm text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)]"
            />
            <button
              type="button"
              disabled={!canRevise || submitting}
              onClick={() => void decide('revisi')}
              className="oc-btn-neutral inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[4px] px-4 text-sm font-medium disabled:opacity-50"
            >
              <RotateCcw className="size-4" aria-hidden="true" /> Ajukan Revisi ({a.revision_remaining}x tersisa)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
