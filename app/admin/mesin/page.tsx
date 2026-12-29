'use client';

import { useMemo, useState } from 'react';
import { Copy } from '../../../src/components/ui/d2-icons';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { estimateMachineCostPerHour } from '../../../src/lib/machine-cost';
import { evaluateCustomerLtv } from '../../../src/lib/customer-ltv';
import { scoreOrderPriority } from '../../../src/lib/order-priority';
import { validateSpineText } from '../../../src/lib/spine-text';
import { buildWaQuoteText } from '../../../src/lib/bundle-quote';
import { rupiah } from '../../../src/lib/format';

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
    () => estimateMachineCostPerHour({ purchasePrice: Number(price) || 0, lifespanHours: Number(life) || 1000, watts: Number(watts) || 0, maintenanceMonthly: Number(maint) || 0 }),
    [price, life, watts, maint],
  );
  const ltv = useMemo(
    () => evaluateCustomerLtv({ orderCount: Number(ordCount) || 0, totalSpent: Number(ordSpent) || 0, daysSinceLastOrder: Number(daysAgo) || 0 }),
    [ordCount, ordSpent, daysAgo],
  );
  const prio = useMemo(
    () => scoreOrderPriority({ hoursUntilDeadline: Number(dlHours) || 0, paid, isUrgent: urgent, amount: Number(ordSpent) || 0 }),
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
    try {
      await navigator.clipboard.writeText(waQuote);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <NextAdminShell title="Biaya Mesin & Prioritas">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Biaya Mesin, Skor Prioritas &amp; Penawaran WA</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Hitung biaya operasional mesin per jam, klasifikasi LTV pelanggan, skor urgensi antrean, teks spine buku, dan quote WA.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">1. Biaya Mesin per Jam</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--text-muted)]">Harga Mesin (Rp)<input type="number" value={price} onChange={(e) => setPrice(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Umur Pakai (jam)<input type="number" value={life} onChange={(e) => setLife(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Daya Listrik (W)<input type="number" value={watts} onChange={(e) => setWatts(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Perawatan / Bln (Rp)<input type="number" value={maint} onChange={(e) => setMaint(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs">
              <span>Susut {rupiah(machine.depreciationPerHour)} · Listrik {rupiah(machine.electricityPerHour)}</span>
              <span className="font-mono text-lg font-semibold text-[var(--accent)] tabular-nums">{rupiah(machine.totalPerHour)}/jam</span>
            </div>
          </section>

          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">2. Segmen LTV Pelanggan</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)]">Jml Order<input type="number" value={ordCount} onChange={(e) => setOrdCount(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Total (Rp)<input type="number" value={ordSpent} onChange={(e) => setOrdSpent(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Terakhir (hr)<input type="number" value={daysAgo} onChange={(e) => setDaysAgo(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs">
              <span>AOV: <strong className="font-mono">{rupiah(ltv.avgOrderValue)}</strong></span>
              <span className="font-mono text-lg font-semibold text-[var(--accent)]">{ltv.segment}</span>
            </div>
          </section>

          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">3. Skor Prioritas Antrean</h2>
            <div className="flex flex-wrap items-end gap-3">
              <label className="w-28 text-xs text-[var(--text-muted)]">Sisa Jam<input type="number" value={dlHours} onChange={(e) => setDlHours(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <button type="button" onClick={() => setPaid((v) => !v)} className={`min-h-11 cursor-pointer rounded-md border px-3 text-xs font-medium ${paid ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}>{paid ? '✓ ' : ''}Lunas</button>
              <button type="button" onClick={() => setUrgent((v) => !v)} className={`min-h-11 cursor-pointer rounded-md border px-3 text-xs font-medium ${urgent ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}>{urgent ? '✓ ' : ''}Urgent</button>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <span className="font-mono text-sm">Skor: <strong>{prio.score}/100</strong></span>
              <span className={`font-mono text-lg font-semibold ${prio.level === 'KRITIS' ? 'text-[var(--danger-fg)]' : prio.level === 'TINGGI' ? 'text-[var(--warning-fg)]' : 'text-[var(--success-fg)]'}`}>{prio.level}</span>
            </div>
          </section>

          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">4. Validator Teks Punggung Buku</h2>
            <label className="block text-xs text-[var(--text-muted)]">Tebal Spine (mm)<input type="number" min={0} step="0.5" value={spineMm} onChange={(e) => setSpineMm(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs">
              <p className={spine.canPrintText ? 'font-semibold text-[var(--success-fg)]' : 'font-semibold text-[var(--warning-fg)]'}>
                {spine.canPrintText ? `Bisa cetak teks (maks ${spine.maxFontPt} pt)` : 'Disarankan polos'}
              </p>
              <p className="mt-1 text-[var(--text-secondary)]">{spine.recommendation}</p>
            </div>
          </section>
        </div>

        <section className="card space-y-3 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <h2 className="text-base font-semibold">5. Generator Teks Penawaran WA</h2>
              <input value={qName} onChange={(e) => setQName(e.target.value)} placeholder="Nama klien" className="min-h-9 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text-primary)]" />
            </div>
            <button type="button" onClick={() => void copyQuote()} className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)]">
              <Copy className="size-3.5" aria-hidden="true" />
              {copied ? 'Tersalin!' : 'Salin Teks WA'}
            </button>
          </div>
          <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 font-mono text-xs leading-relaxed text-[var(--text-secondary)]">{waQuote}</pre>
        </section>
      </div>
    </NextAdminShell>
  );
}
