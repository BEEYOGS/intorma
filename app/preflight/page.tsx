'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, AlertTriangle } from '../../src/components/ui/d2-icons';
import { NextShell } from '../_components/NextShell';
import { Select } from '../../src/components/ui/Input';
import { evaluatePrintPreflight } from '../../src/lib/print-preflight';

export default function PreflightPage() {
  const [pxW, setPxW] = useState('2480');
  const [pxH, setPxH] = useState('3508');
  const [cmW, setCmW] = useState('21');
  const [cmH, setCmH] = useState('29.7');
  const [usage, setUsage] = useState<'indoor_a3' | 'outdoor_banner'>('indoor_a3');

  const result = useMemo(
    () =>
      evaluatePrintPreflight({
        pixelWidth: Number(pxW) || 1,
        pixelHeight: Number(pxH) || 1,
        targetWidthCm: Number(cmW) || 1,
        targetHeightCm: Number(cmH) || 1,
        usage,
      }),
    [pxW, pxH, cmW, cmH, usage],
  );

  const ok = result.grade === 'SIAP_CETAK';
  const warn = result.grade === 'CUKUP';

  return (
    <NextShell>
      <section className="shell max-w-4xl space-y-8 py-10 md:py-14">
        <div className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--accent)]">
            Preflight kualitas cetak
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Cek Kelayakan Resolusi File (DPI)</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Pastikan file gambar/desain Anda tajam dan tidak pecah sebelum diunggah ke pesanan cetak.
          </p>
        </div>

        <div className="card grid gap-6 p-6 md:grid-cols-2">
          <div className="space-y-4">
            <div>
              <span className="mb-1 block text-xs text-[var(--text-muted)]">Jenis Cetakan</span>
              <Select
                aria-label="Jenis cetakan"
                value={usage}
                onChange={(e) => setUsage(e.target.value as 'indoor_a3' | 'outdoor_banner')}
              >
                <option value="indoor_a3">Indoor / Stiker / Brosur / A3+ (ideal 300 DPI)</option>
                <option value="outdoor_banner">Outdoor / Spanduk / Baliho (ideal 100 DPI)</option>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--text-muted)]">
                Lebar File (pixel)
                <input type="number" min={1} value={pxW} onChange={(e) => setPxW(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Tinggi File (pixel)
                <input type="number" min={1} value={pxH} onChange={(e) => setPxH(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Ukuran Cetak Lebar (cm)
                <input type="number" min={1} step="0.1" value={cmW} onChange={(e) => setCmW(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Ukuran Cetak Tinggi (cm)
                <input type="number" min={1} step="0.1" value={cmH} onChange={(e) => setCmH(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
            </div>
          </div>

          <div className="flex flex-col justify-center gap-4 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-6">
            <div className="flex items-center gap-2">
              {ok ? (
                <CheckCircle2 className="size-5 text-[var(--success-fg)]" aria-hidden="true" />
              ) : (
                <AlertTriangle className={`size-5 ${warn ? 'text-[var(--warning-fg)]' : 'text-[var(--danger-fg)]'}`} aria-hidden="true" />
              )}
              <span
                className={`font-mono text-sm font-semibold ${
                  ok ? 'text-[var(--success-fg)]' : warn ? 'text-[var(--warning-fg)]' : 'text-[var(--danger-fg)]'
                }`}
              >
                {result.grade.replace('_', ' ')}
              </span>
            </div>
            <div>
              <p className="font-mono text-4xl font-semibold text-[var(--accent)] tabular-nums">
                {result.effectiveDpi} DPI
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Horizontal {result.dpiX} DPI · Vertikal {result.dpiY} DPI
              </p>
            </div>
            <p className="text-sm text-[var(--text-secondary)]">{result.advice}</p>
            <p className="text-xs text-[var(--text-muted)]">
              Rekomendasi ideal: <strong className="font-mono">{result.recommendedPxWidth} × {result.recommendedPxHeight} px</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/order"
            className="inline-flex min-h-11 items-center rounded-md bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--on-accent)]"
          >
            Unggah File &amp; Pesan
          </Link>
          <Link
            href="/ukuran"
            className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] px-5 text-sm font-medium hover:bg-[var(--surface-hover)]"
          >
            Lihat Standar Ukuran
          </Link>
        </div>
      </section>
    </NextShell>
  );
}
