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
    const blob = new Blob([jerseyBatchToCsv(rows)], { type: 'text/csv;charset=utf-8' });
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
          <h1 className="text-2xl font-semibold tracking-tight">Batch Jersey (plugjrsy)</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Toleransi susut press sublimasi ±{JERSEY_PRESS_SHRINKAGE_CM} cm dihitung otomatis per ukuran.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowImport((v) => !v)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium cursor-pointer"
          >
            <Upload className="size-3.5" /> Import CSV/Excel
          </button>
          <button
            type="button"
            onClick={() =>
              setRows((prev) => [...prev, { id: String(Date.now()), name: '', number: '', size: 'L', notes: '' }])
            }
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium cursor-pointer"
          >
            <Plus className="size-3.5" /> Tambah Baris
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)] cursor-pointer"
          >
            <Download className="size-3.5" /> Unduh CSV
          </button>
        </div>
      </div>

      {showImport && (
        <div className="card space-y-3 p-4">
          <p className="text-xs font-medium">
            Tempel roster dari Excel/CSV (kolom: <code className="font-mono">nama, nomor, ukuran</code>):
          </p>
          <textarea
            rows={4}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={'nama,nomor,ukuran\nRAMA,9,L\nDINA,11,M'}
            className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5 font-mono text-xs"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={applyImport}
              className="min-h-9 cursor-pointer rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)]"
            >
              Terapkan ke Tabel
            </button>
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="min-h-9 cursor-pointer rounded-md border border-[var(--border)] px-3 text-xs"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2 text-xs font-mono">
        <span className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-1">
          Total: {rows.length} pcs
        </span>
        {summary.map((s) => (
          <span key={s.size} className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-1">
            {s.size}: {s.count}
          </span>
        ))}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] font-mono text-[10px] uppercase text-[var(--text-muted)]">
            <tr>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Napung</th>
              <th className="px-3 py-2">Nopung</th>
              <th className="px-3 py-2">Ukuran</th>
              <th className="px-3 py-2">Ukuran Press (+2 cm)</th>
              <th className="px-3 py-2">Hapus</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {evaluated.map((row, idx) => (
              <tr key={row.id}>
                <td className="px-3 py-2 font-mono">{idx + 1}</td>
                <td className="px-3 py-2">
                  <input
                    value={row.name}
                    onChange={(e) =>
                      setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, name: e.target.value } : r)))
                    }
                    className="min-h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2"
                  />
                  {row.warnings.length > 0 && (
                    <p className="mt-1 text-[10px] text-[var(--danger-fg)]">{row.warnings.join(' · ')}</p>
                  )}
                </td>
                <td className="px-3 py-2 w-24">
                  <input
                    value={row.number}
                    onChange={(e) =>
                      setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, number: e.target.value } : r)))
                    }
                    className="min-h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2"
                  />
                </td>
                <td className="px-3 py-2 w-28">
                  <Select
                    aria-label="Ukuran jersey"
                    size="sm"
                    value={row.normalizedSize}
                    onChange={(e) =>
                      setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, size: e.target.value } : r)))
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
                <td className="px-3 py-2 font-mono text-[11px] text-[var(--text-secondary)]">
                  {row.adjustedPressSize}
                </td>
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}
                    className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                    aria-label="Hapus baris"
                  >
                    <Trash2 className="size-4" />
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
