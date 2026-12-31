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
import { digitsOnly, formatIdInput, rupiah } from '../../../src/lib/format';

export default function AdminDesainPage() {
  const [hex, setHex] = useState('#f97316');

  const [trimW, setTrimW] = useState('9');
  const [trimH, setTrimH] = useState('5.5');
  const [bleedMm, setBleedMm] = useState('3');

  const [srcW, setSrcW] = useState('1920');
  const [srcH, setSrcH] = useState('1080');
  const [tgtW, setTgtW] = useState('300');

  const [distM, setDistM] = useState('10');

  const [hpp, setHpp] = useState('45000');
  const [sell, setSell] = useState('85000');

  const [docPrefix, setDocPrefix] = useState<DocPrefix>('INV');
  const [docSeq, setDocSeq] = useState('12');

  const cmyk = useMemo(() => hexToCmyk(hex), [hex]);
  const bleed = useMemo(
    () =>
      calculateBleedGuide({
        trimWidthCm: Number(trimW) || 1,
        trimHeightCm: Number(trimH) || 1,
        bleedMm: Number(bleedMm) || 0,
      }),
    [trimW, trimH, bleedMm],
  );
  const ratio = useMemo(
    () =>
      scaleProportional({
        sourceWidth: Number(srcW) || 1,
        sourceHeight: Number(srcH) || 1,
        targetWidth: Number(tgtW) || 1,
      }),
    [srcW, srcH, tgtW],
  );
  const font = useMemo(() => recommendedBannerFontCm(Number(distM) || 1), [distM]);
  const margin = useMemo(
    () => evaluateMarginHealth(Number(hpp) || 0, Number(sell) || 0),
    [hpp, sell],
  );
  const docNo = useMemo(
    () => formatStudioDocNumber(docPrefix, Number(docSeq) || 1),
    [docPrefix, docSeq],
  );

  return (
    <NextAdminShell title="Alat Desainer Studio">
      <div className="space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Alat Bantu Desainer &amp; Produksi
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)]">
            Konverter CMYK, panduan bleed/safe area, skala proporsional, jarak baca spanduk, cek margin, dan penomoran dokumen resmi.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              1. Konverter HEX → CMYK
            </h2>
            <div className="flex items-end gap-3">
              <label className="flex-1 text-xs text-[var(--v2-text-muted)]">
                Kode Warna HEX
                <input
                  value={hex}
                  onChange={(e) => setHex(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm"
                />
              </label>
              <div
                className="size-10 shrink-0 rounded-[4px] border-[0.5px] border-[var(--v2-border-strong)]"
                style={{ backgroundColor: hex }}
              />
            </div>
            <div className="grid grid-cols-4 gap-2 text-center font-mono text-sm">
              {[
                { label: 'C', val: cmyk.cmyk.c },
                { label: 'M', val: cmyk.cmyk.m },
                { label: 'Y', val: cmyk.cmyk.y },
                { label: 'K', val: cmyk.cmyk.k },
              ].map((ch) => (
                <div
                  key={ch.label}
                  className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-2.5"
                >
                  <p className="text-[10px] text-[var(--v2-text-faint)]">{ch.label}</p>
                  <p className="mt-0.5 font-semibold tabular-nums text-[var(--v2-text-base)]">
                    {ch.val}%
                  </p>
                </div>
              ))}
            </div>
            {cmyk.gamutWarning && (
              <p className="text-xs text-[var(--v2-warning-fg)]">{cmyk.gamutWarning}</p>
            )}
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              2. Bleed &amp; Safe Area
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Lebar Jadi (cm)
                <input
                  type="number"
                  min={1}
                  step="0.1"
                  value={trimW}
                  onChange={(e) => setTrimW(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Tinggi Jadi (cm)
                <input
                  type="number"
                  min={1}
                  step="0.1"
                  value={trimH}
                  onChange={(e) => setTrimH(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Bleed (mm)
                <input
                  type="number"
                  min={0}
                  value={bleedMm}
                  onChange={(e) => setBleedMm(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5 text-sm">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                  Ukuran Kanvas (+Bleed)
                </p>
                <p className="mt-1 font-mono font-semibold tabular-nums text-[var(--v2-text-accent)]">
                  {bleed.canvasWidthCm} × {bleed.canvasHeightCm} cm
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                  Area Aman Teks
                </p>
                <p className="mt-1 font-mono font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {bleed.safeWidthCm} × {bleed.safeHeightCm} cm
                </p>
              </div>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              3. Skala Proporsional
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Lebar Asal
                <input
                  type="number"
                  min={1}
                  value={srcW}
                  onChange={(e) => setSrcW(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Tinggi Asal
                <input
                  type="number"
                  min={1}
                  value={srcH}
                  onChange={(e) => setSrcH(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Lebar Target (cm)
                <input
                  type="number"
                  min={1}
                  value={tgtW}
                  onChange={(e) => setTgtW(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="flex items-center justify-between rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
              <span className="text-xs text-[var(--v2-text-muted)]">Rasio {ratio.ratioLabel}</span>
              <span className="font-mono text-base font-semibold tabular-nums text-[var(--v2-text-accent)]">
                Tinggi Pas: {ratio.targetHeight} cm
              </span>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              4. Tinggi Huruf Jarak Baca
            </h2>
            <label className="block text-xs text-[var(--v2-text-muted)]">
              Jarak Pandang (meter)
              <input
                type="number"
                min={1}
                value={distM}
                onChange={(e) => setDistM(e.target.value)}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
              />
            </label>
            <div className="grid grid-cols-3 gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-center font-mono text-sm">
              <div>
                <p className="text-[10px] text-[var(--v2-text-faint)]">Min Isi</p>
                <p className="mt-1 font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {font.minBodyCm} cm
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[var(--v2-text-faint)]">Min Judul</p>
                <p className="mt-1 font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {font.minHeadingCm} cm
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[var(--v2-text-faint)]">Ideal</p>
                <p className="mt-1 font-semibold tabular-nums text-[var(--v2-text-accent)]">
                  {font.idealHeadingCm} cm
                </p>
              </div>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              5. Cek Kesehatan Margin
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                HPP / Modal (Rp)
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(hpp)}
                  onChange={(e) => setHpp(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Harga Jual (Rp)
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(sell)}
                  onChange={(e) => setSell(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="flex items-center justify-between rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
              <div>
                <p
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    margin.status === 'SEHAT'
                      ? 'text-[var(--v2-success-fg)]'
                      : margin.status === 'TIPIS'
                        ? 'text-[var(--v2-warning-fg)]'
                        : 'text-[var(--v2-danger-fg)]'
                  }`}
                >
                  {margin.status} · Margin {margin.marginPercent}%
                </p>
                <p className="text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                  Min ideal (35%): {rupiah(margin.recommendedMinPrice)}
                </p>
              </div>
              <p className="font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                {rupiah(margin.profit)}
              </p>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              6. Generator Nomor Dokumen
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Jenis Dokumen</span>
                <Select
                  aria-label="Jenis dokumen"
                  value={docPrefix}
                  onChange={(e) => setDocPrefix(e.target.value as DocPrefix)}
                >
                  <option value="INV">Invoice (INV)</option>
                  <option value="SPK">Surat Kerja (SPK)</option>
                  <option value="QUO">Penawaran (QUO)</option>
                </Select>
              </div>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Nomor Urut
                <input
                  type="number"
                  min={1}
                  value={docSeq}
                  onChange={(e) => setDocSeq(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4 text-center">
              <p className="font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {docNo}
              </p>
            </div>
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
