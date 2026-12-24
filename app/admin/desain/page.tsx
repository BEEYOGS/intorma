'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { hexToCmyk } from '../../../src/lib/cmyk-convert';
import { calculateBleedGuide } from '../../../src/lib/bleed-guide';
import { scaleProportional } from '../../../src/lib/aspect-ratio';
import { recommendedBannerFontCm } from '../../../src/lib/font-readability';
import { evaluateMarginHealth } from '../../../src/lib/margin-check';
import { formatStudioDocNumber, type DocPrefix } from '../../../src/lib/studio-doc-number';
import { rupiah } from '../../../src/lib/format';

export default function AdminDesainPage() {
  // CMYK
  const [hex, setHex] = useState('#f97316');

  // Bleed
  const [trimW, setTrimW] = useState('9');
  const [trimH, setTrimH] = useState('5.5');
  const [bleedMm, setBleedMm] = useState('3');

  // Aspect Ratio
  const [srcW, setSrcW] = useState('1920');
  const [srcH, setSrcH] = useState('1080');
  const [tgtW, setTgtW] = useState('300');

  // Font Readability
  const [distM, setDistM] = useState('10');

  // Margin Health
  const [hpp, setHpp] = useState('45000');
  const [sell, setSell] = useState('85000');

  // Doc Number
  const [docPrefix, setDocPrefix] = useState<DocPrefix>('INV');
  const [docSeq, setDocSeq] = useState('12');

  const cmyk = useMemo(() => hexToCmyk(hex), [hex]);
  const bleed = useMemo(
    () => calculateBleedGuide({ trimWidthCm: Number(trimW) || 1, trimHeightCm: Number(trimH) || 1, bleedMm: Number(bleedMm) || 0 }),
    [trimW, trimH, bleedMm],
  );
  const ratio = useMemo(
    () => scaleProportional({ sourceWidth: Number(srcW) || 1, sourceHeight: Number(srcH) || 1, targetWidth: Number(tgtW) || 1 }),
    [srcW, srcH, tgtW],
  );
  const font = useMemo(() => recommendedBannerFontCm(Number(distM) || 1), [distM]);
  const margin = useMemo(() => evaluateMarginHealth(Number(hpp) || 0, Number(sell) || 0), [hpp, sell]);
  const docNo = useMemo(() => formatStudioDocNumber(docPrefix, Number(docSeq) || 1), [docPrefix, docSeq]);

  return (
    <NextAdminShell title="Alat Desainer Studio">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Alat Bantu Desainer &amp; Produksi</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Konverter CMYK, panduan bleed/safe area, skala proporsional, jarak baca spanduk, cek margin, dan penomoran dokumen resmi.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* 1. HEX -> CMYK */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">1. Konverter HEX → CMYK</h2>
            <div className="flex items-end gap-3">
              <label className="flex-1 text-xs text-[var(--text-muted)]">
                Kode Warna HEX
                <input value={hex} onChange={(e) => setHex(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-sm text-[var(--text-primary)]" />
              </label>
              <div className="size-11 shrink-0 rounded-md border border-[var(--border)]" style={{ backgroundColor: hex }} />
            </div>
            <div className="grid grid-cols-4 gap-2 text-center font-mono text-sm">
              {[
                { label: 'C', val: cmyk.cmyk.c },
                { label: 'M', val: cmyk.cmyk.m },
                { label: 'Y', val: cmyk.cmyk.y },
                { label: 'K', val: cmyk.cmyk.k },
              ].map((ch) => (
                <div key={ch.label} className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5">
                  <p className="text-[10px] text-[var(--text-muted)]">{ch.label}</p>
                  <p className="mt-0.5 font-semibold tabular-nums">{ch.val}%</p>
                </div>
              ))}
            </div>
            {cmyk.gamutWarning && <p className="text-xs text-amber-400">{cmyk.gamutWarning}</p>}
          </section>

          {/* 2. Bleed & Safe Area */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">2. Bleed &amp; Safe Area</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)]">
                Lebar Jadi (cm)
                <input type="number" min={1} step="0.1" value={trimW} onChange={(e) => setTrimW(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Tinggi Jadi (cm)
                <input type="number" min={1} step="0.1" value={trimH} onChange={(e) => setTrimH(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Bleed (mm)
                <input type="number" min={0} value={bleedMm} onChange={(e) => setBleedMm(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-sm">
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Ukuran Kanvas (+Bleed)</p>
                <p className="mt-1 font-mono font-semibold text-[var(--accent)] tabular-nums">
                  {bleed.canvasWidthCm} × {bleed.canvasHeightCm} cm
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Area Aman Teks</p>
                <p className="mt-1 font-mono font-semibold tabular-nums">
                  {bleed.safeWidthCm} × {bleed.safeHeightCm} cm
                </p>
              </div>
            </div>
          </section>

          {/* 3. Aspek Rasio */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">3. Skala Proporsional</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)]">
                Lebar Asal
                <input type="number" min={1} value={srcW} onChange={(e) => setSrcW(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Tinggi Asal
                <input type="number" min={1} value={srcH} onChange={(e) => setSrcH(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Lebar Target (cm)
                <input type="number" min={1} value={tgtW} onChange={(e) => setTgtW(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <span className="text-xs text-[var(--text-muted)]">Rasio {ratio.ratioLabel}</span>
              <span className="font-mono text-lg font-semibold text-[var(--accent)] tabular-nums">
                Tinggi Pas: {ratio.targetHeight} cm
              </span>
            </div>
          </section>

          {/* 4. Jarak Baca Font */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">4. Tinggi Huruf Jarak Baca</h2>
            <label className="block text-xs text-[var(--text-muted)]">
              Jarak Pandang (meter)
              <input type="number" min={1} value={distM} onChange={(e) => setDistM(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
            </label>
            <div className="grid grid-cols-3 gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 text-center font-mono text-sm">
              <div>
                <p className="text-[10px] text-[var(--text-muted)]">Min Isi</p>
                <p className="mt-1 font-semibold tabular-nums">{font.minBodyCm} cm</p>
              </div>
              <div>
                <p className="text-[10px] text-[var(--text-muted)]">Min Judul</p>
                <p className="mt-1 font-semibold tabular-nums">{font.minHeadingCm} cm</p>
              </div>
              <div>
                <p className="text-[10px] text-[var(--text-muted)]">Ideal</p>
                <p className="mt-1 font-semibold text-[var(--accent)] tabular-nums">{font.idealHeadingCm} cm</p>
              </div>
            </div>
          </section>

          {/* 5. Kesehatan Margin */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">5. Cek Kesehatan Margin</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--text-muted)]">
                HPP / Modal (Rp)
                <input type="number" min={0} value={hpp} onChange={(e) => setHpp(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Harga Jual (Rp)
                <input type="number" min={0} value={sell} onChange={(e) => setSell(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <div>
                <p className={`font-mono text-xs font-semibold ${margin.status === 'SEHAT' ? 'text-emerald-400' : margin.status === 'TIPIS' ? 'text-amber-400' : 'text-[var(--danger-fg)]'}`}>
                  {margin.status} · Margin {margin.marginPercent}%
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">Min ideal (35%): {rupiah(margin.recommendedMinPrice)}</p>
              </div>
              <p className="font-mono text-lg font-semibold tabular-nums">{rupiah(margin.profit)}</p>
            </div>
          </section>

          {/* 6. Penomoran Dokumen */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">6. Generator Nomor Dokumen</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="mb-1 block text-xs text-[var(--text-muted)]">Jenis Dokumen</span>
                <Select aria-label="Jenis dokumen" value={docPrefix} onChange={(e) => setDocPrefix(e.target.value as DocPrefix)}>
                  <option value="INV">Invoice (INV)</option>
                  <option value="SPK">Surat Kerja (SPK)</option>
                  <option value="QUO">Penawaran (QUO)</option>
                </Select>
              </div>
              <label className="text-xs text-[var(--text-muted)]">
                Nomor Urut
                <input type="number" min={1} value={docSeq} onChange={(e) => setDocSeq(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-center">
              <p className="font-mono text-xl font-semibold text-[var(--accent)]">{docNo}</p>
            </div>
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
