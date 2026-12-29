'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Sparkles } from '../../src/components/ui/d2-icons';
import { NextShell } from '../_components/NextShell';
import { Select } from '../../src/components/ui/Input';
import { computeSmartQuote } from '../../src/lib/smart-quote-engine';
import { buildWaShareUrl } from '../../src/lib/whatsapp-share';
import { type PriorityTier } from '../../src/lib/rush-surcharge';
import { type DpPercent } from '../../src/lib/dp-split';
import { rupiah } from '../../src/lib/format';

export default function PenawaranCepatPage() {
  const [unitPrice, setUnitPrice] = useState('28000');
  const [qty, setQty] = useState('20');
  const [wCm, setWCm] = useState('100');
  const [hCm, setHCm] = useState('100');
  const [mataAyam, setMataAyam] = useState(true);
  const [laminasi, setLaminasi] = useState(false);
  const [priority, setPriority] = useState<PriorityTier>('reguler');
  const [includePpn, setIncludePpn] = useState(false);
  const [dpPercent, setDpPercent] = useState<DpPercent>(50);

  const quote = useMemo(
    () =>
      computeSmartQuote({
        unitPrice: Number(unitPrice) || 0,
        qty: Number(qty) || 1,
        widthCm: Number(wCm) || 50,
        heightCm: Number(hCm) || 50,
        finishing: { mataAyam, laminasi },
        priority,
        includePpn,
        dpPercent,
      }),
    [unitPrice, qty, wCm, hCm, mataAyam, laminasi, priority, includePpn, dpPercent],
  );

  const waHref = useMemo(
    () =>
      buildWaShareUrl(
        '6289617607952',
        `Halo in.torma! Saya sudah hitung Smart Quote:\n- Qty: ${qty} pcs (${wCm}×${hCm} cm)\n- Prioritas: ${priority}\n- Estimasi Total: ${rupiah(quote.grandTotal)}\n- Rencana DP ${dpPercent}%: ${rupiah(quote.dpAmount)}`,
      ),
    [qty, wCm, hCm, priority, quote.grandTotal, dpPercent, quote.dpAmount],
  );

  return (
    <NextShell>
      <section className="shell max-w-5xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--accent)]">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Smart Quote Engine publik
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Penawaran Instan Transparan</h1>
          <p className="max-w-2xl text-sm text-[var(--text-secondary)]">
            Hitung estimasi lengkap dalam satu layar: diskon grosir otomatis, finishing, opsi kilat, PPN 11%, hingga pembagian DP &amp; kirim langsung ke WhatsApp studio.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div className="card space-y-5 p-6">
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--text-muted)]">Harga Satuan (Rp)<input type="number" min={0} value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Jumlah (pcs)<input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Lebar (cm)<input type="number" min={1} value={wCm} onChange={(e) => setWCm(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Tinggi (cm)<input type="number" min={1} value={hCm} onChange={(e) => setHCm(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setMataAyam((v) => !v)} className={`min-h-11 cursor-pointer rounded-md border px-3 text-xs font-medium ${mataAyam ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}>{mataAyam ? '✓ ' : ''}Mata Ayam</button>
              <button type="button" onClick={() => setLaminasi((v) => !v)} className={`min-h-11 cursor-pointer rounded-md border px-3 text-xs font-medium ${laminasi ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}>{laminasi ? '✓ ' : ''}Laminasi</button>
              <button type="button" onClick={() => setIncludePpn((v) => !v)} className={`min-h-11 cursor-pointer rounded-md border px-3 text-xs font-medium ${includePpn ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}>{includePpn ? '✓ ' : ''}PPN 11%</button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="mb-1 block text-xs text-[var(--text-muted)]">Kecepatan Produksi</span>
                <Select aria-label="Prioritas produksi" value={priority} onChange={(e) => setPriority(e.target.value as PriorityTier)}>
                  <option value="reguler">Reguler (2–3 hari)</option>
                  <option value="ekspres_24h">Ekspres 24 Jam</option>
                  <option value="kilat_sameday">Kilat Same-Day</option>
                  <option value="vip_subuh">VIP Lembur</option>
                </Select>
              </div>
              <div>
                <span className="mb-1 block text-xs text-[var(--text-muted)]">Skema DP</span>
                <Select aria-label="Skema DP" value={String(dpPercent)} onChange={(e) => setDpPercent(Number(e.target.value) as DpPercent)}>
                  <option value="30">DP 30%</option>
                  <option value="50">DP 50%</option>
                  <option value="70">DP 70%</option>
                  <option value="100">Lunas 100%</option>
                </Select>
              </div>
            </div>
          </div>

          <div className="card flex flex-col justify-between gap-6 p-6">
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between"><span className="text-[var(--text-secondary)]">Subtotal dasar</span><span className="font-mono tabular-nums">{rupiah(quote.baseSubtotal)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--text-secondary)]">Diskon grosir ({quote.bulkDiscountPercent}%)</span><span className="font-mono text-[var(--success-fg)] tabular-nums">-{rupiah(quote.bulkSavings)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--text-secondary)]">Finishing</span><span className="font-mono tabular-nums">{rupiah(quote.finishingTotal)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--text-secondary)]">Biaya prioritas</span><span className="font-mono tabular-nums">{rupiah(quote.rushSurcharge)}</span></div>
              {includePpn && <div className="flex justify-between"><span className="text-[var(--text-secondary)]">PPN 11%</span><span className="font-mono tabular-nums">{rupiah(quote.ppnAmount)}</span></div>}
              <div className="border-t border-[var(--border)] pt-3">
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Total Estimasi Akhir</p>
                <p className="mt-1 font-mono text-3xl font-semibold text-[var(--accent)] tabular-nums">{rupiah(quote.grandTotal)}</p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  DP {dpPercent}%: <strong className="font-mono">{rupiah(quote.dpAmount)}</strong> · Sisa: <strong className="font-mono">{rupiah(quote.remainingAmount)}</strong>
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <a href={waHref} target="_blank" rel="noreferrer" className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]">
                Kirim Penawaran ke WhatsApp
              </a>
              <Link href="/order" className="inline-flex min-h-11 w-full items-center justify-center rounded-md border border-[var(--border)] px-4 text-sm font-medium hover:bg-[var(--surface-hover)]">
                Lanjut Buat Pesanan Online
              </Link>
            </div>
          </div>
        </div>
      </section>
    </NextShell>
  );
}
