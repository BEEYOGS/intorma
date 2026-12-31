'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { calculateStickerSheet } from '../../../src/lib/sticker-sheet';
import { estimateAcrylicSign, type AcrylicThicknessMm } from '../../../src/lib/acrylic-sign';
import { calculateBooklet, type BindingType } from '../../../src/lib/booklet-calc';
import { estimateMugBatch } from '../../../src/lib/mug-sublim';
import { estimateCuttingSticker, type VinylMaterial } from '../../../src/lib/cutting-sticker';
import { estimateStampCost, type StampType } from '../../../src/lib/stamp-calc';
import { rupiah } from '../../../src/lib/format';

export default function AdminKertasPage() {
  const [stW, setStW] = useState('5');
  const [stH, setStH] = useState('5');
  const [stQty, setStQty] = useState('100');

  const [bkPages, setBkPages] = useState('24');
  const [bkQty, setBkQty] = useState('20');
  const [bkGsm, setBkGsm] = useState('120');
  const [bkBind, setBkBind] = useState<BindingType>('saddle_stitch');

  const [acW, setAcW] = useState('100');
  const [acH, setAcH] = useState('50');
  const [acMm, setAcMm] = useState<AcrylicThicknessMm>(3);
  const [acLed, setAcLed] = useState(true);
  const [acStandoff, setAcStandoff] = useState(true);

  const [mugQty, setMugQty] = useState('50');
  const [mugBox, setMugBox] = useState(true);

  const [cutW, setCutW] = useState('15');
  const [cutH, setCutH] = useState('10');
  const [cutQty, setCutQty] = useState('20');
  const [cutMat, setCutMat] = useState<VinylMaterial>('oracal');
  const [cutMask, setCutMask] = useState(true);

  const [stpW, setStpW] = useState('45');
  const [stpH, setStpH] = useState('20');
  const [stpType, setStpType] = useState<StampType>('flash');
  const [stpColors, setStpColors] = useState('2');

  const sticker = useMemo(
    () =>
      calculateStickerSheet({
        itemWidthCm: Number(stW) || 5,
        itemHeightCm: Number(stH) || 5,
        qty: Number(stQty) || 1,
      }),
    [stW, stH, stQty],
  );

  const booklet = useMemo(
    () =>
      calculateBooklet({
        pages: Number(bkPages) || 4,
        qty: Number(bkQty) || 1,
        paperGsm: Number(bkGsm) || 120,
        binding: bkBind,
      }),
    [bkPages, bkQty, bkGsm, bkBind],
  );

  const acrylic = useMemo(
    () =>
      estimateAcrylicSign({
        widthCm: Number(acW) || 50,
        heightCm: Number(acH) || 30,
        thicknessMm: acMm,
        withLed: acLed,
        withStandoffs: acStandoff,
      }),
    [acW, acH, acMm, acLed, acStandoff],
  );

  const mug = useMemo(
    () => estimateMugBatch({ qty: Number(mugQty) || 1, withIndividualBox: mugBox }),
    [mugQty, mugBox],
  );

  const cutting = useMemo(
    () =>
      estimateCuttingSticker({
        widthCm: Number(cutW) || 10,
        heightCm: Number(cutH) || 10,
        qty: Number(cutQty) || 1,
        material: cutMat,
        withMasking: cutMask,
        withWeeding: true,
      }),
    [cutW, cutH, cutQty, cutMat, cutMask],
  );

  const stamp = useMemo(
    () =>
      estimateStampCost({
        widthMm: Number(stpW) || 30,
        heightMm: Number(stpH) || 20,
        type: stpType,
        colors: Number(stpColors) || 1,
      }),
    [stpW, stpH, stpType, stpColors],
  );

  const toggleClass = (on: boolean) =>
    `min-h-9 cursor-pointer rounded-[4px] border-[0.5px] px-3 text-xs font-medium transition-colors ${
      on
        ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]'
        : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]'
    }`;

  return (
    <NextAdminShell title="Kalkulator Offset & Merch">
      <div className="space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Kalkulator Offset, Signage &amp; Merch
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)]">
            Alat hitung terpadu untuk stiker A3+, booklet/katalog, akrilik LED, mug sublimasi, cutting vinyl, dan stempel flash.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              1. Layout Stiker Lembar A3+
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Lebar (cm)
                <input
                  type="number"
                  min={1}
                  value={stW}
                  onChange={(e) => setStW(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Tinggi (cm)
                <input
                  type="number"
                  min={1}
                  value={stH}
                  onChange={(e) => setStH(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Qty (pcs)
                <input
                  type="number"
                  min={1}
                  value={stQty}
                  onChange={(e) => setStQty(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-center">
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                  Isi / A3+
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {sticker.perSheet}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                  Butuh Lembar
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {sticker.sheetsNeeded}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                  Estimasi
                </p>
                <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--v2-text-accent)]">
                  {rupiah(sticker.estimatedCost)}
                </p>
              </div>
            </div>
            <p className="text-xs tabular-nums text-[var(--v2-text-faint)]">
              Grid {sticker.cols}×{sticker.rows} ({sticker.orientation}) · Waste{' '}
              {sticker.wastePercent}% · Sisa bonus {sticker.leftoverPcs} pcs.
            </p>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              2. Booklet / Katalog &amp; Tebal Punggung
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Jumlah Halaman
                <input
                  type="number"
                  min={4}
                  value={bkPages}
                  onChange={(e) => setBkPages(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Qty Buku
                <input
                  type="number"
                  min={1}
                  value={bkQty}
                  onChange={(e) => setBkQty(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Gramasi Isi (GSM)
                <input
                  type="number"
                  min={60}
                  value={bkGsm}
                  onChange={(e) => setBkGsm(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Jenis Jilid</span>
                <Select
                  aria-label="Jenis jilid"
                  value={bkBind}
                  onChange={(e) => setBkBind(e.target.value as BindingType)}
                >
                  <option value="saddle_stitch">Staples Tengah (Saddle Stitch)</option>
                  <option value="perfect_bind">Lem Panas (Perfect Bind)</option>
                  <option value="spiral">Spiral Kawat</option>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-center">
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                  Hal. Efektif
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {booklet.normalizedPages}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                  Tebal Spine
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-accent)]">
                  {booklet.spineWidthMm} mm
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                  Total Berat
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {booklet.totalWeightKg} kg
                </p>
              </div>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              3. Signage / Neon Box Akrilik
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Lebar (cm)
                <input
                  type="number"
                  min={5}
                  value={acW}
                  onChange={(e) => setAcW(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Tinggi (cm)
                <input
                  type="number"
                  min={5}
                  value={acH}
                  onChange={(e) => setAcH(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Tebal</span>
                <Select
                  aria-label="Ketebalan akrilik"
                  value={String(acMm)}
                  onChange={(e) => setAcMm(Number(e.target.value) as AcrylicThicknessMm)}
                >
                  <option value="2">2 mm</option>
                  <option value="3">3 mm</option>
                  <option value="5">5 mm</option>
                  <option value="8">8 mm</option>
                  <option value="10">10 mm</option>
                </Select>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setAcLed((v) => !v)}
                className={toggleClass(acLed)}
              >
                {acLed ? '✓ ' : ''}LED + Adaptor
              </button>
              <button
                type="button"
                onClick={() => setAcStandoff((v) => !v)}
                className={toggleClass(acStandoff)}
              >
                {acStandoff ? '✓ ' : ''}Pen Iklan
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
              <div className="text-xs tabular-nums text-[var(--v2-text-muted)]">
                Luas {acrylic.areaM2} m² · LED {acrylic.ledMeters} m ({acrylic.estimatedWatts}W) ·{' '}
                {acrylic.standoffCount} pen
              </div>
              <p className="shrink-0 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {rupiah(acrylic.grandTotal)}
              </p>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              4. Batch Mug Sublimasi
            </h2>
            <div className="flex flex-wrap items-end gap-2.5">
              <label className="min-w-[140px] flex-1 text-xs text-[var(--v2-text-muted)]">
                Jumlah Mug (pcs)
                <input
                  type="number"
                  min={1}
                  value={mugQty}
                  onChange={(e) => setMugQty(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <button
                type="button"
                onClick={() => setMugBox((v) => !v)}
                className={toggleClass(mugBox)}
              >
                {mugBox ? '✓ ' : ''}Box Satuan
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-center">
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                  Kertas A4
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {mug.sublimSheetsA4}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                  Waktu Press
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {mug.pressMinutesTotal} mnt
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">Total</p>
                <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--v2-text-accent)]">
                  {rupiah(mug.totalPrice)}
                </p>
              </div>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              5. Cutting Sticker Vinyl / Oracal
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Lebar (cm)
                <input
                  type="number"
                  min={2}
                  value={cutW}
                  onChange={(e) => setCutW(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Tinggi (cm)
                <input
                  type="number"
                  min={2}
                  value={cutH}
                  onChange={(e) => setCutH(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Qty
                <input
                  type="number"
                  min={1}
                  value={cutQty}
                  onChange={(e) => setCutQty(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Bahan</span>
                <Select
                  aria-label="Bahan vinyl"
                  value={cutMat}
                  onChange={(e) => setCutMat(e.target.value as VinylMaterial)}
                >
                  <option value="vinyl_standar">Vinyl Standar</option>
                  <option value="oracal">Oracal 651</option>
                  <option value="scotlite_reflektif">Scotlite</option>
                  <option value="sandblast">Sandblast</option>
                </Select>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
              <button
                type="button"
                onClick={() => setCutMask((v) => !v)}
                className={toggleClass(cutMask)}
              >
                {cutMask ? '✓ ' : ''}Masking
              </button>
              <div className="text-right">
                <p className="text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                  {cutting.rollMetersUsed} m lari · {cutting.areaM2} m²
                </p>
                <p className="font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-accent)]">
                  {rupiah(cutting.totalCost)}
                </p>
              </div>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              6. Stempel Flash &amp; Kayu
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Lebar (mm)
                <input
                  type="number"
                  min={10}
                  value={stpW}
                  onChange={(e) => setStpW(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Tinggi (mm)
                <input
                  type="number"
                  min={10}
                  value={stpH}
                  onChange={(e) => setStpH(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Tipe</span>
                <Select
                  aria-label="Tipe stempel"
                  value={stpType}
                  onChange={(e) => setStpType(e.target.value as StampType)}
                >
                  <option value="flash">Flash Otomatis</option>
                  <option value="kayu">Stempel Kayu</option>
                </Select>
              </div>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Warna (1–3)
                <input
                  type="number"
                  min={1}
                  max={3}
                  value={stpColors}
                  onChange={(e) => setStpColors(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="flex items-center justify-between rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
              <p className="text-xs text-[var(--v2-text-muted)]">
                Kelas ukuran: <strong className="text-[var(--v2-text-base)]">{stamp.sizeTier}</strong>
              </p>
              <p className="font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {rupiah(stamp.totalPrice)}
              </p>
            </div>
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
