'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { estimateNeonFlex } from '../../../src/lib/neon-flex';
import { estimateCarWrap, type VehicleType, type WrapCoverage } from '../../../src/lib/car-wrap';
import { estimatePlaqueOrder, type PlaqueMaterial } from '../../../src/lib/trophy-plaque';
import { estimateJerseyOrder } from '../../../src/lib/uniform-jersey';
import { estimateNcrBooks, type NcrSize } from '../../../src/lib/nota-ncr';
import { calculateOvertimePay } from '../../../src/lib/work-shift';
import { rupiah } from '../../../src/lib/format';

export default function AdminSignageProPage() {
  const [ledM, setLedM] = useState('4');
  const [acW, setAcW] = useState('100');
  const [acH, setAcH] = useState('40');
  const [outdoor, setOutdoor] = useState(true);

  const [vehicle, setVehicle] = useState<VehicleType>('mpv_suv');
  const [coverage, setCoverage] = useState<WrapCoverage>('half');

  const [plqMat, setPlqMat] = useState<PlaqueMaterial>('akrilik_8mm');
  const [plqQty, setPlqQty] = useState('10');
  const [plqBox, setPlqBox] = useState(true);

  const [jrsQty, setJrsQty] = useState('24');
  const [jrsPants, setJrsPants] = useState(true);

  const [ncrSize, setNcrSize] = useState<NcrSize>('half_f4');
  const [ncrPly, setNcrPly] = useState<'1' | '2' | '3' | '4'>('3');
  const [ncrBooks, setNcrBooks] = useState('20');

  const [otRate, setOtRate] = useState('20000');
  const [otHours, setOtHours] = useState('3');

  const neon = useMemo(() => estimateNeonFlex({ ledMeters: Number(ledM) || 1, backingWidthCm: Number(acW) || 30, backingHeightCm: Number(acH) || 20, outdoor }), [ledM, acW, acH, outdoor]);
  const wrap = useMemo(() => estimateCarWrap({ vehicle, coverage, withLamination: true }), [vehicle, coverage]);
  const plaque = useMemo(() => estimatePlaqueOrder({ material: plqMat, qty: Number(plqQty) || 1, withVelvetBox: plqBox }), [plqMat, plqQty, plqBox]);
  const jersey = useMemo(() => estimateJerseyOrder({ qty: Number(jrsQty) || 1, includePants: jrsPants }), [jrsQty, jrsPants]);
  const ncr = useMemo(() => estimateNcrBooks({ size: ncrSize, ply: Number(ncrPly) as 1 | 2 | 3 | 4, books: Number(ncrBooks) || 10, withNumerator: true }), [ncrSize, ncrPly, ncrBooks]);
  const ot = useMemo(() => calculateOvertimePay({ hourlyRate: Number(otRate) || 0, overtimeHours: Number(otHours) || 0 }), [otRate, otHours]);

  return (
    <NextAdminShell title="Signage Pro & Lembur">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Neon Flex, Car Wrap, Plakat, Jersey &amp; Lembur</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Estimasi cepat untuk pekerjaan khusus bernilai besar dan perhitungan lembur operator studio.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">1. Neon Flex Custom</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)]">LED (m)<input type="number" min={1} value={ledM} onChange={(e) => setLedM(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Lebar (cm)<input type="number" min={10} value={acW} onChange={(e) => setAcW(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Tinggi (cm)<input type="number" min={10} value={acH} onChange={(e) => setAcH(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <button type="button" onClick={() => setOutdoor((v) => !v)} className={`min-h-10 cursor-pointer rounded-md border px-3 text-xs font-medium ${outdoor ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}>{outdoor ? '✓ ' : ''}Outdoor</button>
              <div className="text-right">
                <p className="text-[11px] text-[var(--text-muted)]">Adaptor min {neon.adapterWatts}W</p>
                <p className="font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">{rupiah(neon.totalPrice)}</p>
              </div>
            </div>
          </section>

          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">2. Branding Mobil &amp; Decal Motor</h2>
            <div className="grid grid-cols-2 gap-3">
              <div><span className="mb-1 block text-xs text-[var(--text-muted)]">Kendaraan</span><Select aria-label="Jenis kendaraan" value={vehicle} onChange={(e) => setVehicle(e.target.value as VehicleType)}><option value="motor">Motor</option><option value="hatchback">Hatchback / Sedan</option><option value="mpv_suv">MPV / SUV</option><option value="pickup_box">Pickup / Box</option></Select></div>
              <div><span className="mb-1 block text-xs text-[var(--text-muted)]">Area Wrap</span><Select aria-label="Cakupan wrap" value={coverage} onChange={(e) => setCoverage(e.target.value as WrapCoverage)}><option value="partial">Partial (35%)</option><option value="half">Half Wrap (60%)</option><option value="full">Full Wrap (100%)</option></Select></div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <span className="text-xs text-[var(--text-muted)]">Est. luas {wrap.areaM2} m² (termasuk pasang)</span>
              <p className="font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">{rupiah(wrap.totalPrice)}</p>
            </div>
          </section>

          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">3. Plakat &amp; Box Bludru</h2>
            <div className="grid grid-cols-2 gap-3">
              <div><span className="mb-1 block text-xs text-[var(--text-muted)]">Bahan</span><Select aria-label="Bahan plakat" value={plqMat} onChange={(e) => setPlqMat(e.target.value as PlaqueMaterial)}><option value="akrilik_8mm">Akrilik 8mm</option><option value="kayu_grafir">Kayu Grafir</option><option value="resin_custom">Resin Custom</option></Select></div>
              <label className="text-xs text-[var(--text-muted)]">Qty<input type="number" min={1} value={plqQty} onChange={(e) => setPlqQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <button type="button" onClick={() => setPlqBox((v) => !v)} className={`min-h-10 cursor-pointer rounded-md border px-3 text-xs font-medium ${plqBox ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}>{plqBox ? '✓ ' : ''}Box Bludru</button>
              <p className="font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">{rupiah(plaque.totalPrice)}</p>
            </div>
          </section>

          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">4. Jersey Tim Full Print</h2>
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex-1 text-xs text-[var(--text-muted)]">Qty Jersey<input type="number" min={1} value={jrsQty} onChange={(e) => setJrsQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <button type="button" onClick={() => setJrsPants((v) => !v)} className={`min-h-11 cursor-pointer rounded-md border px-3 text-xs font-medium ${jrsPants ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}>{jrsPants ? '✓ ' : ''}Termasuk Celana</button>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <span className="text-xs text-[var(--text-muted)]">{rupiah(jersey.unitPrice)}/set · Diskon {jersey.discountPercent}%</span>
              <p className="font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">{rupiah(jersey.totalPrice)}</p>
            </div>
          </section>

          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">5. Nota &amp; Surat Jalan NCR</h2>
            <div className="grid grid-cols-3 gap-3">
              <div><span className="mb-1 block text-xs text-[var(--text-muted)]">Ukuran</span><Select aria-label="Ukuran NCR" value={ncrSize} onChange={(e) => setNcrSize(e.target.value as NcrSize)}><option value="f4">F4</option><option value="half_f4">1/2 F4</option><option value="third_f4">1/3 F4</option><option value="quarter_f4">1/4 F4</option></Select></div>
              <div><span className="mb-1 block text-xs text-[var(--text-muted)]">Rangkap</span><Select aria-label="Jumlah ply" value={ncrPly} onChange={(e) => setNcrPly(e.target.value as '1' | '2' | '3' | '4')}><option value="1">1 Ply</option><option value="2">2 Ply</option><option value="3">3 Ply</option><option value="4">4 Ply</option></Select></div>
              <label className="text-xs text-[var(--text-muted)]">Buku (≥10)<input type="number" min={10} value={ncrBooks} onChange={(e) => setNcrBooks(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <span className="text-xs text-[var(--text-muted)]">{rupiah(ncr.pricePerBook)}/buku (+ numerator)</span>
              <p className="font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">{rupiah(ncr.totalPrice)}</p>
            </div>
          </section>

          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">6. Upah Lembur Operator</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--text-muted)]">Tarif / Jam (Rp)<input type="number" min={0} value={otRate} onChange={(e) => setOtRate(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Jam Lembur<input type="number" min={0} step="0.5" value={otHours} onChange={(e) => setOtHours(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <span className="text-xs text-[var(--text-muted)]">Jam ke-1 (1,5×) + lanjutan (2×)</span>
              <p className="font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">{rupiah(ot.totalOvertime)}</p>
            </div>
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
