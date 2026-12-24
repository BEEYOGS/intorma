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
    <div className="flex flex-col gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
          {label}
        </span>
        <DatePicker
          size="sm"
          value={from}
          max={to || undefined}
          onChange={onFromChange}
          aria-label="Dari tanggal"
          className="w-36"
        />
        <span aria-hidden="true" className="text-xs text-[var(--text-muted)]">
          –
        </span>
        <DatePicker
          size="sm"
          value={to}
          min={from || undefined}
          onChange={onToChange}
          aria-label="Sampai tanggal"
          className="w-36"
        />
        {active && (
          <button
            type="button"
            onClick={() => {
              onFromChange('');
              onToChange('');
            }}
            className="comfort-target inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <X aria-hidden="true" className="size-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 sm:justify-end">
        <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
          {count} baris
        </span>
        <Button
          size="sm"
          variant="secondary"
          onClick={onExport}
          disabled={disabled || count === 0}
          title={count === 0 ? 'Tidak ada data untuk diekspor' : 'Unduh laporan sebagai CSV'}
        >
          <Download aria-hidden="true" className="size-3.5" />
          <span>Ekspor CSV</span>
        </Button>
      </div>
    </div>
  );
}
