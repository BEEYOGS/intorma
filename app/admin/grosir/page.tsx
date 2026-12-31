'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { applyBulkDiscount, DEFAULT_BULK_TIERS } from '../../../src/lib/bulk-discount';
import { estimateFinishingCost } from '../../../src/lib/finishing-cost';
import { estimateLanyardBatch } from '../../../src/lib/lanyard-calc';
import { planBannerEyelets } from '../../../src/lib/eyelet-planner';
import { estimateInkCost } from '../../../src/lib/ink-cost';
import { digitsOnly, formatIdInput, rupiah } from '../../../src/lib/format';

export default function AdminGrosirPage() {
  const [unitPrice, setUnitPrice] = useState('25000');
  const [qty, setQty] = useState('50');
  const [widthCm, setWidthCm] = useState('300');
  const [heightCm, setHeightCm] = useState('100');
  const [mataAyam, setMataAyam] = useState(true);
  const [laminasi, setLaminasi] = useState(false);
  const [kissCut, setKissCut] = useState(false);
  const [dieCut, setDieCut] = useState(false);
  const [roundedCorner, setRoundedCorner] = useState(false);

  const [lanyardQty, setLanyardQty] = useState('100');
  const [lanyardLength, setLanyardLength] = useState('90');
  const [includeIdCard, setIncludeIdCard] = useState(true);

  const [inkCoverage, setInkCoverage] = useState('120');

  const bulkResult = useMemo(
    () => applyBulkDiscount(Number(unitPrice) || 0, Number(qty) || 1),
    [unitPrice, qty],
  );

  const finishingResult = useMemo(
    () =>
      estimateFinishingCost({
        widthCm: Number(widthCm) || 0,
        heightCm: Number(heightCm) || 0,
        qty: Number(qty) || 1,
        options: { mataAyam, laminasi, kissCut, dieCut, roundedCorner },
      }),
    [widthCm, heightCm, qty, mataAyam, laminasi, kissCut, dieCut, roundedCorner],
  );

  const eyeletResult = useMemo(
    () =>
      planBannerEyelets({
        widthCm: Number(widthCm) || 20,
        heightCm: Number(heightCm) || 20,
      }),
    [widthCm, heightCm],
  );

  const lanyardResult = useMemo(
    () =>
      estimateLanyardBatch({
        qty: Number(lanyardQty) || 1,
        lengthCm: Number(lanyardLength) || 90,
        includeIdCard,
      }),
    [lanyardQty, lanyardLength, includeIdCard],
  );

  const areaM2 =
    ((Number(widthCm) || 0) / 100) *
    ((Number(heightCm) || 0) / 100) *
    Math.max(1, Number(qty) || 1);
  const inkResult = useMemo(
    () => estimateInkCost({ areaM2, coveragePercent: Number(inkCoverage) || 0 }),
    [areaM2, inkCoverage],
  );

  const grandTotal = bulkResult.total + finishingResult.total;

  return (
    <NextAdminShell title="Kalkulator Grosir">
      <div className="space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Kalkulator Grosir &amp; Produksi
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)]">
            Hitung cepat diskon kuantitas, biaya finishing, titik mata ayam spanduk, batch lanyard, dan estimasi tinta.
          </p>
        </div>

        <section className="oc-card grid gap-5 p-5 lg:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              1. Harga Grosir &amp; Finishing
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Harga Satuan (Rp)
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(unitPrice)}
                  onChange={(e) => setUnitPrice(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Kuantitas (pcs)
                <input
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Lebar (cm)
                <input
                  type="number"
                  min={1}
                  value={widthCm}
                  onChange={(e) => setWidthCm(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Tinggi (cm)
                <input
                  type="number"
                  min={1}
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {[
                { label: 'Mata Ayam', checked: mataAyam, set: setMataAyam },
                { label: 'Laminasi', checked: laminasi, set: setLaminasi },
                { label: 'Kiss Cut', checked: kissCut, set: setKissCut },
                { label: 'Die Cut', checked: dieCut, set: setDieCut },
                { label: 'Rounded Corner', checked: roundedCorner, set: setRoundedCorner },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => opt.set((v) => !v)}
                  className={`min-h-9 cursor-pointer rounded-[4px] border-[0.5px] px-3 text-xs font-medium transition-colors ${
                    opt.checked
                      ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]'
                      : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]'
                  }`}
                >
                  {opt.checked ? '✓ ' : ''}
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5 font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
              {DEFAULT_BULK_TIERS.slice()
                .reverse()
                .map((t) => (
                  <span
                    key={t.minQty}
                    className={`rounded-[4px] border-[0.5px] px-2 py-0.5 ${
                      bulkResult.discountPercent === t.discountPercent
                        ? 'border-[var(--v2-info-border)] text-[var(--v2-text-accent)]'
                        : 'border-[var(--v2-border-muted)]'
                    }`}
                  >
                    ≥{t.minQty} pcs: -{t.discountPercent}%
                  </span>
                ))}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4">
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--v2-text-muted)]">Diskon grosir</span>
                <span className="font-mono tabular-nums text-[var(--v2-text-accent)]">
                  -{bulkResult.discountPercent}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--v2-text-muted)]">Harga satuan efektif</span>
                <span className="font-mono tabular-nums text-[var(--v2-text-base)]">
                  {rupiah(bulkResult.discountedUnitPrice)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--v2-text-muted)]">Subtotal cetak</span>
                <span className="font-mono tabular-nums text-[var(--v2-text-base)]">
                  {rupiah(bulkResult.total)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--v2-text-muted)]">Hemat pelanggan</span>
                <span className="font-mono tabular-nums text-[var(--v2-success-fg)]">
                  {rupiah(bulkResult.savings)}
                </span>
              </div>
              {finishingResult.breakdown.map((b) => (
                <div key={b.label} className="flex justify-between text-[var(--v2-text-faint)]">
                  <span>{b.label}</span>
                  <span className="font-mono tabular-nums">{rupiah(b.amount)}</span>
                </div>
              ))}
            </div>
            <div className="border-t-[0.5px] border-[var(--v2-border-muted)] pt-3">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Total Estimasi Grosir + Finishing
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {rupiah(grandTotal)}
              </p>
            </div>
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="oc-card space-y-3 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              2. Rencana Mata Ayam Spanduk
            </h2>
            <p className="text-xs tabular-nums text-[var(--v2-text-muted)]">
              Menggunakan dimensi {widthCm || 0} × {heightCm || 0} cm dengan jarak maksimal 80 cm.
            </p>
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3">
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                  Atas / Bawah
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {eyeletResult.topCount} / {eyeletResult.bottomCount}
                </p>
              </div>
              <div className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3">
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                  Sisi Kiri/Kanan
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {eyeletResult.sideCountEach}
                </p>
              </div>
              <div className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3">
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                  Total Lubang
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-accent)]">
                  {eyeletResult.totalEyelets}
                </p>
              </div>
            </div>
            <p className="text-xs tabular-nums text-[var(--v2-text-faint)]">
              Jarak simetris horizontal:{' '}
              <strong className="font-mono text-[var(--v2-text-base)]">
                {eyeletResult.spacingHorizontalCm} cm
              </strong>
            </p>
          </section>

          <section className="oc-card space-y-3 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              3. Estimasi Konsumsi Tinta
            </h2>
            <div className="flex items-end gap-3">
              <label className="flex-1 text-xs text-[var(--v2-text-muted)]">
                Coverage Tinta (%)
                <input
                  type="number"
                  min={0}
                  max={400}
                  value={inkCoverage}
                  onChange={(e) => setInkCoverage(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <div className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-4 py-2 text-right">
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                  Luas Total
                </p>
                <p className="font-mono text-sm font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {areaM2.toFixed(2)} m²
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3">
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                  Tinta Terpakai
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {inkResult.mlUsed} mL
                </p>
              </div>
              <div className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3">
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                  Biaya Tinta
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-accent)]">
                  {rupiah(inkResult.totalCost)}
                </p>
              </div>
            </div>
          </section>
        </div>

        <section className="oc-card grid gap-5 p-5 lg:grid-cols-2">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              4. Batch Lanyard &amp; ID Card
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Jumlah Set
                <input
                  type="number"
                  min={1}
                  value={lanyardQty}
                  onChange={(e) => setLanyardQty(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Panjang Tali (cm)
                <input
                  type="number"
                  min={40}
                  value={lanyardLength}
                  onChange={(e) => setLanyardLength(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() => setIncludeIdCard((v) => !v)}
              className={`min-h-9 cursor-pointer rounded-[4px] border-[0.5px] px-3 text-xs font-medium transition-colors ${
                includeIdCard
                  ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]'
                  : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)]'
              }`}
            >
              {includeIdCard ? '✓ ' : ''}Sertakan ID Card PVC
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4 text-sm">
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                Pita Dibutuhkan
              </p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                {lanyardResult.ribbonMeters} m
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                Kait / Stopper
              </p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                {lanyardResult.hooksNeeded} / {lanyardResult.stoppersNeeded}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                Kartu ID
              </p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                {lanyardResult.cardsNeeded} pcs
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                Estimasi Total
              </p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {rupiah(lanyardResult.estimatedTotal)}
              </p>
            </div>
          </div>
        </section>
      </div>
    </NextAdminShell>
  );
}
