import { useMemo, useState } from 'react';
import { AppLink } from '../../lib/router';
import { Sparkles } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { Select } from '../../components/ui/Input';
import { computeSmartQuote } from '../../lib/smart-quote-engine';
import { buildWaShareUrl } from '../../lib/whatsapp-share';
import { STUDIO_DEFAULT_WA } from '../../lib/gowa-config';
import { type PriorityTier } from '../../lib/rush-surcharge';
import { type DpPercent } from '../../lib/dp-split';
import { digitsOnly, formatIdInput, rupiah } from '../../lib/format';

export function PenawaranCepatPage() {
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
        unitPrice: Number.parseInt(digitsOnly(unitPrice), 10) || 0,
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
        STUDIO_DEFAULT_WA,
        `Halo in.torma! Saya sudah hitung Smart Quote:\n- Qty: ${qty} pcs (${wCm}×${hCm} cm)\n- Prioritas: ${priority}\n- Estimasi Total: ${rupiah(quote.grandTotal)}\n- Rencana DP ${dpPercent}%: ${rupiah(quote.dpAmount)}`,
      ),
    [qty, wCm, hCm, priority, quote.grandTotal, dpPercent, quote.dpAmount],
  );

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-5xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Smart Quote Engine publik
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)] sm:text-4xl">Penawaran Instan Transparan</h1>
          <p className="max-w-2xl text-sm text-[var(--v2-text-muted)]">
            Hitung estimasi lengkap dalam satu layar: diskon grosir otomatis, finishing, opsi kilat, PPN 11%, hingga pembagian DP &amp; kirim langsung ke WhatsApp studio.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div className="oc-card space-y-5 p-6">
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--v2-text-faint)]">Harga Satuan (Rp)<input type="text" inputMode="numeric" value={formatIdInput(unitPrice)} onChange={(e) => setUnitPrice(digitsOnly(e.target.value))} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" /></label>
              <label className="text-xs text-[var(--v2-text-faint)]">Jumlah (pcs)<input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" /></label>
              <label className="text-xs text-[var(--v2-text-faint)]">Lebar (cm)<input type="number" min={1} value={wCm} onChange={(e) => setWCm(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" /></label>
              <label className="text-xs text-[var(--v2-text-faint)]">Tinggi (cm)<input type="number" min={1} value={hCm} onChange={(e) => setHCm(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" /></label>
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setMataAyam((v) => !v)} className={`min-h-11 cursor-pointer rounded-[4px] border px-3 text-xs font-medium ${mataAyam ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]' : 'border-[var(--v2-border-muted)] text-[var(--v2-text-muted)]'}`}>{mataAyam ? '✓ ' : ''}Mata Ayam</button>
              <button type="button" onClick={() => setLaminasi((v) => !v)} className={`min-h-11 cursor-pointer rounded-[4px] border px-3 text-xs font-medium ${laminasi ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]' : 'border-[var(--v2-border-muted)] text-[var(--v2-text-muted)]'}`}>{laminasi ? '✓ ' : ''}Laminasi</button>
              <button type="button" onClick={() => setIncludePpn((v) => !v)} className={`min-h-11 cursor-pointer rounded-[4px] border px-3 text-xs font-medium ${includePpn ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]' : 'border-[var(--v2-border-muted)] text-[var(--v2-text-muted)]'}`}>{includePpn ? '✓ ' : ''}PPN 11%</button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-faint)]">Kecepatan Produksi</span>
                <Select aria-label="Prioritas produksi" value={priority} onChange={(e) => setPriority(e.target.value as PriorityTier)}>
                  <option value="reguler">Reguler (2–3 hari)</option>
                  <option value="ekspres_24h">Ekspres 24 Jam</option>
                  <option value="kilat_sameday">Kilat Same-Day</option>
                  <option value="vip_subuh">VIP Lembur</option>
                </Select>
              </div>
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-faint)]">Skema DP</span>
                <Select aria-label="Skema DP" value={String(dpPercent)} onChange={(e) => setDpPercent(Number(e.target.value) as DpPercent)}>
                  <option value="30">DP 30%</option>
                  <option value="50">DP 50%</option>
                  <option value="70">DP 70%</option>
                  <option value="100">Lunas 100%</option>
                </Select>
              </div>
            </div>
          </div>

          <div className="oc-card flex flex-col justify-between gap-6 p-6">
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between"><span className="text-[var(--v2-text-muted)]">Subtotal dasar</span><span className="font-mono tabular-nums text-[var(--v2-text-base)]">{rupiah(quote.baseSubtotal)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--v2-text-muted)]">Diskon grosir ({quote.bulkDiscountPercent}%)</span><span className="font-mono tabular-nums text-[var(--v2-success-fg)]">-{rupiah(quote.bulkSavings)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--v2-text-muted)]">Finishing</span><span className="font-mono tabular-nums text-[var(--v2-text-base)]">{rupiah(quote.finishingTotal)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--v2-text-muted)]">Biaya prioritas</span><span className="font-mono tabular-nums text-[var(--v2-text-base)]">{rupiah(quote.rushSurcharge)}</span></div>
              {includePpn && <div className="flex justify-between"><span className="text-[var(--v2-text-muted)]">PPN 11%</span><span className="font-mono tabular-nums text-[var(--v2-text-base)]">{rupiah(quote.ppnAmount)}</span></div>}
              <div className="border-t border-[var(--v2-border-muted)] pt-3">
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">Total Estimasi Akhir</p>
                <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-[var(--v2-text-base)]">{rupiah(quote.grandTotal)}</p>
                <p className="mt-1 text-xs text-[var(--v2-text-muted)]">
                  DP {dpPercent}%: <strong className="font-mono tabular-nums text-[var(--v2-text-base)]">{rupiah(quote.dpAmount)}</strong> · Sisa: <strong className="font-mono tabular-nums text-[var(--v2-text-base)]">{rupiah(quote.remainingAmount)}</strong>
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <a href={waHref} target="_blank" rel="noreferrer" className="oc-btn-contrast inline-flex min-h-11 w-full items-center justify-center rounded-[4px] px-4 text-sm font-semibold">
                Kirim Penawaran ke WhatsApp
              </a>
              <AppLink href="/order" className="oc-btn-neutral inline-flex min-h-11 w-full items-center justify-center rounded-[4px] px-4 text-sm font-medium">
                Lanjut Buat Pesanan Online
              </AppLink>
            </div>
          </div>
        </div>
      </section>
          </main>
      <Footer />
    </div>
  );
}
