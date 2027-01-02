import { useMemo, useState } from 'react';
import { AppLink } from '../../lib/router';
import { CheckCircle2, AlertTriangle } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { Select } from '../../components/ui/Input';
import { evaluatePrintPreflight } from '../../lib/print-preflight';

export function PreflightPage() {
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
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-4xl space-y-8 py-10 md:py-14">
        <div className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            Preflight kualitas cetak
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)]">Cek Kelayakan Resolusi File (DPI)</h1>
          <p className="text-sm text-[var(--v2-text-muted)]">
            Pastikan file gambar/desain Anda tajam dan tidak pecah sebelum diunggah ke pesanan cetak.
          </p>
        </div>

        <div className="oc-card grid gap-6 p-6 md:grid-cols-2">
          <div className="space-y-4">
            <div>
              <span className="mb-1 block text-xs text-[var(--v2-text-faint)]">Jenis Cetakan</span>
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
              <label className="text-xs text-[var(--v2-text-faint)]">
                Lebar File (pixel)
                <input type="number" min={1} value={pxW} onChange={(e) => setPxW(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-faint)]">
                Tinggi File (pixel)
                <input type="number" min={1} value={pxH} onChange={(e) => setPxH(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-faint)]">
                Ukuran Cetak Lebar (cm)
                <input type="number" min={1} step="0.1" value={cmW} onChange={(e) => setCmW(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-faint)]">
                Ukuran Cetak Tinggi (cm)
                <input type="number" min={1} step="0.1" value={cmH} onChange={(e) => setCmH(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
            </div>
          </div>

          <div className="flex flex-col justify-center gap-4 rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-6">
            <div className="flex items-center gap-2">
              {ok ? (
                <CheckCircle2 className="size-5 text-[var(--v2-success-fg)]" aria-hidden="true" />
              ) : (
                <AlertTriangle className={`size-5 ${warn ? 'text-[var(--v2-warning-fg)]' : 'text-[var(--v2-danger-fg)]'}`} aria-hidden="true" />
              )}
              <span
                className={`font-mono text-sm font-semibold ${
                  ok ? 'text-[var(--v2-success-fg)]' : warn ? 'text-[var(--v2-warning-fg)]' : 'text-[var(--v2-danger-fg)]'
                }`}
              >
                {result.grade.replace('_', ' ')}
              </span>
            </div>
            <div>
              <p className="font-mono text-4xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                {result.effectiveDpi} DPI
              </p>
              <p className="mt-1 font-mono text-xs tabular-nums text-[var(--v2-text-faint)]">
                Horizontal {result.dpiX} DPI · Vertikal {result.dpiY} DPI
              </p>
            </div>
            <p className="text-sm text-[var(--v2-text-muted)]">{result.advice}</p>
            <p className="text-xs text-[var(--v2-text-faint)]">
              Rekomendasi ideal: <strong className="font-mono tabular-nums text-[var(--v2-text-base)]">{result.recommendedPxWidth} × {result.recommendedPxHeight} px</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <AppLink
            href="/order"
            className="oc-btn-contrast inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-semibold"
          >
            Unggah File &amp; Pesan
          </AppLink>
          <AppLink
            href="/ukuran"
            className="oc-btn-neutral inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-medium"
          >
            Lihat Standar Ukuran
          </AppLink>
        </div>
      </section>
          </main>
      <Footer />
    </div>
  );
}
