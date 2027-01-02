'use client';

import { useMemo, useState } from 'react';
import { Copy, Download } from '../../../src/components/ui/d2-icons';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { copyText } from '../../../src/lib/clipboard';
import { Select } from '../../../src/components/ui/Input';

type Format = 'csv' | 'tsv' | 'json';

function parseDelimited(input: string, sep: string): Record<string, string>[] {
  const lines = input
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(sep).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cols = line.split(sep);
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      if (h) obj[h] = String(cols[i] ?? '').trim();
    });
    return obj;
  });
}

function serializeRows(rows: Record<string, string>[], format: Format): string {
  if (rows.length === 0) return '';
  if (format === 'json') return JSON.stringify(rows, null, 2);
  const sep = format === 'tsv' ? '\t' : ',';
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(sep),
    ...rows.map((r) => headers.map((h) => String(r[h] ?? '')).join(sep)),
  ];
  return lines.join('\n');
}

export default function AdminKonversiPage() {
  const [inputFormat, setInputFormat] = useState<Format>('csv');
  const [outputFormat, setOutputFormat] = useState<Format>('json');
  const [input, setInput] = useState('nama,nomor,ukuran\nBudi,10,L\nSiti,7,M\nAndi,12,XL');
  const [copied, setCopied] = useState(false);

  const { rows, output, error } = useMemo(() => {
    try {
      const trimmed = input.trim();
      if (!trimmed) return { rows: [] as Record<string, string>[], output: '', error: '' };
      let parsed: Record<string, string>[] = [];
      if (inputFormat === 'json') {
        const raw = JSON.parse(trimmed);
        parsed = Array.isArray(raw) ? raw : [raw];
      } else {
        parsed = parseDelimited(trimmed, inputFormat === 'tsv' ? '\t' : ',');
      }
      return { rows: parsed, output: serializeRows(parsed, outputFormat), error: '' };
    } catch (err) {
      return {
        rows: [] as Record<string, string>[],
        output: '',
        error: err instanceof Error ? err.message : 'Format input tidak valid.',
      };
    }
  }, [input, inputFormat, outputFormat]);

  const handleCopy = async () => {
    const result = await copyText(output);
    if (result.ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const handleDownload = () => {
    if (!output) return;
    const blob = new Blob([output], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `intorma-konversi.${outputFormat}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <NextAdminShell title="Konversi Data">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
          Konversi Data Produksi
        </h1>
        <p className="text-xs text-[var(--v2-text-muted)]">
          Ubah data roster Jersey / ID Card / Stiker Nama antar format CSV, TSV, dan JSON secara instan.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-40">
          <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Format Input</span>
          <Select
            aria-label="Format input"
            size="sm"
            value={inputFormat}
            onChange={(e) => setInputFormat(e.target.value as Format)}
          >
            <option value="csv">CSV (koma)</option>
            <option value="tsv">TSV (tab/Excel)</option>
            <option value="json">JSON</option>
          </Select>
        </div>
        <div className="w-40">
          <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Format Output</span>
          <Select
            aria-label="Format output"
            size="sm"
            value={outputFormat}
            onChange={(e) => setOutputFormat(e.target.value as Format)}
          >
            <option value="json">JSON</option>
            <option value="csv">CSV (koma)</option>
            <option value="tsv">TSV (tab/Excel)</option>
          </Select>
        </div>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            disabled={!output}
            className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium disabled:opacity-50"
          >
            <Copy className="size-3.5" /> {copied ? 'Tersalin!' : 'Salin'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!output}
            className="oc-btn oc-btn-contrast min-h-9 rounded-[4px] px-3 text-xs font-semibold disabled:opacity-50"
          >
            <Download className="size-3.5" /> Unduh
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[6px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2 text-xs text-[var(--v2-danger-fg)]"
        >
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-1.5">
          <span className="font-mono text-[10px] uppercase tracking-wide tabular-nums text-[var(--v2-text-faint)]">
            Input ({rows.length} baris terdeteksi)
          </span>
          <textarea
            rows={12}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-label="Data sumber untuk dikonversi"
            className="oc-input oc-chat-scrollbar w-full rounded-[6px] p-3 font-mono text-xs"
          />
        </div>
        <div className="space-y-1.5">
          <span className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
            Output ({outputFormat.toUpperCase()})
          </span>
          <textarea
            rows={12}
            readOnly
            value={output}
            aria-label="Hasil konversi data"
            className="oc-chat-scrollbar w-full rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] p-3 font-mono text-xs text-[var(--v2-text-muted)]"
          />
        </div>
      </div>
    </NextAdminShell>
  );
}
