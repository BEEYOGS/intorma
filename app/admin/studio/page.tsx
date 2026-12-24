'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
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
  const [stageFilter, setStageFilter] = useState('semua');
  const [designerDrafts, setDesignerDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/dashboard', { headers: authHeaders() });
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

  const updateWorkflow = async (code: string, patch: { design_stage?: DesignStage; designer?: string }) => {
    setError('');
    const res = await fetch(`/api/admin/orders/${code}/workflow`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setError(json.error || 'Gagal memperbarui tahap SPK.');
      return;
    }
    await load();
  };

  return (
    <NextAdminShell title="Studio & SPK">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Studio &amp; Antrean SPK</h1>
          <p className="text-xs text-[var(--text-muted)]">
            {activeOrders.length} pesanan aktif · standar folder kerja{' '}
            <code className="font-mono">{'{nama} {kode_desainer}'}</code>.
          </p>
        </div>
        <div className="flex items-center gap-2">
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
            className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat ulang
          </button>
        </div>
      </div>

      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}

      {loading ? (
        <p className="text-sm text-[var(--text-muted)]">Memuat antrean SPK…</p>
      ) : filtered.length === 0 ? (
        <p className="card p-6 text-center text-sm text-[var(--text-muted)]">
          Tidak ada pesanan pada tahap ini.
        </p>
      ) : (
        <div className="space-y-3">
          {filtered.map((o) => {
            const designerValue = designerDrafts[o.code] ?? o.workflow.designer ?? '';
            const folder = buildDriveFolderName(o.name, designerValue);
            return (
              <article key={o.code} className="card grid gap-4 p-4 lg:grid-cols-[1fr_auto]">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold">{o.code}</span>
                    <span className="rounded-full border border-[var(--border)] px-2 py-0.5 font-mono text-[10px]">
                      {STAGE_LABELS[o.workflow.design_stage]}
                    </span>
                  </div>
                  <p className="text-sm font-semibold">
                    {o.name} — {o.service_label}
                  </p>
                  <p className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                    <FolderOpen className="size-3.5 shrink-0" aria-hidden="true" />
                    Folder: <span className="text-[var(--text-secondary)]">{folder}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={designerValue}
                    onChange={(e) =>
                      setDesignerDrafts((prev) => ({ ...prev, [o.code]: e.target.value }))
                    }
                    onBlur={() => {
                      if (designerValue !== (o.workflow.designer ?? '')) {
                        void updateWorkflow(o.code, { designer: designerValue });
                      }
                    }}
                    placeholder="Kode desainer"
                    className="min-h-9 w-28 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 font-mono text-xs uppercase"
                  />
                  <Select
                    aria-label={`Tahap ${o.code}`}
                    size="sm"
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
                    href={`/api/admin/orders/${o.code}/spk.pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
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
