'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { estimateStandingBanner, type BannerPrintMedia, type StandType } from '../../../src/lib/banner-stand';
import { estimateScreenPrint, type InkType } from '../../../src/lib/screen-print';
import { estimateDtfMeter } from '../../../src/lib/dtf-meter';
import { estimateUvFlatbed } from '../../../src/lib/uv-flatbed';
import { estimateEnvelopeOrder, type EnvelopeSize } from '../../../src/lib/envelope-calc';
import { calculateDpSplit, type DpPercent } from '../../../src/lib/dp-split';
import { rupiah } from '../../../src/lib/format';

export default function AdminSablonUvPage() {
  // Standing Banner
  const [stType, setStType] = useState<StandType>('roll_up_80');
  const [stMedia, setStMedia] = useState<BannerPrintMedia>('albatros_luster');
  const [stQty, setStQty] = useState('4');
  const [printOnly, setPrintOnly] = useState(false);

  // Sablon Kaos
  const [spQty, setSpQty] = useState('24');
  const [spColors, setSpColors] = useState('3');
  const [spInk, setSpInk] = useState<InkType>('plastisol');
  const [spA3, setSpA3] = useState(true);

  // DTF Meteran
  const [dtfW, setDtfW] = useState('28');
  const [dtfH, setDtfH] = useState('35');
  const [dtfQty, setDtfQty] = useState('12');
  const [dtfPress, setDtfPress] = useState(true);

  // UV Flatbed
  const [uvW, setUvW] = useState('8.6');
  const [uvH, setUvH] = useState('5.4');
  const [uvQty, setUvQty] = useState('25');
  const [uvWhite, setUvWhite] = useState(true);
  const [uvVarnish, setUvVarnish] = useState(true);

  // Amplop & Kop
  const [envSize, setEnvSize] = useState<EnvelopeSize>('kabinet');
  const [envBoxes, setEnvBoxes] = useState('5');
  const [envAdd, setEnvAdd] = useState(true);

  // DP Split
  const [dpPercent, setDpPercent] = useState<DpPercent>(50);

  const stand = useMemo(
    () => estimateStandingBanner({ type: stType, media: stMedia, qty: Number(stQty) || 1, printOnly }),
    [stType, stMedia, stQty, printOnly],
  );
  const screen = useMemo(
    () => estimateScreenPrint({ qty: Number(spQty) || 1, colors: Number(spColors) || 1, inkType: spInk, isA3: spA3 }),
    [spQty, spColors, spInk, spA3],
  );
  const dtf = useMemo(
    () => estimateDtfMeter({ designWidthCm: Number(dtfW) || 10, designHeightCm: Number(dtfH) || 10, qty: Number(dtfQty) || 1, withPressFee: dtfPress }),
    [dtfW, dtfH, dtfQty, dtfPress],
  );
  const uv = useMemo(
    () => estimateUvFlatbed({ widthCm: Number(uvW) || 5, heightCm: Number(uvH) || 5, qty: Number(uvQty) || 1, withWhiteInk: uvWhite, withSpotVarnish: uvVarnish }),
    [uvW, uvH, uvQty, uvWhite, uvVarnish],
  );
  const env = useMemo(
    () => estimateEnvelopeOrder({ size: envSize, boxes: Number(envBoxes) || 1, withWindowOrSeal: envAdd }),
    [envSize, envBoxes, envAdd],
  );
  const dp = useMemo(() => calculateDpSplit(screen.grandTotal, dpPercent), [screen.grandTotal, dpPercent]);

  return (
    <NextAdminShell title="Sablon, DTF & UV">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Kalkulator Sablon, DTF, UV &amp; Standing Banner</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Hitung cepat biaya standing banner, sablon kaos manual, DTF meteran, UV flatbed, amplop/kop surat, serta skema DP.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* 1. Standing Banner */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">1. Standing Banner</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <span className="mb-1 block text-xs text-[var(--text-muted)]">Tipe Stand</span>
                <Select aria-label="Tipe standing banner" value={stType} onChange={(e) => setStType(e.target.value as StandType)}>
                  <option value="x_banner">X-Banner (60×160)</option>
                  <option value="y_banner">Y-Banner (60×160)</option>
                  <option value="roll_up_60">Roll-Up 60×160</option>
                  <option value="roll_up_80">Roll-Up 80×200</option>
                  <option value="tripod">Tripod Banner</option>
                </Select>
              </div>
              <div>
                <span className="mb-1 block text-xs text-[var(--text-muted)]">Media</span>
                <Select aria-label="Media cetak" value={stMedia} onChange={(e) => setStMedia(e.target.value as BannerPrintMedia)}>
                  <option value="flexi_280">Flexi 280g</option>
                  <option value="flexi_340">Flexi 340g</option>
                  <option value="albatros_luster">Albatros / Luster</option>
                </Select>
              </div>
              <label className="text-xs text-[var(--text-muted)]">
                Qty
                <input type="number" min={1} value={stQty} onChange={(e) => setStQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <button
                type="button"
                onClick={() => setPrintOnly((v) => !v)}
                className={`min-h-10 cursor-pointer rounded-md border px-3 text-xs font-medium ${
                  printOnly ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'
                }`}
              >
                {printOnly ? '✓ ' : ''}Cetak Saja
              </button>
              <div className="text-right">
                <p className="text-[11px] text-[var(--text-muted)]">{rupiah(stand.unitPrice)}/set · Diskon {stand.discountPercent}%</p>
                <p className="font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">{rupiah(stand.totalPrice)}</p>
              </div>
            </div>
          </section>

          {/* 2. Sablon Kaos Manual */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">2. Sablon Kaos Manual + DP</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)]">
                Qty Kaos
                <input type="number" min={1} value={spQty} onChange={(e) => setSpQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Jumlah Warna
                <input type="number" min={1} max={8} value={spColors} onChange={(e) => setSpColors(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <div>
                <span className="mb-1 block text-xs text-[var(--text-muted)]">Tinta</span>
                <Select aria-label="Jenis tinta sablon" value={spInk} onChange={(e) => setSpInk(e.target.value as InkType)}>
                  <option value="rubber">Rubber</option>
                  <option value="plastisol">Plastisol</option>
                  <option value="discharge">Discharge</option>
                </Select>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSpA3((v) => !v)}
                className={`min-h-10 cursor-pointer rounded-md border px-3 text-xs font-medium ${
                  spA3 ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'
                }`}
              >
                {spA3 ? '✓ ' : ''}Area Besar A3
              </button>
              <div className="flex gap-1.5">
                {([30, 50, 70, 100] as DpPercent[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setDpPercent(p)}
                    className={`min-h-10 cursor-pointer rounded-md border px-2.5 font-mono text-xs ${
                      dpPercent === p ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-muted)]'
                    }`}
                  >
                    DP {p}%
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Total + Afdruk ({rupiah(screen.screenSetupCost)})</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">{rupiah(screen.grandTotal)}</p>
              </div>
              <div className="text-right">
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">DP {dp.dpPercent}% / Sisa</p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums">{rupiah(dp.dpAmount)} / {rupiah(dp.remainingAmount)}</p>
              </div>
            </div>
          </section>

          {/* 3. DTF Meteran */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">3. Cetak DTF Roll 58 cm</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)]">
                Lebar (cm)
                <input type="number" min={2} value={dtfW} onChange={(e) => setDtfW(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Tinggi (cm)
                <input type="number" min={2} value={dtfH} onChange={(e) => setDtfH(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Qty
                <input type="number" min={1} value={dtfQty} onChange={(e) => setDtfQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <button
                type="button"
                onClick={() => setDtfPress((v) => !v)}
                className={`min-h-10 cursor-pointer rounded-md border px-3 text-xs font-medium ${
                  dtfPress ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'
                }`}
              >
                {dtfPress ? '✓ ' : ''}Jasa Press
              </button>
              <div className="text-right">
                <p className="text-[11px] text-[var(--text-muted)]">{dtf.perRow}/baris · {dtf.metersNeeded} m lari</p>
                <p className="font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">{rupiah(dtf.totalCost)}</p>
              </div>
            </div>
          </section>

          {/* 4. UV Flatbed */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">4. Cetak UV Flatbed</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)]">
                Lebar (cm)
                <input type="number" min={1} step="0.1" value={uvW} onChange={(e) => setUvW(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Tinggi (cm)
                <input type="number" min={1} step="0.1" value={uvH} onChange={(e) => setUvH(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Qty
                <input type="number" min={1} value={uvQty} onChange={(e) => setUvQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setUvWhite((v) => !v)}
                  className={`min-h-10 cursor-pointer rounded-md border px-2.5 text-xs font-medium ${
                    uvWhite ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'
                  }`}
                >
                  {uvWhite ? '✓ ' : ''}White Ink
                </button>
                <button
                  type="button"
                  onClick={() => setUvVarnish((v) => !v)}
                  className={`min-h-10 cursor-pointer rounded-md border px-2.5 text-xs font-medium ${
                    uvVarnish ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'
                  }`}
                >
                  {uvVarnish ? '✓ ' : ''}Varnish
                </button>
              </div>
              <p className="font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">{rupiah(uv.totalCost)}</p>
            </div>
          </section>
        </div>

        {/* 5. Amplop & Kop Surat */}
        <section className="card grid gap-6 p-6 md:grid-cols-2">
          <div className="space-y-3">
            <h2 className="text-base font-semibold">5. Amplop &amp; Kop Surat Kantor</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="mb-1 block text-xs text-[var(--text-muted)]">Ukuran</span>
                <Select aria-label="Ukuran amplop atau kop" value={envSize} onChange={(e) => setEnvSize(e.target.value as EnvelopeSize)}>
                  <option value="dl">Amplop DL (110×230)</option>
                  <option value="kabinet">Amplop Kabinet</option>
                  <option value="a5">Amplop A5</option>
                  <option value="a4_kop">Kop Surat A4 HVS 100g</option>
                </Select>
              </div>
              <label className="text-xs text-[var(--text-muted)]">
                Jumlah Box (isi 100)
                <input type="number" min={1} value={envBoxes} onChange={(e) => setEnvBoxes(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
            </div>
            <button
              type="button"
              onClick={() => setEnvAdd((v) => !v)}
              className={`min-h-10 cursor-pointer rounded-md border px-3 text-xs font-medium ${
                envAdd ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'
              }`}
            >
              {envAdd ? '✓ ' : ''}Jendela / Seal Perekat
            </button>
          </div>
          <div className="flex flex-col justify-center rounded-lg border border-[var(--border)] bg-[var(--bg)] p-5">
            <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
              Total {env.totalPcs.toLocaleString('id-ID')} pcs · Diskon {env.discountPercent}%
            </p>
            <p className="mt-1 font-mono text-3xl font-semibold text-[var(--accent)] tabular-nums">
              {rupiah(env.totalPrice)}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Harga efektif per box: <strong className="font-mono">{rupiah(env.pricePerBox)}</strong>
            </p>
          </div>
        </section>
      </div>
    </NextAdminShell>
  );
}
