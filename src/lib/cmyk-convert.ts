/**
 * Konverter HEX -> RGB -> CMYK + deteksi warna neon yang berisiko kusam saat cetak.
 */
export function hexToCmyk(hex: string): {
  rgb: { r: number; g: number; b: number };
  cmyk: { c: number; m: number; y: number; k: number };
  gamutWarning: string | null;
} {
  const clean = String(hex ?? '').trim().replace(/^#/, '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const valid = /^[0-9a-f]{6}$/i.test(full) ? full : '000000';
  const r = parseInt(valid.slice(0, 2), 16);
  const g = parseInt(valid.slice(2, 4), 16);
  const b = parseInt(valid.slice(4, 6), 16);

  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const k = 1 - Math.max(rn, gn, bn);
  const c = k >= 1 ? 0 : (1 - rn - k) / (1 - k);
  const m = k >= 1 ? 0 : (1 - gn - k) / (1 - k);
  const y = k >= 1 ? 0 : (1 - bn - k) / (1 - k);

  const isNeon = Math.max(r, g, b) >= 235 && Math.min(r, g, b) <= 60;
  const gamutWarning = isNeon
    ? 'Warna RGB sangat terang/neon — di mesin cetak CMYK hasilnya cenderung sedikit lebih redup.'
    : null;

  return {
    rgb: { r, g, b },
    cmyk: {
      c: Math.round(c * 100),
      m: Math.round(m * 100),
      y: Math.round(y * 100),
      k: Math.round(k * 100),
    },
    gamutWarning,
  };
}
