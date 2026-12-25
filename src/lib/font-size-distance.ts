export function minReadableFontPt(viewingDistanceMeters: number): number {
  const meters = Math.max(0.3, viewingDistanceMeters);
  // Standar praktis papan reklame: ~2,5 cm tinggi huruf per 3 m jarak (~71 pt per 2.5 cm)
  const heightCm = (meters / 3) * 2.5;
  return Math.max(8, Math.round(heightCm * 28.35));
}

export function maxReadableDistanceMeters(fontHeightCm: number): number {
  const cm = Math.max(0.2, fontHeightCm);
  return Number(((cm / 2.5) * 3).toFixed(1));
}
