/** Alat desain murni yang berjalan di browser; tidak menyentuh data pelanggan. */

export type PreflightStatus = 'ok' | 'warn' | 'bad';

export interface PreflightInput {
  widthCm: number;
  heightCm: number;
  pxWidth: number;
  pxHeight: number;
  targetDpi: number;
  bleedMm: number;
}

export interface PreflightResult {
  status: PreflightStatus;
  effectiveDpi: number;
  requiredWidthPx: number;
  requiredHeightPx: number;
  bleedWidthPx: number;
  bleedHeightPx: number;
  safeAreaMm: number;
  messages: string[];
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function preflightCheck(input: PreflightInput): PreflightResult | null {
  const { widthCm, heightCm, pxWidth, pxHeight, targetDpi, bleedMm } = input;
  if (
    !Number.isFinite(widthCm) ||
    !Number.isFinite(heightCm) ||
    !Number.isFinite(pxWidth) ||
    !Number.isFinite(pxHeight) ||
    widthCm <= 0 ||
    heightCm <= 0 ||
    pxWidth <= 0 ||
    pxHeight <= 0
  ) {
    return null;
  }
  const dpi = targetDpi > 0 ? targetDpi : 300;
  const effectiveDpi = Math.min(pxWidth / (widthCm / 2.54), pxHeight / (heightCm / 2.54));
  const requiredWidthPx = Math.ceil((widthCm / 2.54) * dpi);
  const requiredHeightPx = Math.ceil((heightCm / 2.54) * dpi);
  const bleed = Math.max(0, bleedMm) / 10;
  const bleedWidthPx = Math.ceil(((widthCm + bleed * 2) / 2.54) * dpi);
  const bleedHeightPx = Math.ceil(((heightCm + bleed * 2) / 2.54) * dpi);
  const messages: string[] = [];
  let status: PreflightStatus = 'ok';

  if (effectiveDpi < dpi * 0.75) {
    status = 'bad';
    messages.push('Resolusi jauh di bawah target. Perkecil ukuran cetak atau minta file ulang.');
  } else if (effectiveDpi < dpi) {
    status = 'warn';
    messages.push('Resolusi di bawah target. Masih bisa dicetak, tetapi detail halus berisiko.');
  }
  if (bleedMm < 3) {
    if (status === 'ok') status = 'warn';
    messages.push('Bleed di bawah 3 mm. Tambahkan 3–5 mm agar potongan tidak putih.');
  }
  if (Math.max(widthCm, heightCm) > 300 && effectiveDpi < 150) {
    status = 'bad';
    messages.push('Cetak besar dengan resolusi rendah akan terlihat pecah dari jarak dekat.');
  }
  if (messages.length === 0) messages.push('Aman: resolusi dan bleed memenuhi target produksi.');

  return {
    status,
    effectiveDpi: round(effectiveDpi),
    requiredWidthPx,
    requiredHeightPx,
    bleedWidthPx,
    bleedHeightPx,
    safeAreaMm: Math.max(5, round(Math.min(widthCm, heightCm) * 0.04)),
    messages,
  };
}

export interface FileNameInput {
  orderCode: string;
  customer: string;
  item: string;
  version: string;
  extension: string;
}

export function buildFileName(input: FileNameInput): string {
  const clean = (value: string) =>
    value
      .normalize('NFKD')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toUpperCase()
      .slice(0, 40);
  const version = input.version.trim().replace(/[^0-9]/g, '') || '1';
  const ext = input.extension.trim().replace(/^\.+/, '').toLowerCase() || 'pdf';
  const parts = [
    clean(input.orderCode) || 'ORDER',
    clean(input.customer) || 'CUSTOMER',
    clean(input.item) || 'ITEM',
    'V' + version,
  ];
  return parts.join('_') + '.' + ext;
}

export interface LabelInput {
  spkNo: string;
  orderCode: string;
  customer: string;
  item: string;
  size: string;
  quantity: string;
  deadline: string;
  designer: string;
  note: string;
}

export function productionLabel(input: LabelInput): string {
  return [
    'IN.TORMA — LABEL PRODUKSI',
    'SPK      : ' + (input.spkNo || '-'),
    'Pesanan  : ' + (input.orderCode || '-'),
    'Pelanggan: ' + (input.customer || '-'),
    'Item     : ' + (input.item || '-'),
    'Ukuran   : ' + (input.size || '-'),
    'Qty      : ' + (input.quantity || '-'),
    'Deadline : ' + (input.deadline || '-'),
    'Desainer : ' + (input.designer || '-'),
    'Catatan  : ' + (input.note || '-'),
  ].join('\n');
}

function channel(value: number): number {
  const normalized = value / 255;
  return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const raw = hex.trim().replace(/^#/, '');
  const full = raw.length === 3 ? raw.split('').map((char) => char + char).join('') : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

export function contrastRatio(foreground: string, background: string): number | null {
  const fg = hexToRgb(foreground);
  const bg = hexToRgb(background);
  if (!fg || !bg) return null;
  const luminance = (color: { r: number; g: number; b: number }) =>
    0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
  const a = luminance(fg);
  const b = luminance(bg);
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  return Math.round(ratio * 100) / 100;
}

export function contrastGrade(ratio: number): 'AAA' | 'AA' | 'AA besar' | 'Gagal' {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA besar';
  return 'Gagal';
}
