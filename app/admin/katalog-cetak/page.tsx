'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { estimateCalendarOrder, type CalendarKind } from '../../../src/lib/calendar-print';
import { estimatePaperBag, type PaperBagMaterial } from '../../../src/lib/paper-bag';
import { estimateNameCard } from '../../../src/lib/namecard-calc';
import { estimateBrochure } from '../../../src/lib/brochure-calc';
import { estimateInvitationOrCert } from '../../../src/lib/inv-card';
import { calculateTaxInvoice } from '../../../src/lib/tax-invoice';
import { digitsOnly, formatIdInput, rupiah } from '../../../src/lib/format';

export default function AdminKatalogCetakPage() {
  const [calKind, setCalKind] = useState<CalendarKind>('meja_spiral');
  const [calSheets, setCalSheets] = useState<'3' | '4' | '6' | '7' | '12'>('7');
  const [calQty, setCalQty] = useState('100');

  const [pbMat, setPbMat] = useState<PaperBagMaterial>('ivory_230');
  const [pbSize, setPbSize] = useState<'kecil' | 'sedang' | 'besar'>('sedang');
  const [pbQty, setPbQty] = useState('200');
  const [pbRibbon, setPbRibbon] = useState(true);

  const [ncBoxes, setNcBoxes] = useState('5');
  const [ncDouble, setNcDouble] = useState(true);
  const [ncLam, setNcLam] = useState(true);
  const [ncRound, setNcRound] = useState(false);

  const [brSize, setBrSize] = useState<'a5' | 'a4'>('a5');
  const [brQty, setBrQty] = useState('500');
  const [brDouble, setBrDouble] = useState(true);
  const [brFold, setBrFold] = useState<'none' | 'bi_fold' | 'tri_fold'>('bi_fold');

  const [invKind, setInvKind] = useState<'undangan' | 'sertifikat'>('sertifikat');
  const [invQty, setInvQty] = useState('100');
  const [invFoil, setInvFoil] = useState(true);

  const [taxAmount, setTaxAmount] = useState('2500000');
  const [taxIncluded, setTaxIncluded] = useState(false);
  const [taxPph, setTaxPph] = useState(true);

  const cal = useMemo(
    () =>
      estimateCalendarOrder({
        kind: calKind,
        sheets: Number(calSheets) as 3 | 4 | 6 | 7 | 12,
        qty: Number(calQty) || 1,
      }),
    [calKind, calSheets, calQty],
  );
  const pb = useMemo(
    () =>
      estimatePaperBag({
        material: pbMat,
        qty: Number(pbQty) || 50,
        size: pbSize,
        withRibbonHandle: pbRibbon,
      }),
    [pbMat, pbQty, pbSize, pbRibbon],
  );
  const nc = useMemo(
    () =>
      estimateNameCard({
        boxes: Number(ncBoxes) || 1,
        doubleSided: ncDouble,
        withLamination: ncLam,
        roundedCorner: ncRound,
      }),
    [ncBoxes, ncDouble, ncLam, ncRound],
  );
  const br = useMemo(
    () =>
      estimateBrochure({
        size: brSize,
        qty: Number(brQty) || 50,
        doubleSided: brDouble,
        fold: brFold,
      }),
    [brSize, brQty, brDouble, brFold],
  );
  const inv = useMemo(
    () =>
      estimateInvitationOrCert({
        kind: invKind,
        qty: Number(invQty) || 10,
        withGoldFoil: invFoil,
      }),
    [invKind, invQty, invFoil],
  );
  const tax = useMemo(
    () =>
      calculateTaxInvoice({
        amount: Number(taxAmount) || 0,
        ppnRatePercent: 11,
        ppnIncluded: taxIncluded,
        applyPph23: taxPph,
      }),
    [taxAmount, taxIncluded, taxPph],
  );

  const toggleClass = (on: boolean) =>
    `min-h-9 cursor-pointer rounded-[4px] border-[0.5px] px-3 text-xs font-medium transition-colors ${
      on
        ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]'
        : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]'
    }`;

  return (
    <NextAdminShell title="Produk Komersial & Pajak">
      <div className="space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Kalender, Paper Bag, Kartu Nama, Brosur &amp; Pajak
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)]">
            Kalkulator cepat untuk produk komersial kantoran/event dan simulasi pajak faktur instansi (PPN 11% &amp; PPh 23).
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              1. Kalender Dinding &amp; Meja
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Model</span>
                <Select
                  aria-label="Model kalender"
                  value={calKind}
                  onChange={(e) => setCalKind(e.target.value as CalendarKind)}
                >
                  <option value="meja_spiral">Meja Spiral</option>
                  <option value="dinding_spiral">Dinding Spiral</option>
                  <option value="dinding_klem">Dinding Klem</option>
                </Select>
              </div>
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Lembar</span>
                <Select
                  aria-label="Jumlah lembar"
                  value={calSheets}
                  onChange={(e) => setCalSheets(e.target.value as '3' | '4' | '6' | '7' | '12')}
                >
                  <option value="3">3 lbr</option>
                  <option value="4">4 lbr</option>
                  <option value="6">6 lbr</option>
                  <option value="7">7 lbr</option>
                  <option value="12">12 lbr</option>
                </Select>
              </div>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Qty
                <input
                  type="number"
                  min={1}
                  value={calQty}
                  onChange={(e) => setCalQty(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
              <p className="text-xs tabular-nums text-[var(--v2-text-muted)]">
                {rupiah(cal.unitPrice)}/pcs · Diskon {cal.discountPercent}% · {cal.estimatedWeightKg} kg
              </p>
              <p className="shrink-0 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {rupiah(cal.totalPrice)}
              </p>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              2. Paper Bag Custom
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Bahan</span>
                <Select
                  aria-label="Bahan paper bag"
                  value={pbMat}
                  onChange={(e) => setPbMat(e.target.value as PaperBagMaterial)}
                >
                  <option value="kraft_coklat">Kraft Coklat</option>
                  <option value="ivory_230">Ivory 230g</option>
                </Select>
              </div>
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Ukuran</span>
                <Select
                  aria-label="Ukuran paper bag"
                  value={pbSize}
                  onChange={(e) => setPbSize(e.target.value as 'kecil' | 'sedang' | 'besar')}
                >
                  <option value="kecil">Kecil</option>
                  <option value="sedang">Sedang</option>
                  <option value="besar">Besar</option>
                </Select>
              </div>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Qty (≥50)
                <input
                  type="number"
                  min={50}
                  value={pbQty}
                  onChange={(e) => setPbQty(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
              <button
                type="button"
                onClick={() => setPbRibbon((v) => !v)}
                className={toggleClass(pbRibbon)}
              >
                {pbRibbon ? '✓ ' : ''}Tali Pita
              </button>
              <div className="text-right">
                <p className="text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                  {rupiah(pb.unitPrice)}/pcs + pond {rupiah(pb.pondFee)}
                </p>
                <p className="font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-accent)]">
                  {rupiah(pb.totalPrice)}
                </p>
              </div>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              3. Kartu Nama (Box isi 100)
            </h2>
            <div className="flex flex-wrap items-end gap-2.5">
              <label className="w-28 text-xs text-[var(--v2-text-muted)]">
                Jumlah Box
                <input
                  type="number"
                  min={1}
                  value={ncBoxes}
                  onChange={(e) => setNcBoxes(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              {[
                { label: '2 Sisi', on: ncDouble, set: setNcDouble },
                { label: 'Laminasi', on: ncLam, set: setNcLam },
                { label: 'Rounded', on: ncRound, set: setNcRound },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => opt.set((v) => !v)}
                  className={toggleClass(opt.on)}
                >
                  {opt.on ? '✓ ' : ''}
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
              <p className="text-xs tabular-nums text-[var(--v2-text-muted)]">
                {nc.totalPcs} pcs · {rupiah(nc.pricePerBox)}/box
              </p>
              <p className="font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {rupiah(nc.totalPrice)}
              </p>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              4. Brosur &amp; Flyer
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Ukuran</span>
                <Select
                  aria-label="Ukuran brosur"
                  value={brSize}
                  onChange={(e) => setBrSize(e.target.value as 'a5' | 'a4')}
                >
                  <option value="a5">A5</option>
                  <option value="a4">A4</option>
                </Select>
              </div>
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Lipat</span>
                <Select
                  aria-label="Jenis lipatan"
                  value={brFold}
                  onChange={(e) => setBrFold(e.target.value as 'none' | 'bi_fold' | 'tri_fold')}
                >
                  <option value="none">Tanpa Lipat</option>
                  <option value="bi_fold">Lipat 2</option>
                  <option value="tri_fold">Lipat 3</option>
                </Select>
              </div>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Qty
                <input
                  type="number"
                  min={50}
                  value={brQty}
                  onChange={(e) => setBrQty(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
              <button
                type="button"
                onClick={() => setBrDouble((v) => !v)}
                className={toggleClass(brDouble)}
              >
                {brDouble ? '✓ ' : ''}Bolak-Balik
              </button>
              <p className="font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {rupiah(br.totalPrice)}
              </p>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              5. Undangan &amp; Sertifikat
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Jenis</span>
                <Select
                  aria-label="Jenis cetak"
                  value={invKind}
                  onChange={(e) => setInvKind(e.target.value as 'undangan' | 'sertifikat')}
                >
                  <option value="sertifikat">Sertifikat</option>
                  <option value="undangan">Undangan</option>
                </Select>
              </div>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Qty
                <input
                  type="number"
                  min={10}
                  value={invQty}
                  onChange={(e) => setInvQty(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
              <button
                type="button"
                onClick={() => setInvFoil((v) => !v)}
                className={toggleClass(invFoil)}
              >
                {invFoil ? '✓ ' : ''}Foil Emas
              </button>
              <p className="font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {rupiah(inv.totalPrice)}
              </p>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              6. Faktur Pajak (PPN 11% &amp; PPh 23)
            </h2>
            <div className="flex flex-wrap items-end gap-2.5">
              <label className="min-w-[160px] flex-1 text-xs text-[var(--v2-text-muted)]">
                Nilai Transaksi (Rp)
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(taxAmount)}
                  onChange={(e) => setTaxAmount(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
                />
              </label>
              <button
                type="button"
                onClick={() => setTaxIncluded((v) => !v)}
                className={toggleClass(taxIncluded)}
              >
                {taxIncluded ? 'Termasuk PPN' : 'Belum PPN'}
              </button>
              <button
                type="button"
                onClick={() => setTaxPph((v) => !v)}
                className={toggleClass(taxPph)}
              >
                {taxPph ? '✓ ' : ''}PPh 23 (2%)
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5 text-xs">
              <span className="text-[var(--v2-text-muted)]">DPP</span>
              <span className="text-right font-mono tabular-nums text-[var(--v2-text-base)]">
                {rupiah(tax.dpp)}
              </span>
              <span className="text-[var(--v2-text-muted)]">PPN 11%</span>
              <span className="text-right font-mono tabular-nums text-[var(--v2-text-base)]">
                {rupiah(tax.ppnAmount)}
              </span>
              <span className="text-[var(--v2-text-muted)]">Potongan PPh 23</span>
              <span className="text-right font-mono tabular-nums text-[var(--v2-warning-fg)]">
                -{rupiah(tax.pph23Amount)}
              </span>
              <span className="font-semibold text-[var(--v2-text-base)]">Net Diterima</span>
              <span className="text-right font-mono text-base font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {rupiah(tax.netPayable)}
              </span>
            </div>
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
