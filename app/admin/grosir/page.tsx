'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { applyBulkDiscount, DEFAULT_BULK_TIERS } from '../../../src/lib/bulk-discount';
import { estimateFinishingCost } from '../../../src/lib/finishing-cost';
import { estimateLanyardBatch } from '../../../src/lib/lanyard-calc';
import { planBannerEyelets } from '../../../src/lib/eyelet-planner';
import { estimateInkCost } from '../../../src/lib/ink-cost';
import { rupiah } from '../../../src/lib/format';

export default function AdminGrosirPage() {
  // 1. Diskon grosir + finishing
  const [unitPrice, setUnitPrice] = useState('25000');
  const [qty, setQty] = useState('50');
  const [widthCm, setWidthCm] = useState('300');
  const [heightCm, setHeightCm] = useState('100');
  const [mataAyam, setMataAyam] = useState(true);
  const [laminasi, setLaminasi] = useState(false);
  const [kissCut, setKissCut] = useState(false);
  const [dieCut, setDieCut] = useState(false);
  const [roundedCorner, setRoundedCorner] = useState(false);

  // 2. Lanyard batch
  const [lanyardQty, setLanyardQty] = useState('100');
  const [lanyardLength, setLanyardLength] = useState('90');
  const [includeIdCard, setIncludeIdCard] = useState(true);

  // 3. Tinta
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

  const areaM2 = ((Number(widthCm) || 0) / 100) * ((Number(heightCm) || 0) / 100) * Math.max(1, Number(qty) || 1);
  const inkResult = useMemo(
    () => estimateInkCost({ areaM2, coveragePercent: Number(inkCoverage) || 0 }),
    [areaM2, inkCoverage],
  );

  const grandTotal = bulkResult.total + finishingResult.total;

  return (
    <NextAdminShell title="Kalkulator Grosir">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Kalkulator Grosir &amp; Produksi</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Hitung cepat diskon kuantitas, biaya finishing, titik mata ayam spanduk, batch lanyard, dan estimasi tinta.
          </p>
        </div>

        {/* Tangga Diskon & Finishing */}
        <section className="card grid gap-6 p-6 lg:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-base font-semibold">1. Harga Grosir &amp; Finishing</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--text-muted)]">
                Harga Satuan (Rp)
                <input
                  type="number"
                  min={0}
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Kuantitas (pcs)
                <input
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Lebar (cm)
                <input
                  type="number"
                  min={1}
                  value={widthCm}
                  onChange={(e) => setWidthCm(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Tinggi (cm)
                <input
                  type="number"
                  min={1}
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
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
                  className={`min-h-11 cursor-pointer rounded-md border px-3 text-xs font-medium transition-colors ${
                    opt.checked
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  {opt.checked ? '✓ ' : ''}
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 font-mono text-[10px] text-[var(--text-muted)]">
              {DEFAULT_BULK_TIERS.slice()
                .reverse()
                .map((t) => (
                  <span
                    key={t.minQty}
                    className={`rounded border px-2 py-0.5 ${
                      bulkResult.discountPercent === t.discountPercent
                        ? 'border-[var(--accent)] text-[var(--accent)]'
                        : 'border-[var(--border)]'
                    }`}
                  >
                    ≥{t.minQty} pcs: -{t.discountPercent}%
                  </span>
                ))}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-5">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Diskon grosir</span>
                <span className="font-mono text-[var(--accent)]">-{bulkResult.discountPercent}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Harga satuan efektif</span>
                <span className="font-mono tabular-nums">{rupiah(bulkResult.discountedUnitPrice)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Subtotal cetak</span>
                <span className="font-mono tabular-nums">{rupiah(bulkResult.total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Hemat pelanggan</span>
                <span className="font-mono text-[var(--success-fg)] tabular-nums">{rupiah(bulkResult.savings)}</span>
              </div>
              {finishingResult.breakdown.map((b) => (
                <div key={b.label} className="flex justify-between text-xs text-[var(--text-muted)]">
                  <span>{b.label}</span>
                  <span className="font-mono tabular-nums">{rupiah(b.amount)}</span>
                </div>
              ))}
            </div>
            <div className="border-t border-[var(--border)] pt-3">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                Total Estimasi Grosir + Finishing
              </p>
              <p className="mt-1 font-mono text-3xl font-semibold text-[var(--accent)] tabular-nums">
                {rupiah(grandTotal)}
              </p>
            </div>
          </div>
        </section>

        {/* Perencana Mata Ayam & Tinta */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card space-y-3 p-6">
            <h2 className="text-base font-semibold">2. Rencana Mata Ayam Spanduk</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Menggunakan dimensi {widthCm || 0} × {heightCm || 0} cm dengan jarak maksimal 80 cm.
            </p>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Atas / Bawah</p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
                  {eyeletResult.topCount} / {eyeletResult.bottomCount}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Sisi Kiri/Kanan</p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{eyeletResult.sideCountEach}</p>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Total Lubang</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">
                  {eyeletResult.totalEyelets}
                </p>
              </div>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Jarak simetris horizontal: <strong className="font-mono">{eyeletResult.spacingHorizontalCm} cm</strong>
            </p>
          </section>

          <section className="card space-y-3 p-6">
            <h2 className="text-base font-semibold">3. Estimasi Konsumsi Tinta</h2>
            <div className="flex items-end gap-3">
              <label className="flex-1 text-xs text-[var(--text-muted)]">
                Coverage Tinta (%)
                <input
                  type="number"
                  min={0}
                  max={400}
                  value={inkCoverage}
                  onChange={(e) => setInkCoverage(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
                />
              </label>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-4 py-2 text-right">
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Luas Total</p>
                <p className="font-mono text-sm font-semibold tabular-nums">{areaM2.toFixed(2)} m²</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Tinta Terpakai</p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{inkResult.mlUsed} mL</p>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Biaya Tinta</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">
                  {rupiah(inkResult.totalCost)}
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Batch Lanyard & ID Card */}
        <section className="card grid gap-6 p-6 lg:grid-cols-2">
          <div className="space-y-3">
            <h2 className="text-base font-semibold">4. Batch Lanyard &amp; ID Card</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--text-muted)]">
                Jumlah Set
                <input
                  type="number"
                  min={1}
                  value={lanyardQty}
                  onChange={(e) => setLanyardQty(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Panjang Tali (cm)
                <input
                  type="number"
                  min={40}
                  value={lanyardLength}
                  onChange={(e) => setLanyardLength(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() => setIncludeIdCard((v) => !v)}
              className={`min-h-11 cursor-pointer rounded-md border px-3 text-xs font-medium transition-colors ${
                includeIdCard
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                  : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)]'
              }`}
            >
              {includeIdCard ? '✓ ' : ''}Sertakan ID Card PVC
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-sm">
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Pita Dibutuhkan</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums">{lanyardResult.ribbonMeters} m</p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Kait / Stopper</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums">
                {lanyardResult.hooksNeeded} / {lanyardResult.stoppersNeeded}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Kartu ID</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums">{lanyardResult.cardsNeeded} pcs</p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Estimasi Total</p>
              <p className="mt-1 font-mono text-lg font-semibold text-[var(--accent)] tabular-nums">
                {rupiah(lanyardResult.estimatedTotal)}
              </p>
            </div>
          </div>
        </section>
      </div>
    </NextAdminShell>
  );
}
