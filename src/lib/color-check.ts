/**
 * Pemeriksa risiko pergeseran warna RGB -> CMYK untuk pra-cetak digital.
 */
export interface ColorRiskResult {
  hex: string;
  saturation: number;
  cmyk: { c: number; m: number; y: number; k: number };
  risk: 'LOW' | 'MEDIUM' | 'HIGH';
  warning: string;
}

export function checkRgbToCmykRisk(hexInput: string): ColorRiskResult | null {
  const clean = String(hexInput ?? '').trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const k = 1 - max;
  const c = k >= 1 ? 0 : (1 - r - k) / (1 - k);
  const m = k >= 1 ? 0 : (1 - g - k) / (1 - k);
  const y = k >= 1 ? 0 : (1 - b - k) / (1 - k);
  const saturation = max === 0 ? 0 : Math.round(((max - min) / max) * 100);

  const isNeonBlueOrGreen = (g > 0.8 && r < 0.25) || (b > 0.85 && r < 0.2);
  const isBrightOrangeOrMagenta = (r > 0.9 && g > 0.25 && g < 0.45 && b < 0.2) || (r > 0.9 && b > 0.7 && g < 0.25);

  let risk: ColorRiskResult['risk'] = 'LOW';
  let warning = 'Warna aman untuk dicetak pada profil CMYK standar.';
  if (isNeonBlueOrGreen) {
    risk = 'HIGH';
    warning = 'Warna biru/hijau neon RGB berpotensi tampak lebih kusam saat dicetak CMYK.';
  } else if (isBrightOrangeOrMagenta || saturation >= 85) {
    risk = 'MEDIUM';
    warning = 'Saturasi sangat tinggi — disarankan proof warna / test print sebelum cetak massal.';
  }

  return {
    hex: `#${clean.toUpperCase()}`,
    saturation,
    cmyk: {
      c: Math.round(c * 100),
      m: Math.round(m * 100),
      y: Math.round(y * 100),
      k: Math.round(k * 100),
    },
    risk,
    warning,
  };
}
