'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { FileDown, FolderOpen, RefreshCw } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { buildDriveFolderName } from '../../../src/lib/spk-folder';
import type { DesignStage, Order } from '../../../src/lib/types';

const STAGE_LABELS: Record<DesignStage, string> = {
  brief: 'Brief',
  desain: 'Desain',
  verifikasi: 'Verifikasi',
  revisi: 'Revisi',
  siap: 'Siap Cetak',
  tidak_wajib: 'Tanpa Desain',
};

function authHeaders(): HeadersInit {
  return {
    'content-type': 'application/json',
    authorization: `Bearer ${getNextAdminToken()}`,
  };
}

export default function AdminStudioPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [stageFilter, setStageFilter] = useState('semua');
  const [designerDrafts, setDesignerDrafts] = useState<Record<string, string>>({});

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
      const json = (await res.json().catch(() => ({}))) as { orders?: Order[]; error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal (${res.status})`);
      setOrders(json.orders ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat antrean studio.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== 'selesai' && o.status !== 'batal'),
    [orders],
  );

  const filtered = useMemo(
    () =>
      stageFilter === 'semua'
        ? activeOrders
        : activeOrders.filter((o) => o.workflow.design_stage === stageFilter),
    [activeOrders, stageFilter],
  );

  const updateWorkflow = async (
    code: string,
    patch: { design_stage?: DesignStage; designer?: string },
  ) => {
    setBusyCode(code);
    setError('');
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(code)}/workflow`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk memperbarui SPK.');
      }
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || 'Gagal memperbarui tahap SPK.');
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui tahap SPK.');
    } finally {
      setBusyCode(null);
    }
  };

  return (
    <NextAdminShell title="Studio & SPK">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Studio &amp; Antrean SPK
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)] tabular-nums">
            {activeOrders.length} pesanan aktif · standar folder kerja{' '}
            <code className="font-mono text-[var(--v2-text-base)]">{'{nama} {kode_desainer}'}</code>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Filter tahap"
            size="sm"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="w-44"
          >
            <option value="semua">Semua tahap</option>
            {(Object.keys(STAGE_LABELS) as DesignStage[]).map((stage) => (
              <option key={stage} value={stage}>
                {STAGE_LABELS[stage]}
              </option>
            ))}
          </Select>
          <button
            type="button"
            onClick={() => void load()}
            className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat ulang
          </button>
        </div>
      </div>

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
          Memuat antrean SPK…
        </p>
      ) : filtered.length === 0 ? (
        <p className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-6 text-center text-sm text-[var(--v2-text-faint)]">
          Tidak ada pesanan pada tahap ini.
        </p>
      ) : (
        <div className="space-y-3">
          {filtered.map((o) => {
            const designerValue = designerDrafts[o.code] ?? o.workflow.designer ?? '';
            const folder = buildDriveFolderName(o.name, designerValue);
            return (
              <article key={o.code} className="oc-card grid gap-4 p-4 lg:grid-cols-[1fr_auto]">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold tabular-nums text-[var(--v2-text-base)]">
                      {o.code}
                    </span>
                    <span className="inline-flex rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-2 py-0.5 font-mono text-[10px] text-[var(--v2-text-muted)]">
                      {STAGE_LABELS[o.workflow.design_stage]}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[var(--v2-text-base)]">
                    {o.name} — {o.service_label}
                  </p>
                  <p className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--v2-text-faint)]">
                    <FolderOpen className="size-3.5 shrink-0" aria-hidden="true" />
                    Folder: <span className="text-[var(--v2-text-muted)]">{folder}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={designerValue}
                    disabled={busyCode === o.code}
                    onChange={(e) =>
                      setDesignerDrafts((prev) => ({ ...prev, [o.code]: e.target.value }))
                    }
                    onBlur={() => {
                      if (designerValue !== (o.workflow.designer ?? '')) {
                        void updateWorkflow(o.code, { designer: designerValue });
                      }
                    }}
                    placeholder="Kode desainer"
                    className="oc-input h-9 w-28 rounded-[4px] px-2.5 font-mono text-xs uppercase disabled:opacity-50"
                  />
                  <Select
                    aria-label={`Tahap ${o.code}`}
                    size="sm"
                    disabled={busyCode === o.code}
                    value={o.workflow.design_stage}
                    onChange={(e) =>
                      void updateWorkflow(o.code, { design_stage: e.target.value as DesignStage })
                    }
                    className="w-36"
                  >
                    {(Object.keys(STAGE_LABELS) as DesignStage[]).map((stage) => (
                      <option key={stage} value={stage}>
                        {STAGE_LABELS[stage]}
                      </option>
                    ))}
                  </Select>
                  <a
                    href={`/api/admin/orders/${encodeURIComponent(o.code)}/spk.pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="oc-btn oc-btn-neutral inline-flex min-h-9 items-center gap-1.5 rounded-[4px] px-3 text-xs font-medium"
                  >
                    <FileDown className="size-3.5" aria-hidden="true" />
                    SPK PDF
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </NextAdminShell>
  );
}
