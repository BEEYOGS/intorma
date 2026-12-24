/**
 * Generator nomor dokumen resmi studio (INV, SPK, QUO).
 */
export type DocPrefix = 'INV' | 'SPK' | 'QUO';

export function formatStudioDocNumber(prefix: DocPrefix, seq: number, date: Date = new Date()): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const num = String(Math.max(1, Math.floor(seq || 1))).padStart(4, '0');
  return `${prefix}/INT/${yyyy}${mm}/${num}`;
}
