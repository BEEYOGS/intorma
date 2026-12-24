'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { calculateBannerCutSize } from '../../../src/lib/banner-hem';
import { estimateStickerContour, type CutComplexity } from '../../../src/lib/sticker-contour';
import { recommendColorProfile, type PrintProcess } from '../../../src/lib/color-profile';
import { buildSpkTags } from '../../../src/lib/order-note-tag';
import { sumPrintAreas } from '../../../src/lib/print-area';
import { rupiah } from '../../../src/lib/format';

export default function AdminPlotterPage() {
  const [bw, setBw] = useState('300');
  const [bh, setBh] = useState('100');
  const [hem, setHem] = useState('4');
  const [pocket, setPocket] = useState(false);

  const [cutQty, setCutQty] = useState('120');
  const [cutSheets, setCutSheets] = useState('3');
  const [cutComp, setCutComp] = useState<CutComplexity>('custom');

  const [proc, setProc] = useState<PrintProcess>('large_format');

  const [tagMa, setTagMa] = useState('6');
  const [tagLam, setTagLam] = useState<'none' | 'doff' | 'glossy'>('doff');
  const [tagUrgent, setTagUrgent] = useState(true);
  const [tagInstall, setTagInstall] = useState(false);

  const cut = useMemo(() => calculateBannerCutSize({ finishWidthCm: Number(bw) || 20, finishHeightCm: Number(bh) || 20, hemCm: Number(hem) || 0, polePocketTopBottom: pocket }), [bw, bh, hem, pocket]);
  const contour = useMemo(() => estimateStickerContour({ qty: Number(cutQty) || 1, sheets: Number(cutSheets) || 1, complexity: cutComp }), [cutQty, cutSheets, cutComp]);
  const icc = useMemo(() => recommendColorProfile(proc), [proc]);
  const tags = useMemo(() => buildSpkTags({ eyeletCount: Number(tagMa) || 0, laminated: tagLam === 'none' ? null : tagLam, urgent: tagUrgent, install: tagInstall }), [tagMa, tagLam, tagUrgent, tagInstall]);
  const bill = useMemo(() => sumPrintAreas([{ widthCm: Number(bw) || 0, heightCm: Number(bh) || 0, qty: 1 }], 1), [bw, bh]);

  return (
    <NextAdminShell title="Plotter, ICC & Tag SPK">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Hem Spanduk, Contour Plotter, ICC &amp; Tag SPK</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Alat presisi potong bahan spanduk, estimasi waktu cutting contour, profil warna mesin, dan generator tag papan SPK.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">1. Ukuran Potong Bahan Spanduk (Hem)</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)]">Lebar Jadi (cm)<input type="number" value={bw} onChange={(e) => setBw(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Tinggi Jadi (cm)<input type="number" value={bh} onChange={(e) => setBh(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Lipat Tepi (cm)<input type="number" value={hem} onChange={(e) => setHem(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <button type="button" onClick={() => setPocket((v) => !v)} className={`min-h-10 cursor-pointer rounded-md border px-3 text-xs font-medium ${pocket ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}>{pocket ? '✓ ' : ''}Selongsong Pipa</button>
              <div className="text-right font-mono text-xs">
                <p className="text-base font-semibold text-[var(--accent)]">{cut.cutWidthCm} × {cut.cutHeightCm} cm</p>
                <p className="text-[var(--text-muted)]">Potong {cut.cutAreaM2} m² · Tagih {bill.totalBillableM2} m²</p>
              </div>
            </div>
          </section>

          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">2. Cutting Contour Stiker Plotter</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)]">Total Pcs<input type="number" value={cutQty} onChange={(e) => setCutQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Lembar A3+<input type="number" value={cutSheets} onChange={(e) => setCutSheets(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <div><span className="mb-1 block text-xs text-[var(--text-muted)]">Bentuk</span><Select aria-label="Bentuk cutting" value={cutComp} onChange={(e) => setCutComp(e.target.value as CutComplexity)}><option value="kotak">Kotak</option><option value="bulat">Bulat</option><option value="custom">Custom</option></Select></div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <span className="font-mono text-sm">± <strong>{contour.estimatedMinutes} menit</strong></span>
              <span className="font-mono text-lg font-semibold text-[var(--accent)]">{rupiah(contour.cuttingFee)}</span>
            </div>
          </section>

          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">3. Rekomendasi ICC Color Profile</h2>
            <Select aria-label="Proses cetak" value={proc} onChange={(e) => setProc(e.target.value as PrintProcess)}>
              <option value="large_format">Large Format (Outdoor / Flexi)</option>
              <option value="laser_a3">Laser A3+ (Kertas / Stiker)</option>
              <option value="sublimasi">Sublimasi (Jersey / Mug)</option>
              <option value="digital_web">Digital / Web Katalog</option>
            </Select>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs space-y-1">
              <p className="font-mono text-sm font-semibold text-[var(--accent)]">{icc.profile} · {icc.colorSpace}</p>
              <p className="text-[var(--text-secondary)]">{icc.tip}</p>
            </div>
          </section>

          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">4. Generator Tag Instruksi SPK</h2>
            <div className="flex flex-wrap items-end gap-3">
              <label className="w-24 text-xs text-[var(--text-muted)]">Mata Ayam<input type="number" min={0} value={tagMa} onChange={(e) => setTagMa(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <div className="w-32"><span className="mb-1 block text-xs text-[var(--text-muted)]">Laminasi</span><Select aria-label="Laminasi" value={tagLam} onChange={(e) => setTagLam(e.target.value as 'none' | 'doff' | 'glossy')}><option value="none">Tanpa</option><option value="doff">Doff</option><option value="glossy">Glossy</option></Select></div>
              <button type="button" onClick={() => setTagUrgent((v) => !v)} className={`min-h-11 cursor-pointer rounded-md border px-3 text-xs font-medium ${tagUrgent ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}>Kilat</button>
              <button type="button" onClick={() => setTagInstall((v) => !v)} className={`min-h-11 cursor-pointer rounded-md border px-3 text-xs font-medium ${tagInstall ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}>Pasang</button>
            </div>
            <div className="flex flex-wrap gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              {tags.length === 0 ? <span className="text-xs text-[var(--text-muted)]">Belum ada tag dipilih.</span> : tags.map((t) => (
                <span key={t} className="rounded bg-[var(--accent)] px-2.5 py-1 font-mono text-xs font-bold text-[var(--on-accent)]">{t}</span>
              ))}
            </div>
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
