'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { calculateSheetImposition } from '../../../src/lib/imposition';
import { recommendRollMedia } from '../../../src/lib/roll-optimizer';
import { checkRgbToCmykRisk } from '../../../src/lib/color-check';

export default function AdminImposisiPage() {
  const [sheetW, setSheetW] = useState('32');
  const [sheetH, setSheetH] = useState('48');
  const [itemW, setItemW] = useState('9');
  const [itemH, setItemH] = useState('5.5');
  const [qty, setQty] = useState('200');

  const [bannerW, setBannerW] = useState('300');
  const [bannerH, setBannerH] = useState('100');
  const [bannerQty, setBannerQty] = useState('2');

  const [hex, setHex] = useState('#FF5500');

  const sheet = useMemo(
    () =>
      calculateSheetImposition({
        sheetWidthCm: Number(sheetW) || 32,
        sheetHeightCm: Number(sheetH) || 48,
        itemWidthCm: Number(itemW) || 9,
        itemHeightCm: Number(itemH) || 5.5,
        qty: Number(qty) || 1,
      }),
    [sheetW, sheetH, itemW, itemH, qty],
  );

  const roll = useMemo(
    () =>
      recommendRollMedia({
        widthCm: Number(bannerW) || 100,
        heightCm: Number(bannerH) || 100,
        qty: Number(bannerQty) || 1,
      }),
    [bannerW, bannerH, bannerQty],
  );

  const color = useMemo(() => checkRgbToCmykRisk(hex), [hex]);

  return (
    <NextAdminShell title="Imposisi & Roll">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
          Imposisi Lembar, Roll &amp; CMYK
        </h1>
        <p className="text-xs text-[var(--v2-text-muted)]">
          Optimalkan tata letak stiker/kartu nama di kertas A3+, pilih lebar roll flexi paling hemat, dan cek risiko warna CMYK.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="oc-card space-y-4 p-5">
          <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
            Imposisi Lembar (A3+ / A4)
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="text-xs text-[var(--v2-text-muted)]">
              Lebar Kertas (cm)
              <input
                type="number"
                value={sheetW}
                onChange={(e) => setSheetW(e.target.value)}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
              />
            </label>
            <label className="text-xs text-[var(--v2-text-muted)]">
              Tinggi Kertas (cm)
              <input
                type="number"
                value={sheetH}
                onChange={(e) => setSheetH(e.target.value)}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
              />
            </label>
            <label className="text-xs text-[var(--v2-text-muted)]">
              Target Qty
              <input
                type="number"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
              />
            </label>
            <label className="text-xs text-[var(--v2-text-muted)]">
              Lebar Item (cm)
              <input
                type="number"
                step="0.1"
                value={itemW}
                onChange={(e) => setItemW(e.target.value)}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
              />
            </label>
            <label className="text-xs text-[var(--v2-text-muted)]">
              Tinggi Item (cm)
              <input
                type="number"
                step="0.1"
                value={itemH}
                onChange={(e) => setItemH(e.target.value)}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
              />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3 border-t-[0.5px] border-[var(--v2-border-muted)] pt-4 font-mono text-xs">
            <div>
              <p className="text-[var(--v2-text-faint)]">Isi / Lembar</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {sheet.perSheet} pcs
              </p>
            </div>
            <div>
              <p className="text-[var(--v2-text-faint)]">Lembar Butuh</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                {sheet.sheetsNeeded} lbr
              </p>
            </div>
            <div>
              <p className="text-[var(--v2-text-faint)]">Waste</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                {sheet.wastePercent}%
              </p>
            </div>
          </div>
        </section>

        <section className="oc-card space-y-4 p-5">
          <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
            Optimasi Lebar Roll Banner
          </h2>
          <div className="grid grid-cols-3 gap-3">
            <label className="text-xs text-[var(--v2-text-muted)]">
              Lebar (cm)
              <input
                type="number"
                value={bannerW}
                onChange={(e) => setBannerW(e.target.value)}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
              />
            </label>
            <label className="text-xs text-[var(--v2-text-muted)]">
              Tinggi (cm)
              <input
                type="number"
                value={bannerH}
                onChange={(e) => setBannerH(e.target.value)}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
              />
            </label>
            <label className="text-xs text-[var(--v2-text-muted)]">
              Qty
              <input
                type="number"
                value={bannerQty}
                onChange={(e) => setBannerQty(e.target.value)}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
              />
            </label>
          </div>
          {roll ? (
            <div className="grid grid-cols-3 gap-3 border-t-[0.5px] border-[var(--v2-border-muted)] pt-4 font-mono text-xs">
              <div>
                <p className="text-[var(--v2-text-faint)]">Roll Optimal</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--v2-text-accent)]">
                  {roll.rollWidthM} m
                </p>
              </div>
              <div>
                <p className="text-[var(--v2-text-faint)]">Panjang</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {roll.linearMeters} m
                </p>
              </div>
              <div>
                <p className="text-[var(--v2-text-faint)]">Waste</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {roll.wastePercent}%
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--v2-danger-fg)]">
              Ukuran melebihi lebar roll standar (3,2 m).
            </p>
          )}
        </section>

        <section className="oc-card space-y-4 p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
            Pemeriksa Risiko Warna RGB → CMYK
          </h2>
          <div className="flex flex-wrap items-center gap-4">
            <input
              type="color"
              aria-label="Pilih warna untuk uji risiko CMYK"
              value={color?.hex ?? '#FF5500'}
              onChange={(e) => setHex(e.target.value)}
              className="h-11 w-16 cursor-pointer rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-1"
            />
            <input
              aria-label="Kode warna hex"
              value={hex}
              onChange={(e) => setHex(e.target.value)}
              className="oc-input h-10 w-32 rounded-[4px] px-3 font-mono text-sm uppercase"
            />
            {color && (
              <div className="space-y-1 text-xs">
                <p className="font-mono tabular-nums text-[var(--v2-text-base)]">
                  CMYK: C{color.cmyk.c}% M{color.cmyk.m}% Y{color.cmyk.y}% K{color.cmyk.k}% ·
                  Risiko:{' '}
                  <strong
                    className={
                      color.risk === 'HIGH'
                        ? 'text-[var(--v2-danger-fg)]'
                        : color.risk === 'MEDIUM'
                          ? 'text-[var(--v2-warning-fg)]'
                          : 'text-[var(--v2-success-fg)]'
                    }
                  >
                    {color.risk}
                  </strong>
                </p>
                <p className="text-[var(--v2-text-muted)]">{color.warning}</p>
              </div>
            )}
          </div>
        </section>
      </div>
    </NextAdminShell>
  );
}
