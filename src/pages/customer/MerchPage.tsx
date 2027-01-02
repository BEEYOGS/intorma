import { useMemo, useState } from 'react';
import { AppLink } from '../../lib/router';
import { Gift } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { Select } from '../../components/ui/Input';
import { estimatePhotoPrint, type PhotoSize } from '../../lib/photo-print';
import { estimateToteBag, type ToteMaterial } from '../../lib/tote-bag';
import { estimatePinKeychain, type MerchItem } from '../../lib/pin-keychain';
import { estimateIdCardBulk } from '../../lib/id-card-bulk';
import { estimateRollLabel } from '../../lib/roll-label';
import { rupiah } from '../../lib/format';

export function MerchPage() {
  const [photoSize, setPhotoSize] = useState<PhotoSize>('10R');
  const [photoQty, setPhotoQty] = useState('2');
  const [photoFrame, setPhotoFrame] = useState(true);

  const [toteMat, setToteMat] = useState<ToteMaterial>('blacu');
  const [toteQty, setToteQty] = useState('50');

  const [merchItem, setMerchItem] = useState<MerchItem>('ganci_akrilik');
  const [merchQty, setMerchQty] = useState('50');

  const [idQty, setIdQty] = useState('30');
  const [idHolder, setIdHolder] = useState(true);

  const [lblQty, setLblQty] = useState('1000');

  const photo = useMemo(() => estimatePhotoPrint({ size: photoSize, qty: Number(photoQty) || 1, withFrame: photoFrame }), [photoSize, photoQty, photoFrame]);
  const tote = useMemo(() => estimateToteBag({ material: toteMat, qty: Number(toteQty) || 10 }), [toteMat, toteQty]);
  const merch = useMemo(() => estimatePinKeychain({ item: merchItem, qty: Number(merchQty) || 10 }), [merchItem, merchQty]);
  const idCard = useMemo(() => estimateIdCardBulk({ qty: Number(idQty) || 1, doubleSided: true, withHolder: idHolder }), [idQty, idHolder]);
  const label = useMemo(() => estimateRollLabel({ labelWidthCm: 6, labelHeightCm: 4, qty: Number(lblQty) || 100, waterproof: true }), [lblQty]);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-5xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            <Gift className="size-3.5" aria-hidden="true" />
            Estimasi cepat merchandise &amp; foto
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)]">Kalkulator Foto, Tote Bag, ID Card &amp; Label Roll</h1>
          <p className="text-sm text-[var(--v2-text-muted)]">
            Hitung perkiraan harga kebutuhan merchandise komunitas, souvenir kantor, foto bingkai, dan stiker kemasan roll.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Foto */}
          <section className="oc-card space-y-4 p-6">
            <h2 className="text-base font-semibold text-[var(--v2-text-base)]">1. Cetak Foto &amp; Bingkai</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-faint)]">Ukuran</span>
                <Select aria-label="Ukuran foto" value={photoSize} onChange={(e) => setPhotoSize(e.target.value as PhotoSize)}>
                  {(['2R', '3R', '4R', '5R', '10R', '12R', '16R', '20R'] as PhotoSize[]).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </Select>
              </div>
              <label className="text-xs text-[var(--v2-text-faint)]">
                Qty
                <input type="number" min={1} value={photoQty} onChange={(e) => setPhotoQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4">
              <button
                type="button"
                onClick={() => setPhotoFrame((v) => !v)}
                className={`min-h-11 cursor-pointer rounded-[4px] border px-3 text-xs font-medium ${photoFrame ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]' : 'border-[var(--v2-border-muted)] text-[var(--v2-text-muted)]'}`}
              >
                {photoFrame ? '✓ ' : ''}Bingkai Minimalis
              </button>
              <p className="font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">{rupiah(photo.totalPrice)}</p>
            </div>
          </section>

          {/* Tote Bag */}
          <section className="oc-card space-y-4 p-6">
            <h2 className="text-base font-semibold text-[var(--v2-text-base)]">2. Tote Bag Custom</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-faint)]">Bahan</span>
                <Select aria-label="Bahan tote bag" value={toteMat} onChange={(e) => setToteMat(e.target.value as ToteMaterial)}>
                  <option value="spunbond">Spunbond</option>
                  <option value="blacu">Blacu</option>
                  <option value="kanvas">Kanvas Tebal</option>
                </Select>
              </div>
              <label className="text-xs text-[var(--v2-text-faint)]">
                Qty (≥10)
                <input type="number" min={10} value={toteQty} onChange={(e) => setToteQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
            </div>
            <div className="flex items-center justify-between rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4">
              <span className="font-mono text-xs tabular-nums text-[var(--v2-text-faint)]">{rupiah(tote.unitPrice)} / pcs</span>
              <p className="font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">{rupiah(tote.totalPrice)}</p>
            </div>
          </section>

          {/* Pin & Ganci */}
          <section className="oc-card space-y-4 p-6">
            <h2 className="text-base font-semibold text-[var(--v2-text-base)]">3. Pin, Ganci Akrilik &amp; Coaster</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-faint)]">Produk</span>
                <Select aria-label="Jenis merch" value={merchItem} onChange={(e) => setMerchItem(e.target.value as MerchItem)}>
                  <option value="pin_44">Pin Peniti 44mm</option>
                  <option value="pin_58">Pin Peniti 58mm</option>
                  <option value="ganci_akrilik">Ganci Akrilik</option>
                  <option value="coaster">Coaster Custom</option>
                </Select>
              </div>
              <label className="text-xs text-[var(--v2-text-faint)]">
                Qty (≥10)
                <input type="number" min={10} value={merchQty} onChange={(e) => setMerchQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
            </div>
            <div className="flex items-center justify-between rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4">
              <span className="font-mono text-xs tabular-nums text-[var(--v2-text-faint)]">{rupiah(merch.unitPrice)} / pcs</span>
              <p className="font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">{rupiah(merch.totalPrice)}</p>
            </div>
          </section>

          {/* ID Card & Label Roll */}
          <section className="oc-card space-y-4 p-6">
            <h2 className="text-base font-semibold text-[var(--v2-text-base)]">4. ID Card PVC &amp; Stiker Label Roll</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--v2-text-faint)]">
                Qty ID Card (2 sisi)
                <input type="number" min={1} value={idQty} onChange={(e) => setIdQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-faint)]">
                Qty Label Roll (6×4 cm)
                <input type="number" min={100} value={lblQty} onChange={(e) => setLblQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4 text-xs">
              <button
                type="button"
                onClick={() => setIdHolder((v) => !v)}
                className={`min-h-11 cursor-pointer rounded-[4px] border px-3 font-medium ${idHolder ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]' : 'border-[var(--v2-border-muted)] text-[var(--v2-text-muted)]'}`}
              >
                {idHolder ? '✓ ' : ''}Holder
              </button>
              <div className="text-right font-mono tabular-nums text-[var(--v2-text-muted)]">
                <p>ID: <strong className="text-[var(--v2-text-base)]">{rupiah(idCard.totalPrice)}</strong></p>
                <p>Label ({label.rollsNeeded} roll): <strong className="text-[var(--v2-text-base)]">{rupiah(label.totalPrice)}</strong></p>
              </div>
            </div>
          </section>
        </div>

        <div className="flex flex-wrap gap-3">
          <AppLink href="/order" className="oc-btn-contrast inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-semibold">
            Pesan Sekarang
          </AppLink>
          <AppLink href="/paket" className="oc-btn-neutral inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-medium">
            Lihat Paket Bundling UMKM
          </AppLink>
        </div>
      </section>
          </main>
      <Footer />
    </div>
  );
}
