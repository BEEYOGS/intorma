/** Helper murni untuk dial pemilih jam. Tidak bergantung pada React/DOM. */

export const DIAL_STEPS = 12;

/** Posisi angka dalam persentase terhadap sisi dial (0° di atas). */
export function dialPosition(index: number, total = DIAL_STEPS) {
  const angle = (index / total) * Math.PI * 2 - Math.PI / 2;
  const radius = 38; // 76% dari setengah sisi, menyisakan ruang untuk tombol 48px
  return { x: 50 + radius * Math.cos(angle), y: 50 + radius * Math.sin(angle) };
}

/** Derajat putaran jarum dari posisi index. */
export function dialAngle(index: number, total = DIAL_STEPS) {
  const normalized = ((index % total) + total) % total;
  return normalized * (360 / total);
}

/**
 * Index terdekat dari titik pointer. Sudut diukur dari atas searah jarum jam,
 * sehingga geseran/putaran jari terasa natural di layar sentuh.
 * Mengembalikan null bila titik terlalu dekat dengan tengah dial.
 */
export function dialIndexFromPoint(
  x: number,
  y: number,
  centerX: number,
  centerY: number,
  total = DIAL_STEPS,
  minDistance = 0,
): number | null {
  const dx = x - centerX;
  const dy = y - centerY;
  if (Math.hypot(dx, dy) < minDistance) return null;
  const angle = Math.atan2(dx, -dy);
  const clockwise = (angle + Math.PI * 2) % (Math.PI * 2);
  return Math.round((clockwise / (Math.PI * 2)) * total) % total;
}
