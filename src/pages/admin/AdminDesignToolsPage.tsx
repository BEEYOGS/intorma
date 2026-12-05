import React, { useMemo, useState } from 'react';
import { Copy, Eye, Grip, LayoutGrid, Ruler, ShieldCheck } from 'lucide-react';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { FormField, Input, Select } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import {
  LENGTH_UNITS,
  convertLength,
  eyeletPlan,
  imposeSheet,
  printNote,
  viewingRecommendation,
  type LengthUnit,
} from '../../lib/print-tools';

const numberValue = (raw: string): number => {
  const parsed = Number(String(raw).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
};

function ToolCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 sm:p-5">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-secondary)]">
          <Icon className="size-3.5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">{description}</p>
        </div>
      </div>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function ResultRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[var(--border)] py-1.5 last:border-b-0">
      <dt className="text-xs text-[var(--text-muted)]">{label}</dt>
      <dd className="font-mono text-sm text-[var(--text-primary)]">{value}</dd>
    </div>
  );
}

function useCopy() {
  const { showToast } = useToast();
  return async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Ringkasan disalin ke clipboard.', 'success');
    } catch {
      showToast('Browser menolak akses clipboard. Salin manual dari kotak ringkasan.', 'error');
    }
  };
}

export function AdminDesignToolsPage() {
  const copy = useCopy();

  // 1. Konversi satuan & luas
  const [lengthValue, setLengthValue] = useState('300');
  const [lengthUnit, setLengthUnit] = useState<LengthUnit>('cm');
  const [heightValue, setHeightValue] = useState('100');
  const conversion = useMemo(() => {
    const heightMm = numberValue(heightValue) > 0
      ? (numberValue(heightValue) * (LENGTH_UNITS.find((unit) => unit.value === lengthUnit)?.toMm ?? 1))
      : null;
    return convertLength(numberValue(lengthValue), lengthUnit, heightMm);
  }, [lengthValue, lengthUnit, heightValue]);

  // 2. Mata ayam
  const [bannerWidth, setBannerWidth] = useState('300');
  const [bannerHeight, setBannerHeight] = useState('100');
  const [eyeletSpacing, setEyeletSpacing] = useState('50');
  const plan = useMemo(
    () => eyeletPlan(numberValue(bannerWidth), numberValue(bannerHeight), numberValue(eyeletSpacing)),
    [bannerWidth, bannerHeight, eyeletSpacing],
  );

  // 3. Imposition / N-up
  const [sheetWidth, setSheetWidth] = useState('320');
  const [sheetHeight, setSheetHeight] = useState('480');
  const [itemWidth, setItemWidth] = useState('90');
  const [itemHeight, setItemHeight] = useState('55');
  const [gapMm, setGapMm] = useState('0');
  const [marginMm, setMarginMm] = useState('0');
  const imposition = useMemo(
    () =>
      imposeSheet({
        sheetWidthMm: numberValue(sheetWidth),
        sheetHeightMm: numberValue(sheetHeight),
        itemWidthMm: numberValue(itemWidth),
        itemHeightMm: numberValue(itemHeight),
        gapMm: numberValue(gapMm),
        marginMm: numberValue(marginMm),
      }),
    [sheetWidth, sheetHeight, itemWidth, itemHeight, gapMm, marginMm],
  );

  // 4. Jarak baca & DPI
  const [distanceM, setDistanceM] = useState('1');
  const viewing = useMemo(() => viewingRecommendation(numberValue(distanceM)), [distanceM]);

  const conversionNote = conversion
    ? printNote({
        title: 'Ringkasan ukuran cetak',
        lines: [
          ['Ukuran', `${lengthValue} ${lengthUnit} x ${heightValue} ${lengthUnit}`],
          ['Sentimeter', `${conversion.cm} cm`],
          ['Luas', conversion.areaM2 ? `${conversion.areaM2} m2` : '-'],
          ['Piksel 300 DPI', `${conversion.pixels[300]} px`],
        ],
      })
    : '';

  const eyeletNote = plan.count
    ? printNote({
        title: 'Ringkasan mata ayam',
        lines: [
          ['Ukuran', `${bannerWidth} x ${bannerHeight} cm`],
          ['Jarak', `${plan.spacingCm} cm`],
          ['Jumlah', `${plan.count} titik`],
          ['Keliling', `${plan.perimeterM} m`],
        ],
      })
    : '';

  const imposeNote = imposition.best
    ? printNote({
        title: 'Ringkasan imposition',
        lines: [
          ['Bahan', `${sheetWidth} x ${sheetHeight} mm`],
          ['Desain', `${itemWidth} x ${itemHeight} mm`],
          ['Muatan', `${imposition.best.count} pcs`],
          ['Grid', `${imposition.best.columns} kolom x ${imposition.best.rows} baris`],
          ['Waste', `${imposition.best.wastePercent}%`],
        ],
      })
    : '';

  const viewingNote = viewing.dpi
    ? printNote({
        title: 'Ringkasan jarak baca',
        lines: [
          ['Jarak', `${viewing.distanceM} m`],
          ['DPI minimum', `${viewing.dpi} dpi`],
          ['Huruf minimum', `${viewing.minTextMm} mm (${viewing.minTextPt} pt)`],
        ],
      })
    : '';

  return (
    <AdminShell active="tools" title="Studio Desain">
      <div className="mx-auto w-full max-w-5xl space-y-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <p className="text-xs text-[var(--text-secondary)]">
            Semua perhitungan berjalan di browser ini — tidak ada data pelanggan yang
            dikirim ke server. Salin ringkasan hasil ke catatan SPK atau WhatsApp tim produksi.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <ToolCard
            icon={Ruler}
            title="Konversi satuan & luas"
            description="mm, cm, meter, inci, piksel 72/150/300 DPI, dan luas m²."
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <FormField id="tool-length" label="Nilai">
                <Input
                  id="tool-length"
                  inputMode="decimal"
                  value={lengthValue}
                  onChange={(event) => setLengthValue(event.target.value)}
                />
              </FormField>
              <FormField id="tool-unit" label="Satuan">
                <Select
                  id="tool-unit"
                  value={lengthUnit}
                  onChange={(event) => setLengthUnit(event.target.value as LengthUnit)}
                >
                  {LENGTH_UNITS.map((unit) => (
                    <option key={unit.value} value={unit.value}>{unit.label}</option>
                  ))}
                </Select>
              </FormField>
              <FormField id="tool-height" label="Tinggi (opsional)">
                <Input
                  id="tool-height"
                  inputMode="decimal"
                  value={heightValue}
                  onChange={(event) => setHeightValue(event.target.value)}
                />
              </FormField>
            </div>
            {conversion ? (
              <>
                <dl className="rounded-md border border-[var(--border)] px-3">
                  <ResultRow label="Milimeter" value={`${conversion.mm} mm`} />
                  <ResultRow label="Sentimeter" value={`${conversion.cm} cm`} />
                  <ResultRow label="Meter" value={`${conversion.m} m`} />
                  <ResultRow label="Inci" value={`${conversion.inch} in`} />
                  <ResultRow label="Luas" value={conversion.areaM2 ? `${conversion.areaM2} m²` : 'isi tinggi'} />
                  <ResultRow label="72 DPI" value={`${conversion.pixels[72]} px`} />
                  <ResultRow label="150 DPI" value={`${conversion.pixels[150]} px`} />
                  <ResultRow label="300 DPI" value={`${conversion.pixels[300]} px`} />
                </dl>
                <Button variant="secondary" size="sm" onClick={() => copy(conversionNote)}>
                  <Copy className="size-3.5" /> Salin ringkasan
                </Button>
              </>
            ) : (
              <p className="text-xs text-red-600 dark:text-red-400">
                Isi nilai lebih dari 0 (maksimal 100 meter).
              </p>
            )}
          </ToolCard>

          <ToolCard
            icon={Grip}
            title="Kalkulator mata ayam"
            description="Titik sepanjang keliling banner; sisi terpendek minimal 20 cm."
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <FormField id="tool-banner-w" label="Lebar (cm)">
                <Input id="tool-banner-w" inputMode="decimal" value={bannerWidth} onChange={(event) => setBannerWidth(event.target.value)} />
              </FormField>
              <FormField id="tool-banner-h" label="Tinggi (cm)">
                <Input id="tool-banner-h" inputMode="decimal" value={bannerHeight} onChange={(event) => setBannerHeight(event.target.value)} />
              </FormField>
              <FormField id="tool-eyelet-gap" label="Jarak (cm)">
                <Input id="tool-eyelet-gap" inputMode="decimal" value={eyeletSpacing} onChange={(event) => setEyeletSpacing(event.target.value)} />
              </FormField>
            </div>
            {plan.error ? (
              <p className="text-xs text-red-600 dark:text-red-400">{plan.error}</p>
            ) : (
              <>
                <div className="overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                  <svg
                    viewBox={`-6 -6 ${numberValue(bannerWidth) + 12} ${numberValue(bannerHeight) + 12}`}
                    role="img"
                    aria-label={`Diagram mata ayam: ${plan.count} titik`}
                    className="h-40 w-full"
                  >
                    <rect
                      x={0}
                      y={0}
                      width={numberValue(bannerWidth)}
                      height={numberValue(bannerHeight)}
                      fill="none"
                      stroke="currentColor"
                      strokeOpacity={0.35}
                      strokeWidth={1}
                    />
                    {plan.points.map((point, index) => (
                      <circle
                        key={`${point.edge}-${index}`}
                        cx={point.x}
                        cy={point.y}
                        r={Math.max(numberValue(bannerWidth), numberValue(bannerHeight)) * 0.012}
                        className="fill-emerald-500"
                      />
                    ))}
                  </svg>
                </div>
                <dl className="rounded-md border border-[var(--border)] px-3">
                  <ResultRow label="Total titik" value={`${plan.count} mata ayam`} />
                  <ResultRow label="Per sisi" value={`atas ${plan.perEdge.top} · bawah ${plan.perEdge.bottom} · kiri ${plan.perEdge.left} · kanan ${plan.perEdge.right}`} />
                  <ResultRow label="Keliling" value={`${plan.perimeterM} m`} />
                  <ResultRow label="Jarak dipakai" value={`${plan.spacingCm} cm`} />
                </dl>
                {plan.warning && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">{plan.warning}</p>
                )}
                <Button variant="secondary" size="sm" onClick={() => copy(eyeletNote)}>
                  <Copy className="size-3.5" /> Salin ringkasan
                </Button>
              </>
            )}
          </ToolCard>

          <ToolCard
            icon={LayoutGrid}
            title="Imposition / N-up"
            description="Berapa desain muat dalam satu lembar atau roll, beserta waste-nya."
          >
            <div className="grid gap-3 sm:grid-cols-4">
              <FormField id="tool-sheet-w" label="Bahan (mm)">
                <Input id="tool-sheet-w" inputMode="decimal" value={sheetWidth} onChange={(event) => setSheetWidth(event.target.value)} />
              </FormField>
              <FormField id="tool-sheet-h" label="Tinggi bahan">
                <Input id="tool-sheet-h" inputMode="decimal" value={sheetHeight} onChange={(event) => setSheetHeight(event.target.value)} />
              </FormField>
              <FormField id="tool-item-w" label="Desain (mm)">
                <Input id="tool-item-w" inputMode="decimal" value={itemWidth} onChange={(event) => setItemWidth(event.target.value)} />
              </FormField>
              <FormField id="tool-item-h" label="Tinggi desain">
                <Input id="tool-item-h" inputMode="decimal" value={itemHeight} onChange={(event) => setItemHeight(event.target.value)} />
              </FormField>
              <FormField id="tool-gap" label="Gap (mm)">
                <Input id="tool-gap" inputMode="decimal" value={gapMm} onChange={(event) => setGapMm(event.target.value)} />
              </FormField>
              <FormField id="tool-margin" label="Margin (mm)">
                <Input id="tool-margin" inputMode="decimal" value={marginMm} onChange={(event) => setMarginMm(event.target.value)} />
              </FormField>
            </div>
            {imposition.error || !imposition.best ? (
              <p className="text-xs text-red-600 dark:text-red-400">
                {imposition.error ?? 'Tidak ada kombinasi yang muat.'}
              </p>
            ) : (
              <>
                <dl className="rounded-md border border-[var(--border)] px-3">
                  <ResultRow label="Paling banyak" value={`${imposition.best.count} pcs`} />
                  <ResultRow
                    label="Susunan"
                    value={`${imposition.best.columns} x ${imposition.best.rows} (${imposition.best.orientation === 'rotated' ? 'diputar 90°' : 'normal'})`}
                  />
                  <ResultRow label="Waste bahan" value={`${imposition.best.wastePercent}%`} />
                  <ResultRow label="Luas bahan" value={`${imposition.sheetAreaM2} m²`} />
                  {imposition.alternative && (
                    <ResultRow
                      label="Alternatif"
                      value={`${imposition.alternative.count} pcs (${imposition.alternative.orientation === 'rotated' ? 'diputar' : 'normal'})`}
                    />
                  )}
                </dl>
                <Button variant="secondary" size="sm" onClick={() => copy(imposeNote)}>
                  <Copy className="size-3.5" /> Salin ringkasan
                </Button>
              </>
            )}
          </ToolCard>

          <ToolCard
            icon={Eye}
            title="Jarak baca & DPI"
            description="Rekomendasi resolusi dan ukuran huruf minimum menurut jarak pembaca."
          >
            <FormField id="tool-distance" label="Jarak baca (meter)">
              <Input id="tool-distance" inputMode="decimal" value={distanceM} onChange={(event) => setDistanceM(event.target.value)} />
            </FormField>
            {viewing.error ? (
              <p className="text-xs text-red-600 dark:text-red-400">{viewing.error}</p>
            ) : (
              <>
                <dl className="rounded-md border border-[var(--border)] px-3">
                  <ResultRow label="DPI minimum" value={`${viewing.dpi} dpi`} />
                  <ResultRow label="Huruf minimum" value={`${viewing.minTextMm} mm / ${viewing.minTextPt} pt`} />
                  <ResultRow label="Media acuan" value={viewing.mediaHint} />
                </dl>
                <p className="text-xs text-[var(--text-muted)]">
                  Acuan: 300 DPI nyaman pada 25 cm, tinggi huruf ±1 inci per 10 kaki jarak baca.
                </p>
                <Button variant="secondary" size="sm" onClick={() => copy(viewingNote)}>
                  <Copy className="size-3.5" /> Salin ringkasan
                </Button>
              </>
            )}
          </ToolCard>
        </div>
      </div>
    </AdminShell>
  );
}
