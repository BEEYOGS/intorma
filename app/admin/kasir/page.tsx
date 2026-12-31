'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { reconcileDailyCash } from '../../../src/lib/daily-cash';
import { QC_CHECKLISTS, scoreQcChecklist, type QcCategory } from '../../../src/lib/qc-checklist';
import { checkRollInventory } from '../../../src/lib/vinyl-roll';
import { applyPromoRule } from '../../../src/lib/promo-code';
import { digitsOnly, formatIdInput, rupiah } from '../../../src/lib/format';

export default function AdminKasirPage() {
  const [opening, setOpening] = useState('300000');
  const [cashIn, setCashIn] = useState('850000');
  const [nonCashIn, setNonCashIn] = useState('1200000');
  const [expenses, setExpenses] = useState('150000');
  const [counted, setCounted] = useState('1000000');

  const [qcCat, setQcCat] = useState<QcCategory>('banner');
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});

  const [rollInit, setRollInit] = useState('50');
  const [rollUsed, setRollUsed] = useState('38');
  const [rollWidth, setRollWidth] = useState('1.5');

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
      <div className="space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Tutup Kasir Harian, QC &amp; Stok Roll
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)]">
            Rekonsiliasi laci kasir harian, checklist kelulusan QC sebelum serah terima, dan peringatan restock roll bahan.
          </p>
        </div>

        <section className="oc-card grid gap-5 p-5 lg:grid-cols-2">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="text-xs text-[var(--v2-text-muted)]">
              Modal Awal (Rp)
              <input
                type="text"
                inputMode="numeric"
                value={formatIdInput(opening)}
                onChange={(e) => setOpening(digitsOnly(e.target.value))}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
              />
            </label>
            <label className="text-xs text-[var(--v2-text-muted)]">
              Tunai Masuk (Rp)
              <input
                type="text"
                inputMode="numeric"
                value={formatIdInput(cashIn)}
                onChange={(e) => setCashIn(digitsOnly(e.target.value))}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
              />
            </label>
            <label className="text-xs text-[var(--v2-text-muted)]">
              QRIS / Transfer (Rp)
              <input
                type="text"
                inputMode="numeric"
                value={formatIdInput(nonCashIn)}
                onChange={(e) => setNonCashIn(digitsOnly(e.target.value))}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
              />
            </label>
            <label className="text-xs text-[var(--v2-text-muted)]">
              Pengeluaran (Rp)
              <input
                type="text"
                inputMode="numeric"
                value={formatIdInput(expenses)}
                onChange={(e) => setExpenses(digitsOnly(e.target.value))}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
              />
            </label>
            <label className="col-span-2 text-xs text-[var(--v2-text-muted)]">
              Uang Fisik Dihitung (Laci)
              <input
                type="text"
                inputMode="numeric"
                value={formatIdInput(counted)}
                onChange={(e) => setCounted(digitsOnly(e.target.value))}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Seharusnya di Laci
              </p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                {rupiah(cash.expectedCash)}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Total Omzet Hari Ini
              </p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {rupiah(cash.totalRevenue)}
              </p>
            </div>
            <div className="col-span-2 border-t-[0.5px] border-[var(--v2-border-muted)] pt-3 text-sm">
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  cash.status === 'PAS'
                    ? 'text-[var(--v2-success-fg)]'
                    : cash.status === 'LEBIH'
                      ? 'text-[var(--v2-warning-fg)]'
                      : 'text-[var(--v2-danger-fg)]'
                }`}
              >
                STATUS: {cash.status} ({cash.variance >= 0 ? '+' : ''}
                {rupiah(cash.variance)})
              </span>
            </div>
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="oc-card space-y-4 p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
                2. Checklist QC Produksi
              </h2>
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  qcScore.passed ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-warning-fg)]'
                }`}
              >
                {qcScore.percent}% · {qcScore.passed ? 'LULUS' : 'PROSES'}
              </span>
            </div>
            <Select
              aria-label="Kategori QC"
              value={qcCat}
              onChange={(e) => setQcCat(e.target.value as QcCategory)}
            >
              <option value="banner">Spanduk / Banner</option>
              <option value="stiker">Stiker A3+</option>
              <option value="booklet">Booklet / Katalog</option>
              <option value="jersey">Jersey Tim</option>
              <option value="signage">Signage / Akrilik</option>
            </Select>
            <div className="space-y-1.5">
              {qcItems.map((item) => {
                const key = `${qcCat}:${item}`;
                const on = Boolean(checkedMap[key]);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCheckedMap((m) => ({ ...m, [key]: !m[key] }))}
                    className={`flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-[4px] border-[0.5px] px-3 text-left text-xs transition-colors ${
                      on
                        ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                        : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]'
                    }`}
                  >
                    <span className="font-mono">{on ? '[✓]' : '[ ]'}</span>
                    <span>{item}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="space-y-5">
            <section className="oc-card space-y-4 p-5">
              <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
                3. Tracker Sisa Roll Bahan
              </h2>
              <div className="grid grid-cols-3 gap-3">
                <label className="text-xs text-[var(--v2-text-muted)]">
                  Awal (m)
                  <input
                    type="number"
                    min={1}
                    value={rollInit}
                    onChange={(e) => setRollInit(e.target.value)}
                    className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                  />
                </label>
                <label className="text-xs text-[var(--v2-text-muted)]">
                  Terpakai (m)
                  <input
                    type="number"
                    min={0}
                    value={rollUsed}
                    onChange={(e) => setRollUsed(e.target.value)}
                    className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                  />
                </label>
                <label className="text-xs text-[var(--v2-text-muted)]">
                  Lebar (m)
                  <input
                    type="number"
                    min={0.1}
                    step="0.1"
                    value={rollWidth}
                    onChange={(e) => setRollWidth(e.target.value)}
                    className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                  />
                </label>
              </div>
              <div className="flex items-center justify-between rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5 text-xs">
                <span className="text-[var(--v2-text-muted)] tabular-nums">
                  Sisa: <strong className="font-mono text-[var(--v2-text-base)]">{roll.remainingMeters} m</strong> ({roll.remainingAreaM2} m² · {roll.percentLeft}%)
                </span>
                <span
                  className={`font-mono font-semibold ${
                    roll.needsReorder ? 'text-[var(--v2-danger-fg)]' : 'text-[var(--v2-success-fg)]'
                  }`}
                >
                  {roll.needsReorder ? 'RESTOCK!' : 'AMAN'}
                </span>
              </div>
            </section>

            <section className="oc-card space-y-4 p-5">
              <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
                4. Simulasi Kupon Promo
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-[var(--v2-text-muted)]">
                  Subtotal (Rp)
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formatIdInput(promoSubtotal)}
                    onChange={(e) => setPromoSubtotal(digitsOnly(e.target.value))}
                    className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
                  />
                </label>
                <label className="text-xs text-[var(--v2-text-muted)]">
                  Diskon (%)
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={promoPct}
                    onChange={(e) => setPromoPct(e.target.value)}
                    className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                  />
                </label>
              </div>
              <p className="text-xs tabular-nums text-[var(--v2-text-muted)]">
                {promo.eligible
                  ? `Diskon ${rupiah(promo.discount)} · Bayar akhir ${rupiah(promo.finalTotal)} (plafon Rp75.000)`
                  : promo.reason}
              </p>
            </section>
          </div>
        </div>
      </div>
    </NextAdminShell>
  );
}
