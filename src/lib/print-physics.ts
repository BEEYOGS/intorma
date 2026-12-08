/**
 * Fisika cetak — perhitungan fisik bahan dan tinta.
 *
 * Semua fungsi murni (tanpa DOM/React) agar bisa dipakai di halaman admin,
 * alat desainer, maupun diuji langsung dengan node:test.
 *
 * Acuan satuan:
 * - gramatur (gsm) = gram per meter persegi
 * - bulk (cm3/g) x gsm (g/m2) = ketebalan dalam mikron
 * - 1 ml tinta yang menutup 1 m2 setara film basah 1 mikron
 */

export interface PaperPreset {
  id: string;
  label: string;
  gsm: number;
  /** Faktor bulk (cm3/g); makin besar makin tebal/berongga. */
  bulk: number;
}

export const PAPER_PRESETS: readonly PaperPreset[] = [
  { id: 'hvs80', label: 'HVS 80 gsm', gsm: 80, bulk: 1.25 },
  { id: 'art150', label: 'Art Paper 150 gsm', gsm: 150, bulk: 0.95 },
  { id: 'ivory250', label: 'Ivory 250 gsm', gsm: 250, bulk: 0.98 },
  { id: 'kraft120', label: 'Kraft 120 gsm', gsm: 120, bulk: 1.55 },
  { id: 'duplex350', label: 'Duplex 350 gsm', gsm: 350, bulk: 1.05 },
] as const;

export type InkKind = 'air' | 'solvent' | 'latex' | 'uv';

export interface InkPreset {
  id: InkKind;
  label: string;
  /** Waktu kering acuan pada 20 C, 50% RH, tanpa aliran udara. */
  baseSeconds: number;
  /** Massa jenis tinta (g/ml) untuk konversi volume ke berat. */
  density: number;
}

export const INK_PRESETS: readonly InkPreset[] = [
  { id: 'air', label: 'Tinta berbasis air (inkjet)', baseSeconds: 25, density: 1.02 },
  { id: 'solvent', label: 'Tinta solvent', baseSeconds: 7, density: 0.9 },
  { id: 'latex', label: 'Tinta latex', baseSeconds: 18, density: 1.05 },
  { id: 'uv', label: 'Tinta UV (curing)', baseSeconds: 1.5, density: 1.1 },
] as const;

const GRAVITY = 9.80665;

const round = (value: number, digits = 2): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

const positive = (...values: number[]): boolean =>
  values.every((value) => Number.isFinite(value) && value > 0);

export interface PaperStackInput {
  sheets: number;
  gsm: number;
  bulk: number;
  widthMm: number;
  heightMm: number;
}

export interface PaperStackResult {
  /** Ketebalan satu lembar (mikron). */
  caliperMicron: number;
  heightMm: number;
  heightCm: number;
  sheetAreaM2: number;
  weightKg: number;
  /** Tekanan statis tumpukan pada permukaan meja (kPa). */
  pressureKPa: number;
}

/**
 * Hitung tebal tumpukan, berat, dan tekanan statis kertas.
 * Mengembalikan null untuk input yang tidak masuk akal (bukan menebak).
 */
export function paperStack(input: PaperStackInput): PaperStackResult | null {
  const sheets = Math.floor(input.sheets);
  if (!Number.isFinite(input.sheets) || sheets < 1 || sheets > 1_000_000) return null;
  if (!positive(input.gsm, input.bulk, input.widthMm, input.heightMm)) return null;
  if (input.widthMm > 10_000 || input.heightMm > 10_000) return null;

  const caliperMicron = input.gsm * input.bulk;
  const heightMm = (caliperMicron * sheets) / 1000;
  const sheetAreaM2 = (input.widthMm / 1000) * (input.heightMm / 1000);
  const weightKg = sheetAreaM2 * (input.gsm / 1000) * sheets;
  const pressureKPa = (weightKg * GRAVITY) / sheetAreaM2 / 1000;

  return {
    caliperMicron: round(caliperMicron, 1),
    heightMm: round(heightMm, 2),
    heightCm: round(heightMm / 10, 2),
    sheetAreaM2: round(sheetAreaM2, 4),
    weightKg: round(weightKg, 3),
    pressureKPa: round(pressureKPa, 2),
  };
}

export interface RollInput {
  outerDiameterMm: number;
  coreDiameterMm: number;
  /** Ketebalan bahan per lapisan (mm). */
  thicknessMm: number;
  widthMm: number;
  gsm?: number;
}

export interface RollResult {
  turns: number;
  lengthM: number;
  areaM2: number;
  /** Berat bahan; null bila gsm tidak diisi. */
  massKg: number | null;
  volumeCm3: number;
}

/**
 * Geometri gulungan: panjang bahan dari selisih luas penampang.
 * L = pi * (R^2 - r^2) / tebal, dengan R dan r jari-jari luar/dalam.
 */
export function rollGeometry(input: RollInput): RollResult | null {
  if (!positive(input.outerDiameterMm, input.coreDiameterMm, input.thicknessMm, input.widthMm)) {
    return null;
  }
  if (input.outerDiameterMm <= input.coreDiameterMm) return null;
  if (input.outerDiameterMm > 5000 || input.widthMm > 5000) return null;
  if (input.gsm !== undefined && !positive(input.gsm)) return null;

  const outerRadius = input.outerDiameterMm / 2;
  const coreRadius = input.coreDiameterMm / 2;
  const annulus = Math.PI * (outerRadius ** 2 - coreRadius ** 2);
  const lengthMm = annulus / input.thicknessMm;
  const lengthM = lengthMm / 1000;
  const areaM2 = lengthM * (input.widthMm / 1000);
  const volumeCm3 = (annulus * input.widthMm) / 1000;

  return {
    turns: Math.floor((outerRadius - coreRadius) / input.thicknessMm),
    lengthM: round(lengthM, 2),
    areaM2: round(areaM2, 3),
    massKg: input.gsm ? round(areaM2 * (input.gsm / 1000), 3) : null,
    volumeCm3: round(volumeCm3, 1),
  };
}

export interface InkInput {
  areaM2: number;
  /** Persentase cakupan tinta 0-200 (200 = double hit). */
  coveragePercent: number;
  /** Pemakaian tinta pada cakupan 100% (ml/m2). */
  mlPerM2Full?: number;
  inkKind?: InkKind;
}

export interface InkResult {
  coverageAreaM2: number;
  volumeMl: number;
  massG: number;
  /** Film basah rata-rata pada area tercetak (mikron). */
  filmMicron: number;
}

export function inkUsage(input: InkInput): InkResult | null {
  const mlPerM2Full = input.mlPerM2Full ?? 9;
  if (!positive(input.areaM2, mlPerM2Full)) return null;
  if (!Number.isFinite(input.coveragePercent) || input.coveragePercent < 0) return null;
  if (input.coveragePercent > 200 || input.areaM2 > 10_000) return null;

  const ink = INK_PRESETS.find((preset) => preset.id === (input.inkKind ?? 'air'));
  const volumeMl = input.areaM2 * (input.coveragePercent / 100) * mlPerM2Full;
  const coverageAreaM2 = input.areaM2 * (input.coveragePercent / 100);

  return {
    coverageAreaM2: round(coverageAreaM2, 3),
    volumeMl: round(volumeMl, 2),
    massG: round(volumeMl * (ink?.density ?? 1), 2),
    filmMicron: coverageAreaM2 > 0 ? round(volumeMl / coverageAreaM2, 2) : 0,
  };
}

export interface DryInput {
  tempC: number;
  humidityPercent: number;
  inkKind: InkKind;
  /** Kecepatan udara di permukaan cetakan (m/s). */
  airFlowMps?: number;
}

export interface DryResult {
  seconds: number;
  tempFactor: number;
  humidityFactor: number;
  airflowFactor: number;
}

/**
 * Perkiraan waktu kering: laju penguapan berlipat dua tiap kenaikan 10 C
 * (aturan Q10), melambat pada kelembapan tinggi, dan dipercepat aliran udara.
 * Ini heuristik operasional, bukan hasil uji laboratorium.
 */
export function dryTime(input: DryInput): DryResult | null {
  if (!Number.isFinite(input.tempC) || input.tempC < -10 || input.tempC > 70) return null;
  if (!Number.isFinite(input.humidityPercent) || input.humidityPercent < 0 || input.humidityPercent > 100) {
    return null;
  }
  const airflow = input.airFlowMps ?? 0;
  if (!Number.isFinite(airflow) || airflow < 0 || airflow > 20) return null;
  const ink = INK_PRESETS.find((preset) => preset.id === input.inkKind);
  if (!ink) return null;

  const tempFactor = 2 ** ((20 - input.tempC) / 10);
  const humidityWeight = ink.id === 'uv' ? 0 : ink.id === 'solvent' ? 0.45 : 0.9;
  const humidityFactor = 1 + (Math.max(0, input.humidityPercent - 50) / 100) * humidityWeight;
  const airflowFactor = 1 / (1 + airflow * 0.45);
  const seconds = Math.min(3600, Math.max(0.5, ink.baseSeconds * tempFactor * humidityFactor * airflowFactor));

  return {
    seconds: round(seconds, 1),
    tempFactor: round(tempFactor, 3),
    humidityFactor: round(humidityFactor, 3),
    airflowFactor: round(airflowFactor, 3),
  };
}