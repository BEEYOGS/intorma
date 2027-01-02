'use client';

import { useMemo, useState } from 'react';
import { Copy } from '../../../src/components/ui/d2-icons';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { copyText } from '../../../src/lib/clipboard';
import { estimateMachineCostPerHour } from '../../../src/lib/machine-cost';
import { evaluateCustomerLtv } from '../../../src/lib/customer-ltv';
import { scoreOrderPriority } from '../../../src/lib/order-priority';
import { validateSpineText } from '../../../src/lib/spine-text';
import { buildWaQuoteText } from '../../../src/lib/bundle-quote';
import { digitsOnly, formatIdInput, rupiah } from '../../../src/lib/format';

export default function AdminMesinPage() {
  const [price, setPrice] = useState('65000000');
  const [life, setLife] = useState('6000');
  const [watts, setWatts] = useState('1500');
  const [maint, setMaint] = useState('450000');

  const [ordCount, setOrdCount] = useState('6');
  const [ordSpent, setOrdSpent] = useState('2400000');
  const [daysAgo, setDaysAgo] = useState('14');

  const [dlHours, setDlHours] = useState('8');
  const [paid, setPaid] = useState(true);
  const [urgent, setUrgent] = useState(false);

  const [spineMm, setSpineMm] = useState('8.5');
  const [qName, setQName] = useState('Pak Hendra');
  const [copied, setCopied] = useState(false);

  const machine = useMemo(
    () =>
      estimateMachineCostPerHour({
        purchasePrice: Number(price) || 0,
        lifespanHours: Number(life) || 1000,
        watts: Number(watts) || 0,
        maintenanceMonthly: Number(maint) || 0,
      }),
    [price, life, watts, maint],
  );
  const ltv = useMemo(
    () =>
      evaluateCustomerLtv({
        orderCount: Number(ordCount) || 0,
        totalSpent: Number(ordSpent) || 0,
        daysSinceLastOrder: Number(daysAgo) || 0,
      }),
    [ordCount, ordSpent, daysAgo],
  );
  const prio = useMemo(
    () =>
      scoreOrderPriority({
        hoursUntilDeadline: Number(dlHours) || 0,
        paid,
        isUrgent: urgent,
        amount: Number(ordSpent) || 0,
      }),
    [dlHours, paid, urgent, ordSpent],
  );
  const spine = useMemo(() => validateSpineText(Number(spineMm) || 0), [spineMm]);
  const waQuote = useMemo(
    () =>
      buildWaQuoteText({
        customerName: qName,
        items: [
          { name: 'Spanduk Flexi 340g (3×1 m)', qty: 2, subtotal: 168000 },
          { name: 'Stiker Logo A3+ Kiss Cut', qty: 4, subtotal: 60000 },
        ],
      }),
    [qName],
  );

  const copyQuote = async () => {
    const result = await copyText(waQuote);
    if (result.ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const toggleClass = (on: boolean) =>
    `min-h-10 cursor-pointer rounded-[4px] border-[0.5px] px-3 text-xs font-medium transition-colors ${
      on
        ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]'
        : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-row-hover)]'
    }`;

  return (
    <NextAdminShell title="Biaya Mesin & Prioritas">
      <div className="space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Biaya Mesin, Skor Prioritas &amp; Penawaran WA
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)]">
            Hitung biaya operasional mesin per jam, klasifikasi LTV pelanggan, skor urgensi antrean, teks spine buku, dan quote WA.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              1. Biaya Mesin per Jam
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Harga Mesin (Rp)
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(price)}
                  onChange={(e) => setPrice(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Umur Pakai (jam)
                <input
                  type="number"
                  value={life}
                  onChange={(e) => setLife(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Daya Listrik (W)
                <input
                  type="number"
                  value={watts}
                  onChange={(e) => setWatts(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Perawatan / Bln (Rp)
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(maint)}
                  onChange={(e) => setMaint(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5 text-xs">
              <span className="tabular-nums text-[var(--v2-text-muted)]">
                Susut {rupiah(machine.depreciationPerHour)} · Listrik{' '}
                {rupiah(machine.electricityPerHour)}
              </span>
              <span className="shrink-0 font-mono text-base font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {rupiah(machine.totalPerHour)}/jam
              </span>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              2. Segmen LTV Pelanggan
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Jml Order
                <input
                  type="number"
                  value={ordCount}
                  onChange={(e) => setOrdCount(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Total (Rp)
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(ordSpent)}
                  onChange={(e) => setOrdSpent(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-xs tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Terakhir (hr)
                <input
                  type="number"
                  value={daysAgo}
                  onChange={(e) => setDaysAgo(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="flex items-center justify-between rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5 text-xs">
              <span className="text-[var(--v2-text-muted)]">
                AOV:{' '}
                <strong className="font-mono tabular-nums text-[var(--v2-text-base)]">
                  {rupiah(ltv.avgOrderValue)}
                </strong>
              </span>
              <span className="font-mono text-base font-semibold text-[var(--v2-text-accent)]">
                {ltv.segment}
              </span>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              3. Skor Prioritas Antrean
            </h2>
            <div className="flex flex-wrap items-end gap-2.5">
              <label className="w-28 text-xs text-[var(--v2-text-muted)]">
                Sisa Jam
                <input
                  type="number"
                  value={dlHours}
                  onChange={(e) => setDlHours(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <button type="button" onClick={() => setPaid((v) => !v)} className={toggleClass(paid)}>
                {paid ? '✓ ' : ''}Lunas
              </button>
              <button
                type="button"
                onClick={() => setUrgent((v) => !v)}
                className={toggleClass(urgent)}
              >
                {urgent ? '✓ ' : ''}Urgent
              </button>
            </div>
            <div className="flex items-center justify-between rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
              <span className="font-mono text-xs tabular-nums text-[var(--v2-text-muted)]">
                Skor: <strong className="text-[var(--v2-text-base)]">{prio.score}/100</strong>
              </span>
              <span
                className={`font-mono text-base font-semibold ${
                  prio.level === 'KRITIS'
                    ? 'text-[var(--v2-danger-fg)]'
                    : prio.level === 'TINGGI'
                      ? 'text-[var(--v2-warning-fg)]'
                      : 'text-[var(--v2-success-fg)]'
                }`}
              >
                {prio.level}
              </span>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              4. Validator Teks Punggung Buku
            </h2>
            <label className="block text-xs text-[var(--v2-text-muted)]">
              Tebal Spine (mm)
              <input
                type="number"
                min={0}
                step="0.5"
                value={spineMm}
                onChange={(e) => setSpineMm(e.target.value)}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
              />
            </label>
            <div className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5 text-xs">
              <p
                className={
                  spine.canPrintText
                    ? 'font-semibold tabular-nums text-[var(--v2-success-fg)]'
                    : 'font-semibold text-[var(--v2-warning-fg)]'
                }
              >
                {spine.canPrintText
                  ? `Bisa cetak teks (maks ${spine.maxFontPt} pt)`
                  : 'Disarankan polos'}
              </p>
              <p className="mt-1 text-[var(--v2-text-muted)]">{spine.recommendation}</p>
            </div>
          </section>
        </div>

        <section className="oc-card space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
                5. Generator Teks Penawaran WA
              </h2>
              <input
                value={qName}
                onChange={(e) => setQName(e.target.value)}
                placeholder="Nama klien"
                className="oc-input h-9 w-48 rounded-[4px] px-3 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => void copyQuote()}
              className="oc-btn oc-btn-contrast min-h-9 rounded-[4px] px-3 text-xs font-semibold"
            >
              <Copy className="size-3.5" aria-hidden="true" />
              {copied ? 'Tersalin!' : 'Salin Teks WA'}
            </button>
          </div>
          <pre className="oc-chat-scrollbar overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4 font-mono text-xs leading-relaxed text-[var(--v2-text-muted)]">
            {waQuote}
          </pre>
        </section>
      </div>
    </NextAdminShell>
  );
}
