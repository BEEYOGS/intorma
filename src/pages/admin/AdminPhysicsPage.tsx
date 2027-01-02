import React, { useMemo, useState } from 'react';
import { Circle, Copy, Droplets, FlaskConical, Layers, Timer } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { FormField, Input, Select } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { printNote } from '../../lib/print-tools';
import {
  INK_PRESETS,
  PAPER_PRESETS,
  dryTime,
  inkUsage,
  paperStack,
  rollGeometry,
  type InkKind,
} from '../../lib/print-physics';
import { copyText, copyFailureMessage } from '../../lib/clipboard';

const numberValue = (raw: string): number => {
  const parsed = Number(String(raw).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
};

function Panel({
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
    <section className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:p-5">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-[var(--v2-border-base)] text-[var(--v2-text-muted)]">
          <Icon className="size-3.5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">{title}</h2>
          <p className="mt-0.5 text-xs text-[var(--v2-text-muted)]">{description}</p>
        </div>
      </div>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[var(--v2-border-base)] py-1.5 last:border-b-0">
      <dt className="text-xs text-[var(--v2-text-muted)]">{label}</dt>
      <dd className="font-mono text-sm text-[var(--v2-text-base)]">{value}</dd>
    </div>
  );
}

function StackDiagram({
  sheets,
  heightMm,
}: {
  sheets: number;
  heightMm: number;
}) {
  const baseY = 146;
  const visualHeight = Math.max(3, Math.min(104, heightMm * 2));
  const layers = Math.max(1, Math.min(26, Math.round(sheets)));
  return (
    <div className="overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-2">
      <svg viewBox="0 0 300 160" role="img" aria-label={`Ilustrasi tumpukan ${sheets} lembar setinggi ${heightMm} milimeter`} className="h-36 w-full">
        <line x1="24" y1={baseY + 1} x2="276" y2={baseY + 1} stroke="currentColor" strokeOpacity="0.25" />
        <rect
          x="46"
          y={baseY - visualHeight}
          width="208"
          height={visualHeight}
          rx="1.5"
          fill="currentColor"
          fillOpacity="0.05"
          stroke="currentColor"
          strokeOpacity="0.4"
        />
        {Array.from({ length: layers - 1 }, (_, index) => {
          const y = baseY - visualHeight + ((index + 1) * visualHeight) / layers;
          return (
            <line
              key={index}
              x1="46"
              x2="254"
              y1={y}
              y2={y}
              stroke="currentColor"
              strokeOpacity={index % 4 === 0 ? 0.28 : 0.12}
            />
          );
        })}
      </svg>
    </div>
  );
}

function RollDiagram({
  outerDiameterMm,
  coreDiameterMm,
  turns,
}: {
  outerDiameterMm: number;
  coreDiameterMm: number;
  turns: number;
}) {
  const size = 180;
  const center = size / 2;
  const outerRadius = 72;
  const coreRadius = Math.max(4, outerRadius * (coreDiameterMm / outerDiameterMm));
  const spiral = useMemo(() => {
    const steps = 360;
    const visualTurns = Math.max(2, Math.min(14, turns || 2));
    const points: string[] = [];
    for (let index = 0; index <= steps; index += 1) {
      const progress = index / steps;
      const radius = coreRadius + (outerRadius - coreRadius) * progress;
      const angle = progress * visualTurns * Math.PI * 2 - Math.PI / 2;
      const x = center + radius * Math.cos(angle);
      const y = center + radius * Math.sin(angle);
      points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return `M${points.join('L')}`;
  }, [center, coreRadius, outerRadius, turns]);

  return (
    <div className="overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3">
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Potongan melintang gulungan bahan" className="mx-auto h-40 w-auto">
        <circle cx={center} cy={center} r={outerRadius} fill="currentColor" fillOpacity="0.04" stroke="currentColor" strokeOpacity="0.35" />
        <path d={spiral} fill="none" stroke="currentColor" strokeOpacity="0.28" strokeWidth="0.9" />
        <circle cx={center} cy={center} r={coreRadius} fill="var(--v2-bg-layer-02)" stroke="currentColor" strokeOpacity="0.45" />
      </svg>
      <p className="mt-1 text-center text-[11px] text-[var(--v2-text-muted)]">Ilustrasi skematis, bukan skala.</p>
    </div>
  );
}

export function AdminPhysicsPage() {
  const { showToast } = useToast();
  const copy = async (text: string) => {
    const result = await copyText(text);
    if (result.ok) {
      showToast('Ringkasan fisika disalin.', 'success');
    } else {
      showToast(copyFailureMessage('ringkasan fisika', result), 'error');
    }
  };

  // Tumpukan kertas
  const [sheets, setSheets] = useState('500');
  const [gsm, setGsm] = useState('80');
  const [bulk, setBulk] = useState('1.25');
  const [paperWidth, setPaperWidth] = useState('210');
  const [paperHeight, setPaperHeight] = useState('297');
  const stack = useMemo(
    () =>
      paperStack({
        sheets: numberValue(sheets),
        gsm: numberValue(gsm),
        bulk: numberValue(bulk),
        widthMm: numberValue(paperWidth),
        heightMm: numberValue(paperHeight),
      }),
    [sheets, gsm, bulk, paperWidth, paperHeight],
  );
  const matchedPreset = PAPER_PRESETS.find(
    (preset) => preset.gsm === numberValue(gsm) && preset.bulk === numberValue(bulk),
  );
  const stackNote = stack
    ? printNote({
        title: 'Ringkasan tumpukan kertas',
        lines: [
          ['Jumlah', `${sheets} lembar ${paperWidth} x ${paperHeight} mm`],
          ['Kaliber', `${stack.caliperMicron} mikron`],
          ['Tinggi', `${stack.heightMm} mm (${stack.heightCm} cm)`],
          ['Berat', `${stack.weightKg} kg`],
          ['Tekanan', `${stack.pressureKPa} kPa`],
        ],
      })
    : '';

  // Gulungan
  const [rollOuter, setRollOuter] = useState('200');
  const [rollCore, setRollCore] = useState('76');
  const [rollThickness, setRollThickness] = useState('0.1');
  const [rollWidth, setRollWidth] = useState('1000');
  const [rollGsm, setRollGsm] = useState('80');
  const roll = useMemo(
    () =>
      rollGeometry({
        outerDiameterMm: numberValue(rollOuter),
        coreDiameterMm: numberValue(rollCore),
        thicknessMm: numberValue(rollThickness),
        widthMm: numberValue(rollWidth),
        gsm: numberValue(rollGsm) || undefined,
      }),
    [rollOuter, rollCore, rollThickness, rollWidth, rollGsm],
  );
  const rollNote = roll
    ? printNote({
        title: 'Ringkasan gulungan',
        lines: [
          ['Diameter', `${rollOuter} mm luar / ${rollCore} mm inti`],
          ['Tebal bahan', `${rollThickness} mm`],
          ['Panjang', `${roll.lengthM} m`],
          ['Luas', `${roll.areaM2} m2`],
          ['Berat', roll.massKg === null ? '-' : `${roll.massKg} kg`],
          ['Putaran', `${roll.turns} lapis`],
        ],
      })
    : '';

  // Tinta
  const [inkArea, setInkArea] = useState('2');
  const [inkCoverage, setInkCoverage] = useState('35');
  const [inkPerM2, setInkPerM2] = useState('9');
  const [inkKind, setInkKind] = useState<InkKind>('air');
  const ink = useMemo(
    () =>
      inkUsage({
        areaM2: numberValue(inkArea),
        coveragePercent: numberValue(inkCoverage),
        mlPerM2Full: numberValue(inkPerM2),
        inkKind,
      }),
    [inkArea, inkCoverage, inkPerM2, inkKind],
  );
  const inkNote = ink
    ? printNote({
        title: 'Ringkasan kebutuhan tinta',
        lines: [
          ['Area cetak', `${inkArea} m2`],
          ['Cakupan', `${inkCoverage}%`],
          ['Volume', `${ink.volumeMl} ml`],
          ['Berat', `${ink.massG} g`],
          ['Film basah', `${ink.filmMicron} mikron`],
        ],
      })
    : '';

  // Pengeringan
  const [dryTemp, setDryTemp] = useState('24');
  const [dryHumidity, setDryHumidity] = useState('60');
  const [dryAirflow, setDryAirflow] = useState('0.5');
  const [dryInk, setDryInk] = useState<InkKind>('air');
  const drying = useMemo(
    () =>
      dryTime({
        tempC: numberValue(dryTemp),
        humidityPercent: numberValue(dryHumidity),
        airFlowMps: numberValue(dryAirflow),
        inkKind: dryInk,
      }),
    [dryTemp, dryHumidity, dryAirflow, dryInk],
  );
  const dryingLabel = drying
    ? drying.seconds >= 60
      ? `${(drying.seconds / 60).toFixed(1)} menit`
      : `${drying.seconds} detik`
    : '-';
  const dryingNote = drying
    ? printNote({
        title: 'Ringkasan waktu kering',
        lines: [
          ['Tinta', INK_PRESETS.find((preset) => preset.id === dryInk)?.label ?? dryInk],
          ['Suhu', `${dryTemp} C / RH ${dryHumidity}%`],
          ['Aliran udara', `${dryAirflow} m/s`],
          ['Perkiraan', dryingLabel],
          ['Faktor suhu', `${drying.tempFactor}x`],
        ],
      })
    : '';

  return (
    <AdminShell active="physics" title="Lab Fisika Cetak">
      <div className="mx-auto w-full max-w-5xl space-y-4">
        <div className="flex items-start gap-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-3.5">
          <FlaskConical aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--v2-text-muted)]" />
          <p className="text-xs text-[var(--v2-text-muted)]">
            Model fisik untuk mengecek bahan dan tinta sebelum produksi: kaliber kertas,
            geometri gulungan, volume tinta, dan perkiraan waktu kering. Semua dihitung
            lokal di browser; angka adalah estimasi, verifikasi hasil akhir dengan operator.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel
            icon={Layers}
            title="Tumpukan kertas"
            description="Kaliber dari gramatur x bulk, lalu tinggi, berat, dan tekanan statis."
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <FormField id="phys-preset" label="Preset bahan">
                <Select
                  id="phys-preset"
                  value={matchedPreset?.id ?? 'custom'}
                  onChange={(event) => {
                    const preset = PAPER_PRESETS.find((item) => item.id === event.target.value);
                    if (!preset) return;
                    setGsm(String(preset.gsm));
                    setBulk(String(preset.bulk));
                  }}
                >
                  {PAPER_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>{preset.label}</option>
                  ))}
                  <option value="custom">Kustom</option>
                </Select>
              </FormField>
              <FormField id="phys-sheets" label="Jumlah lembar">
                <Input id="phys-sheets" inputMode="numeric" value={sheets} onChange={(event) => setSheets(event.target.value)} />
              </FormField>
              <FormField id="phys-gsm" label="Gramatur (gsm)">
                <Input id="phys-gsm" inputMode="decimal" value={gsm} onChange={(event) => setGsm(event.target.value)} />
              </FormField>
              <FormField id="phys-bulk" label="Bulk (cm3/g)">
                <Input id="phys-bulk" inputMode="decimal" value={bulk} onChange={(event) => setBulk(event.target.value)} />
              </FormField>
              <FormField id="phys-width" label="Lebar (mm)">
                <Input id="phys-width" inputMode="decimal" value={paperWidth} onChange={(event) => setPaperWidth(event.target.value)} />
              </FormField>
              <FormField id="phys-height" label="Tinggi (mm)">
                <Input id="phys-height" inputMode="decimal" value={paperHeight} onChange={(event) => setPaperHeight(event.target.value)} />
              </FormField>
            </div>
            {stack ? (
              <>
                <StackDiagram sheets={numberValue(sheets)} heightMm={stack.heightMm} />
                <dl className="rounded-md border border-[var(--v2-border-base)] px-3">
                  <Row label="Kaliber per lembar" value={`${stack.caliperMicron} mikron`} />
                  <Row label="Tinggi tumpukan" value={`${stack.heightMm} mm / ${stack.heightCm} cm`} />
                  <Row label="Berat total" value={`${stack.weightKg} kg`} />
                  <Row label="Tekanan statis" value={`${stack.pressureKPa} kPa`} />
                </dl>
                <Button variant="secondary" size="sm" onClick={() => copy(stackNote)}>
                  <Copy className="size-3.5" /> Salin ringkasan
                </Button>
              </>
            ) : (
              <p className="text-xs text-[var(--v2-danger-fg)]">
                Isi jumlah lembar, gramatur, bulk, dan ukuran lebih dari 0.
              </p>
            )}
          </Panel>

          <Panel
            icon={Circle}
            title="Geometri gulungan"
            description="Panjang bahan dari selisih luas penampang gulungan dan inti."
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <FormField id="phys-roll-outer" label="Diameter luar (mm)">
                <Input id="phys-roll-outer" inputMode="decimal" value={rollOuter} onChange={(event) => setRollOuter(event.target.value)} />
              </FormField>
              <FormField id="phys-roll-core" label="Diameter inti (mm)">
                <Input id="phys-roll-core" inputMode="decimal" value={rollCore} onChange={(event) => setRollCore(event.target.value)} />
              </FormField>
              <FormField id="phys-roll-thick" label="Tebal bahan (mm)">
                <Input id="phys-roll-thick" inputMode="decimal" value={rollThickness} onChange={(event) => setRollThickness(event.target.value)} />
              </FormField>
              <FormField id="phys-roll-width" label="Lebar bahan (mm)">
                <Input id="phys-roll-width" inputMode="decimal" value={rollWidth} onChange={(event) => setRollWidth(event.target.value)} />
              </FormField>
              <FormField id="phys-roll-gsm" label="Gramatur (gsm)">
                <Input id="phys-roll-gsm" inputMode="decimal" value={rollGsm} onChange={(event) => setRollGsm(event.target.value)} />
              </FormField>
            </div>
            {roll ? (
              <>
                <RollDiagram
                  outerDiameterMm={numberValue(rollOuter)}
                  coreDiameterMm={numberValue(rollCore)}
                  turns={roll.turns}
                />
                <dl className="rounded-md border border-[var(--v2-border-base)] px-3">
                  <Row label="Panjang bahan" value={`${roll.lengthM} m`} />
                  <Row label="Luas bahan" value={`${roll.areaM2} m²`} />
                  <Row label="Berat" value={roll.massKg === null ? '-' : `${roll.massKg} kg`} />
                  <Row label="Putaran" value={`${roll.turns} lapis`} />
                  <Row label="Volume gulungan" value={`${roll.volumeCm3} cm³`} />
                </dl>
                <Button variant="secondary" size="sm" onClick={() => copy(rollNote)}>
                  <Copy className="size-3.5" /> Salin ringkasan
                </Button>
              </>
            ) : (
              <p className="text-xs text-[var(--v2-danger-fg)]">
                Diameter luar harus lebih besar dari inti; tebal dan lebar lebih dari 0.
              </p>
            )}
          </Panel>

          <Panel
            icon={Droplets}
            title="Kebutuhan tinta"
            description="Volume tinta dari luas cetak dan cakupan; 1 ml/m² setara film 1 mikron."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="phys-ink-area" label="Luas cetak (m²)">
                <Input id="phys-ink-area" inputMode="decimal" value={inkArea} onChange={(event) => setInkArea(event.target.value)} />
              </FormField>
              <FormField id="phys-ink-coverage" label="Cakupan tinta (%)">
                <Input id="phys-ink-coverage" inputMode="decimal" value={inkCoverage} onChange={(event) => setInkCoverage(event.target.value)} />
              </FormField>
              <FormField id="phys-ink-per-m2" label="Pemakaian 100% (ml/m²)">
                <Input id="phys-ink-per-m2" inputMode="decimal" value={inkPerM2} onChange={(event) => setInkPerM2(event.target.value)} />
              </FormField>
              <FormField id="phys-ink-kind" label="Jenis tinta">
                <Select id="phys-ink-kind" value={inkKind} onChange={(event) => setInkKind(event.target.value as InkKind)}>
                  {INK_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>{preset.label}</option>
                  ))}
                </Select>
              </FormField>
            </div>
            {ink ? (
              <>
                <div className="space-y-1.5">
                  <div className="h-2 overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-03)]">
                    <div
                      className="h-full rounded-[2px] bg-[var(--v2-text-base)] transition-[width] duration-200"
                      style={{ width: `${Math.min(100, numberValue(inkCoverage))}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[var(--v2-text-muted)]">{numberValue(inkCoverage)}% area tercetak = {ink.coverageAreaM2} m²</p>
                </div>
                <dl className="rounded-md border border-[var(--v2-border-base)] px-3">
                  <Row label="Volume tinta" value={`${ink.volumeMl} ml`} />
                  <Row label="Berat tinta" value={`${ink.massG} g`} />
                  <Row label="Film basah" value={`${ink.filmMicron} mikron`} />
                </dl>
                <Button variant="secondary" size="sm" onClick={() => copy(inkNote)}>
                  <Copy className="size-3.5" /> Salin ringkasan
                </Button>
              </>
            ) : (
              <p className="text-xs text-[var(--v2-danger-fg)]">
                Luas dan pemakaian acuan harus lebih dari 0; cakupan 0-200%.
              </p>
            )}
          </Panel>

          <Panel
            icon={Timer}
            title="Waktu kering"
            description="Aturan Q10: tiap +10 C reaksi berlipat dua; kelembapan dan aliran udara ikut dihitung."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="phys-dry-temp" label="Suhu (C)">
                <Input id="phys-dry-temp" inputMode="decimal" value={dryTemp} onChange={(event) => setDryTemp(event.target.value)} />
              </FormField>
              <FormField id="phys-dry-rh" label="Kelembapan (%RH)">
                <Input id="phys-dry-rh" inputMode="decimal" value={dryHumidity} onChange={(event) => setDryHumidity(event.target.value)} />
              </FormField>
              <FormField id="phys-dry-air" label="Aliran udara (m/s)">
                <Input id="phys-dry-air" inputMode="decimal" value={dryAirflow} onChange={(event) => setDryAirflow(event.target.value)} />
              </FormField>
              <FormField id="phys-dry-kind" label="Jenis tinta">
                <Select id="phys-dry-kind" value={dryInk} onChange={(event) => setDryInk(event.target.value as InkKind)}>
                  {INK_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>{preset.label}</option>
                  ))}
                </Select>
              </FormField>
            </div>
            {drying ? (
              <>
                <div className="flex items-center justify-between rounded-md border border-[var(--v2-border-base)] px-3 py-2.5">
                  <span className="text-xs text-[var(--v2-text-muted)]">Perkiraan kering</span>
                  <span className="font-mono text-lg font-semibold text-[var(--v2-text-base)]">{dryingLabel}</span>
                </div>
                <dl className="rounded-md border border-[var(--v2-border-base)] px-3">
                  <Row label="Faktor suhu" value={`${drying.tempFactor}x`} />
                  <Row label="Faktor kelembapan" value={`${drying.humidityFactor}x`} />
                  <Row label="Faktor aliran udara" value={`${drying.airflowFactor}x`} />
                </dl>
                <p className="text-[11px] text-[var(--v2-text-muted)]">
                  Heuristik operasional untuk penjadwalan, bukan hasil uji laboratorium.
                </p>
                <Button variant="secondary" size="sm" onClick={() => copy(dryingNote)}>
                  <Copy className="size-3.5" /> Salin ringkasan
                </Button>
              </>
            ) : (
              <p className="text-xs text-[var(--v2-danger-fg)]">
                Suhu -10 sampai 70 C, kelembapan 0-100%, aliran udara 0-20 m/s.
              </p>
            )}
          </Panel>
        </div>
      </div>
    </AdminShell>
  );
}
