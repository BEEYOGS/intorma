'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { reconcileDailyCash } from '../../../src/lib/daily-cash';
import { QC_CHECKLISTS, scoreQcChecklist, type QcCategory } from '../../../src/lib/qc-checklist';
import { checkRollInventory } from '../../../src/lib/vinyl-roll';
import { applyPromoRule } from '../../../src/lib/promo-code';
import { rupiah } from '../../../src/lib/format';

export default function AdminKasirPage() {
  // Tutup Kasir
  const [opening, setOpening] = useState('300000');
  const [cashIn, setCashIn] = useState('850000');
  const [nonCashIn, setNonCashIn] = useState('1200000');
  const [expenses, setExpenses] = useState('150000');
  const [counted, setCounted] = useState('1000000');

  // QC Checklist
  const [qcCat, setQcCat] = useState<QcCategory>('banner');
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});

  // Roll Stock
  const [rollInit, setRollInit] = useState('50');
  const [rollUsed, setRollUsed] = useState('38');
  const [rollWidth, setRollWidth] = useState('1.5');

  // Simulasi Promo
  const [promoSubtotal, setPromoSubtotal] = useState('450000');
  const [promoPct, setPromoPct] = useState('10');

  const cash = useMemo(
    () =>
      reconcileDailyCash({
        openingCash: Number(opening) || 0,
        cashIn: Number(cashIn) || 0,
        nonCashIn: Number(nonCashIn) || 0,
        expenses: Number(expenses) || 0,
        countedCash: Number(counted) || 0,
      }),
    [opening, cashIn, nonCashIn, expenses, counted],
  );

  const qcItems = QC_CHECKLISTS[qcCat];
  const checkedCount = qcItems.filter((item) => checkedMap[`${qcCat}:${item}`]).length;
  const qcScore = scoreQcChecklist(qcItems.length, checkedCount);

  const roll = useMemo(
    () =>
      checkRollInventory({
        initialMeters: Number(rollInit) || 1,
        usedMeters: Number(rollUsed) || 0,
        rollWidthMeters: Number(rollWidth) || 1,
        reorderThresholdMeters: 12,
      }),
    [rollInit, rollUsed, rollWidth],
  );

  const promo = useMemo(
    () =>
      applyPromoRule(Number(promoSubtotal) || 0, {
        code: 'INTORMA',
        kind: 'percent',
        value: Number(promoPct) || 0,
        minOrder: 100000,
        maxDiscount: 75000,
      }),
    [promoSubtotal, promoPct],
  );

  return (
    <NextAdminShell title="Tutup Kasir & QC">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Tutup Kasir Harian, QC &amp; Stok Roll</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Rekonsiliasi laci kasir harian, checklist kelulusan QC sebelum serah terima, dan peringatan restock roll bahan.
          </p>
        </div>

        {/* 1. Tutup Kasir */}
        <section className="card grid gap-6 p-6 lg:grid-cols-2">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="text-xs text-[var(--text-muted)]">Modal Awal<input type="number" value={opening} onChange={(e) => setOpening(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            <label className="text-xs text-[var(--text-muted)]">Tunai Masuk<input type="number" value={cashIn} onChange={(e) => setCashIn(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            <label className="text-xs text-[var(--text-muted)]">QRIS / Transfer<input type="number" value={nonCashIn} onChange={(e) => setNonCashIn(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            <label className="text-xs text-[var(--text-muted)]">Pengeluaran<input type="number" value={expenses} onChange={(e) => setExpenses(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            <label className="col-span-2 text-xs text-[var(--text-muted)] sm:col-span-2">Uang Fisik Dihitung (Laci)<input type="number" value={counted} onChange={(e) => setCounted(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Seharusnya di Laci</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{rupiah(cash.expectedCash)}</p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Total Omzet Hari Ini</p>
              <p className="mt-1 font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">{rupiah(cash.totalRevenue)}</p>
            </div>
            <div className="col-span-2 border-t border-[var(--border)] pt-3 text-sm">
              <span className={`font-mono font-semibold ${cash.status === 'PAS' ? 'text-[var(--success-fg)]' : cash.status === 'LEBIH' ? 'text-[var(--warning-fg)]' : 'text-[var(--danger-fg)]'}`}>
                STATUS: {cash.status} ({cash.variance >= 0 ? '+' : ''}{rupiah(cash.variance)})
              </span>
            </div>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* 2. QC Checklist */}
          <section className="card space-y-4 p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold">2. Checklist QC Produksi</h2>
              <span className={`font-mono text-xs font-semibold ${qcScore.passed ? 'text-[var(--success-fg)]' : 'text-[var(--warning-fg)]'}`}>
                {qcScore.percent}% · {qcScore.passed ? 'LULUS' : 'PROSES'}
              </span>
            </div>
            <Select aria-label="Kategori QC" value={qcCat} onChange={(e) => setQcCat(e.target.value as QcCategory)}>
              <option value="banner">Spanduk / Banner</option>
              <option value="stiker">Stiker A3+</option>
              <option value="booklet">Booklet / Katalog</option>
              <option value="jersey">Jersey Tim</option>
              <option value="signage">Signage / Akrilik</option>
            </Select>
            <div className="space-y-2">
              {qcItems.map((item) => {
                const key = `${qcCat}:${item}`;
                const on = Boolean(checkedMap[key]);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCheckedMap((m) => ({ ...m, [key]: !m[key] }))}
                    className={`flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md border px-3 text-left text-xs ${on ? 'border-[var(--success)]/60 bg-[var(--success)]/10 text-[var(--success-fg)]' : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)]'}`}
                  >
                    <span className="font-mono">{on ? '[✓]' : '[ ]'}</span>
                    <span>{item}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Roll Inventory & Promo Check */}
          <div className="space-y-6">
            <section className="card space-y-4 p-6">
              <h2 className="text-base font-semibold">3. Tracker Sisa Roll Bahan</h2>
              <div className="grid grid-cols-3 gap-3">
                <label className="text-xs text-[var(--text-muted)]">Awal (m)<input type="number" min={1} value={rollInit} onChange={(e) => setRollInit(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
                <label className="text-xs text-[var(--text-muted)]">Terpakai (m)<input type="number" min={0} value={rollUsed} onChange={(e) => setRollUsed(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
                <label className="text-xs text-[var(--text-muted)]">Lebar (m)<input type="number" min={0.1} step="0.1" value={rollWidth} onChange={(e) => setRollWidth(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs">
                <span>Sisa: <strong className="font-mono">{roll.remainingMeters} m</strong> ({roll.remainingAreaM2} m² · {roll.percentLeft}%)</span>
                <span className={`font-mono font-semibold ${roll.needsReorder ? 'text-[var(--danger-fg)]' : 'text-[var(--success-fg)]'}`}>
                  {roll.needsReorder ? 'RESTOCK!' : 'AMAN'}
                </span>
              </div>
            </section>

            <section className="card space-y-4 p-6">
              <h2 className="text-base font-semibold">4. Simulasi Kupon Promo</h2>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-[var(--text-muted)]">Subtotal (Rp)<input type="number" min={0} value={promoSubtotal} onChange={(e) => setPromoSubtotal(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
                <label className="text-xs text-[var(--text-muted)]">Diskon (%)<input type="number" min={0} max={90} value={promoPct} onChange={(e) => setPromoPct(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {promo.eligible ? `Diskon ${rupiah(promo.discount)} · Bayar akhir ${rupiah(promo.finalTotal)} (plafon Rp75.000)` : promo.reason}
              </p>
            </section>
          </div>
        </div>
      </div>
    </NextAdminShell>
  );
}
