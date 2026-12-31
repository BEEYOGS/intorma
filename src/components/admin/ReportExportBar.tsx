import React from 'react';
import { Download, X } from '../ui/d2-icons';
import { Button } from '../ui/Button';
import { DatePicker } from '../ui/DatePicker';

interface ReportExportBarProps {
  from: string;
  to: string;
  count: number;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  onExport: () => void;
  disabled?: boolean;
  label?: string;
}

/**
 * Bar filter rentang tanggal + tombol ekspor CSV untuk laporan admin.
 * Data yang diekspor mengikuti baris yang sedang tampil (termasuk filter status
 * dan pencarian) lalu dipersempit lagi dengan rentang tanggal di sini.
 */
export function ReportExportBar({
  from,
  to,
  count,
  onFromChange,
  onToChange,
  onExport,
  disabled = false,
  label = 'Rentang tanggal laporan',
}: ReportExportBarProps) {
  const active = Boolean(from || to);

  return (
    <div className="flex flex-col gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="w-full font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--v2-text-faint)] sm:w-auto">
          {label}
        </span>
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-none">
          <DatePicker
            size="sm"
            value={from}
            max={to || undefined}
            onChange={onFromChange}
            aria-label="Dari tanggal"
            className="min-w-0 flex-1 sm:w-36 sm:flex-none"
          />
          <span aria-hidden="true" className="shrink-0 text-xs text-[var(--v2-text-faint)]">
            –
          </span>
          <DatePicker
            size="sm"
            value={to}
            min={from || undefined}
            onChange={onToChange}
            aria-label="Sampai tanggal"
            className="min-w-0 flex-1 sm:w-36 sm:flex-none"
          />
        </div>
        {active && (
          <button
            type="button"
            onClick={() => {
              onFromChange('');
              onToChange('');
            }}
            className="oc-btn oc-btn-ghost h-8 px-2 text-xs"
          >
            <X aria-hidden="true" className="size-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t-[0.5px] border-[var(--v2-border-muted)] pt-2.5 sm:justify-end sm:border-t-0 sm:pt-0">
        <span className="font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
          {count} baris
        </span>
        <Button
          size="sm"
          variant="secondary"
          onClick={onExport}
          disabled={disabled || count === 0}
          title={count === 0 ? 'Tidak ada data untuk diekspor' : 'Unduh laporan sebagai CSV'}
          className="h-8 min-h-8 px-3 py-0 text-xs"
        >
          <Download aria-hidden="true" className="size-3.5" />
          <span>Ekspor CSV</span>
        </Button>
      </div>
    </div>
  );
}
