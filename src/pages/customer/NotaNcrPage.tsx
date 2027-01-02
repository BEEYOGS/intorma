import { useMemo, useState } from 'react';
import { AppLink } from '../../lib/router';
import { Receipt } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { Select } from '../../components/ui/Input';
import { estimateNcrBooks, type NcrSize } from '../../lib/nota-ncr';
import { estimateJerseyOrder } from '../../lib/uniform-jersey';
import { rupiah } from '../../lib/format';

export function NotaNcrPage() {
  const [size, setSize] = useState<NcrSize>('half_f4');
  const [ply, setPly] = useState<'1' | '2' | '3' | '4'>('2');
  const [books, setBooks] = useState('20');
  const [numerator, setNumerator] = useState(true);

  const [qtyJersey, setQtyJersey] = useState('12');
  const [pants, setPants] = useState(true);
  const [longSleeve, setLongSleeve] = useState(false);

  const ncr = useMemo(
    () => estimateNcrBooks({ size, ply: Number(ply) as 1 | 2 | 3 | 4, books: Number(books) || 10, withNumerator: numerator }),
    [size, ply, books, numerator],
  );

  const jersey = useMemo(
    () => estimateJerseyOrder({ qty: Number(qtyJersey) || 1, includePants: pants, longSleeve }),
    [qtyJersey, pants, longSleeve],
  );

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-4xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            <Receipt className="size-3.5" aria-hidden="true" />
            Kebutuhan toko, kantor &amp; tim
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)]">Kalkulator Nota NCR &amp; Jersey Tim</h1>
          <p className="text-sm text-[var(--v2-text-muted)]">
            Simulasikan harga cetak nota/kwitansi/surat jalan NCR per buku (isi 50 set) serta seragam jersey full print tim.
          </p>
        </div>

        <div className="oc-card grid gap-6 p-6 md:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-[var(--v2-text-base)]">1. Nota / Kwitansi / Surat Jalan NCR</h2>
            <div className="grid grid-cols-3 gap-3">
              <div><span className="mb-1 block text-xs text-[var(--v2-text-faint)]">Ukuran</span><Select aria-label="Ukuran nota" value={size} onChange={(e) => setSize(e.target.value as NcrSize)}><option value="f4">F4</option><option value="half_f4">1/2 F4</option><option value="third_f4">1/3 F4</option><option value="quarter_f4">1/4 F4</option></Select></div>
              <div><span className="mb-1 block text-xs text-[var(--v2-text-faint)]">Rangkap</span><Select aria-label="Rangkap ply" value={ply} onChange={(e) => setPly(e.target.value as '1' | '2' | '3' | '4')}><option value="1">1 Ply</option><option value="2">2 Ply</option><option value="3">3 Ply</option><option value="4">4 Ply</option></Select></div>
              <label className="text-xs text-[var(--v2-text-faint)]">Buku<input type="number" min={10} value={books} onChange={(e) => setBooks(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" /></label>
            </div>
            <button type="button" onClick={() => setNumerator((v) => !v)} className={`min-h-11 cursor-pointer rounded-[4px] border px-3 text-xs font-medium ${numerator ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]' : 'border-[var(--v2-border-muted)] text-[var(--v2-text-muted)]'}`}>
              {numerator ? '✓ ' : ''}Nomor Urut (Numerator)
            </button>
          </div>
          <div className="flex flex-col justify-center rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-5">
            <p className="font-mono text-[10px] uppercase tabular-nums text-[var(--v2-text-faint)]">
              {rupiah(ncr.pricePerBook)} / buku · Diskon {ncr.discountPercent}%
            </p>
            <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-[var(--v2-text-base)]">{rupiah(ncr.totalPrice)}</p>
          </div>
        </div>

        <div className="oc-card grid gap-6 p-6 md:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-[var(--v2-text-base)]">2. Jersey Full Print Sublimasi</h2>
            <label className="block text-xs text-[var(--v2-text-faint)]">Jumlah Set / Pcs<input type="number" min={1} value={qtyJersey} onChange={(e) => setQtyJersey(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" /></label>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setPants((v) => !v)} className={`min-h-11 cursor-pointer rounded-[4px] border px-3 text-xs font-medium ${pants ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]' : 'border-[var(--v2-border-muted)] text-[var(--v2-text-muted)]'}`}>{pants ? '✓ ' : ''}Setelan Celana</button>
              <button type="button" onClick={() => setLongSleeve((v) => !v)} className={`min-h-11 cursor-pointer rounded-[4px] border px-3 text-xs font-medium ${longSleeve ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]' : 'border-[var(--v2-border-muted)] text-[var(--v2-text-muted)]'}`}>{longSleeve ? '✓ ' : ''}Lengan Panjang</button>
            </div>
          </div>
          <div className="flex flex-col justify-center rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-5">
            <p className="font-mono text-[10px] uppercase tabular-nums text-[var(--v2-text-faint)]">
              {rupiah(jersey.unitPrice)} / set · Diskon {jersey.discountPercent}%
            </p>
            <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-[var(--v2-text-base)]">{rupiah(jersey.totalPrice)}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <AppLink href="/order" className="oc-btn-contrast inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-semibold">
            Pesan Sekarang
          </AppLink>
          <AppLink href="/paket" className="oc-btn-neutral inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-medium">
            Lihat Paket UMKM
          </AppLink>
        </div>
      </section>
          </main>
      <Footer />
    </div>
  );
}
