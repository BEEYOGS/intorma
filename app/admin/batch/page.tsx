'use client';

import { useMemo, useState } from 'react';
import { Download, Plus, Trash2, Upload } from '../../../src/components/ui/d2-icons';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { parseRosterCsv } from '../../../src/lib/csv-roster';
import {
  JERSEY_PRESS_SHRINKAGE_CM,
  JERSEY_SIZE_CHART,
  evaluateJerseyBatch,
  jerseyBatchToCsv,
  summarizeJerseySizes,
  type JerseyBatchRow,
} from '../../../src/lib/jersey-batch';

export default function AdminBatchPage() {
  const [rows, setRows] = useState<JerseyBatchRow[]>([
    { id: '1', name: 'ANDI', number: '10', size: 'L', notes: '' },
    { id: '2', name: 'BUDI', number: '7', size: 'XL', notes: '' },
  ]);
  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);

  const applyImport = () => {
    const parsed = parseRosterCsv(importText);
    if (parsed.length === 0) return;
    setRows(
      parsed.map((item, idx) => ({
        id: `${Date.now()}_${idx}`,
        name: item.name.toUpperCase(),
        number: item.number,
        size: item.size,
        notes: '',
      })),
    );
    setImportText('');
    setShowImport(false);
  };

  const evaluated = useMemo(() => evaluateJerseyBatch(rows), [rows]);
  const summary = useMemo(() => summarizeJerseySizes(rows), [rows]);

  const exportCsv = () => {
    const blob = new Blob(['\uFEFF' + jerseyBatchToCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'batch-jersey-plugjrsy.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <NextAdminShell title="Batch Jersey">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Batch Jersey (plugjrsy)
          </h1>
          <p className="text-xs tabular-nums text-[var(--v2-text-muted)]">
            Toleransi susut press sublimasi ±{JERSEY_PRESS_SHRINKAGE_CM} cm dihitung otomatis per ukuran.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowImport((v) => !v)}
            className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
          >
            <Upload className="size-3.5" /> Import CSV/Excel
          </button>
          <button
            type="button"
            onClick={() =>
              setRows((prev) => [
                ...prev,
                { id: String(Date.now()), name: '', number: '', size: 'L', notes: '' },
              ])
            }
            className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
          >
            <Plus className="size-3.5" /> Tambah Baris
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="oc-btn oc-btn-contrast min-h-9 rounded-[4px] px-3 text-xs font-semibold"
          >
            <Download className="size-3.5" /> Unduh CSV
          </button>
        </div>
      </div>

      {showImport && (
        <div className="oc-card space-y-3 p-4">
          <p className="text-xs font-medium text-[var(--v2-text-base)]">
            Tempel roster dari Excel/CSV (kolom:{' '}
            <code className="font-mono text-[var(--v2-text-accent)]">nama, nomor, ukuran</code>):
          </p>
          <textarea
            rows={4}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={'nama,nomor,ukuran\nRAMA,9,L\nDINA,11,M'}
            className="oc-input w-full rounded-[4px] p-2.5 font-mono text-xs"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={applyImport}
              className="oc-btn oc-btn-contrast min-h-9 rounded-[4px] px-3 text-xs font-semibold"
            >
              Terapkan ke Tabel
            </button>
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 font-mono text-[11px] tabular-nums">
        <span className="rounded-[4px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] px-2.5 py-1 text-[var(--v2-text-base)]">
          Total: {rows.length} pcs
        </span>
        {summary.map((s) => (
          <span
            key={s.size}
            className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-2.5 py-1 text-[var(--v2-text-muted)]"
          >
            {s.size}: {s.count}
          </span>
        ))}
      </div>

      <div className="overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead className="border-b-[0.5px] border-[var(--v2-border-muted)] font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
            <tr>
              <th className="px-3.5 py-2.5">#</th>
              <th className="px-3.5 py-2.5">Napung</th>
              <th className="px-3.5 py-2.5">Nopung</th>
              <th className="px-3.5 py-2.5">Ukuran</th>
              <th className="px-3.5 py-2.5">Ukuran Press (+2 cm)</th>
              <th className="px-3.5 py-2.5 text-right">Hapus</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--v2-border-muted)]">
            {evaluated.map((row, idx) => (
              <tr key={row.id} className="hover:bg-[var(--v2-row-hover)]">
                <td className="px-3.5 py-2 font-mono tabular-nums text-[var(--v2-text-faint)]">
                  {idx + 1}
                </td>
                <td className="px-3.5 py-2">
                  <input
                    value={row.name}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, name: e.target.value } : r)),
                      )
                    }
                    className="oc-input h-9 w-full rounded-[4px] px-2.5 text-xs"
                  />
                  {row.warnings.length > 0 && (
                    <p className="mt-1 text-[10px] text-[var(--v2-danger-fg)]">
                      {row.warnings.join(' · ')}
                    </p>
                  )}
                </td>
                <td className="w-24 px-3.5 py-2">
                  <input
                    value={row.number}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, number: e.target.value } : r)),
                      )
                    }
                    className="oc-input h-9 w-full rounded-[4px] px-2.5 font-mono text-xs tabular-nums"
                  />
                </td>
                <td className="w-28 px-3.5 py-2">
                  <Select
                    aria-label="Ukuran jersey"
                    size="sm"
                    value={row.normalizedSize}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, size: e.target.value } : r)),
                      )
                    }
                    className="w-full"
                  >
                    {JERSEY_SIZE_CHART.map((spec) => (
                      <option key={spec.code} value={spec.code}>
                        {spec.label}
                      </option>
                    ))}
                  </Select>
                </td>
                <td className="px-3.5 py-2 font-mono text-[11px] tabular-nums text-[var(--v2-text-muted)]">
                  {row.adjustedPressSize}
                </td>
                <td className="px-3.5 py-2 text-right">
                  <button
                    type="button"
                    onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}
                    className="oc-btn oc-btn-neutral inline-flex size-8 items-center justify-center rounded-[4px] text-[var(--v2-danger-fg)]"
                    aria-label="Hapus baris"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </NextAdminShell>
  );
}
