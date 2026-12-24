/**
 * Helper pembulatan harga jual cantik (kelipatan Rp500 / Rp1.000 / Rp5.000).
 */
export function roundPrettyPrice(value: number, step: 500 | 1000 | 5000 = 1000): number {
  const clean = Math.max(0, Number(value) || 0);
  if (clean === 0) return 0;
  return Math.ceil(clean / step) * step;
}
