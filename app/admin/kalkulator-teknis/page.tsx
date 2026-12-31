'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import {
  cmToPixels,
  computeBleedCanvas,
  estimatePaperWeightGrams,
  recommendedDpiByDistance,
} from '../../../src/lib/print-specs';

export default function AdminKalkulatorTeknisPage() {
  const [widthCm, setWidthCm] = useState('300');
  const [heightCm, setHeightCm] = useState('100');
  const [bleedCm, setBleedCm] = useState('5');
  const [distanceM, setDistanceM] = useState('3');
  const [gsm, setGsm] = useState('280');
  const [sheets, setSheets] = useState('1');

  const calc = useMemo(() => {
    const w = Number(widthCm) || 0;
    const h = Number(heightCm) || 0;
    const b = Number(bleedCm) || 0;
    const dist = Number(distanceM) || 1;
    const dpi = recommendedDpiByDistance(dist);
    const canvas = computeBleedCanvas({ widthCm: w, heightCm: h, bleedCm: b });
    return {
      dpi,
      canvas,
      pxW: cmToPixels(canvas.canvasWidthCm, dpi),
      pxH: cmToPixels(canvas.canvasHeightCm, dpi),
      areaM2: ((w * h) / 10_000).toFixed(2),
      weightG: estimatePaperWeightGrams({
        widthCm: canvas.canvasWidthCm,
        heightCm: canvas.canvasHeightCm,
        gsm: Number(gsm) || 0,
        sheets: Number(sheets) || 0,
      }),
    };
  }, [widthCm, heightCm, bleedCm, distanceM, gsm, sheets]);

  return (
    <NextAdminShell title="Kalkulator Teknis">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
          Kalkulator Teknis Pra-Cetak
        </h1>
        <p className="text-xs text-[var(--v2-text-muted)]">
          Hitung dimensi piksel optimal @DPI, kanvas total termasuk bleed/bangsi, luas m², dan estimasi berat bahan.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="oc-card grid gap-4 p-5 sm:grid-cols-2">
          <label className="text-xs text-[var(--v2-text-muted)]">
            Lebar Jadi (cm)
            <input
              type="number"
              min={1}
              value={widthCm}
              onChange={(e) => setWidthCm(e.target.value)}
              className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
            />
          </label>
          <label className="text-xs text-[var(--v2-text-muted)]">
            Tinggi Jadi (cm)
            <input
              type="number"
              min={1}
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
            />
          </label>
          <label className="text-xs text-[var(--v2-text-muted)]">
            Bleed / Bangsi per Sisi (cm)
            <input
              type="number"
              min={0}
              step="0.1"
              value={bleedCm}
              onChange={(e) => setBleedCm(e.target.value)}
              className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
            />
          </label>
          <div>
            <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Jarak Pandang</span>
            <Select
              aria-label="Jarak pandang"
              value={distanceM}
              onChange={(e) => setDistanceM(e.target.value)}
            >
              <option value="0.4">Dekat (&lt; 0.5 m — Brosur/Stiker)</option>
              <option value="1">Sedang (1 m — Poster/X-Banner)</option>
              <option value="3">Banner (2–3 m — Spanduk)</option>
              <option value="5">Jauh (4–6 m — Baliho kecil)</option>
              <option value="10">Sangat Jauh (&gt; 6 m — Billboard)</option>
            </Select>
          </div>
          <label className="text-xs text-[var(--v2-text-muted)]">
            Ketebalan Bahan (GSM)
            <input
              type="number"
              min={1}
              value={gsm}
              onChange={(e) => setGsm(e.target.value)}
              className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
            />
          </label>
          <label className="text-xs text-[var(--v2-text-muted)]">
            Jumlah Lembar / Pcs
            <input
              type="number"
              min={1}
              value={sheets}
              onChange={(e) => setSheets(e.target.value)}
              className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
            />
          </label>
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <div className="oc-card p-4">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              Rekomendasi DPI
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-accent)]">
              {calc.dpi} DPI
            </p>
          </div>
          <div className="oc-card p-4">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              Luas Bidang Jadi
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">
              {calc.areaM2} m²
            </p>
          </div>
          <div className="oc-card p-4 sm:col-span-2">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              Kanvas Total (termasuk Bleed / Bangsi)
            </p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">
              {calc.canvas.canvasWidthCm} × {calc.canvas.canvasHeightCm} cm
            </p>
            <p className="mt-1 font-mono text-xs tabular-nums text-[var(--v2-text-muted)]">
              Resolusi ekspor: {calc.pxW.toLocaleString('id-ID')} × {calc.pxH.toLocaleString('id-ID')} px
            </p>
          </div>
          <div className="oc-card p-4 sm:col-span-2">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              Estimasi Berat Bahan
            </p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">
              {calc.weightG >= 1000
                ? `${(calc.weightG / 1000).toFixed(2)} kg (${calc.weightG.toLocaleString('id-ID')} g)`
                : `${calc.weightG.toLocaleString('id-ID')} gram`}
            </p>
          </div>
        </section>
      </div>
    </NextAdminShell>
  );
}
