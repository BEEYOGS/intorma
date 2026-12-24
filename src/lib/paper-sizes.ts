/**
 * Library standar ukuran kertas ISO & media cetak lokal in.torma.
 */
export interface PaperPreset {
  id: string;
  label: string;
  group: 'iso' | 'stiker' | 'banner' | 'kartu';
  widthCm: number;
  heightCm: number;
}

export const PAPER_PRESETS: readonly PaperPreset[] = [
  { id: 'a3-plus', label: 'A3+ (Super B)', group: 'stiker', widthCm: 32, heightCm: 48 },
  { id: 'a3', label: 'A3', group: 'iso', widthCm: 29.7, heightCm: 42 },
  { id: 'a4', label: 'A4', group: 'iso', widthCm: 21, heightCm: 29.7 },
  { id: 'a5', label: 'A5', group: 'iso', widthCm: 14.8, heightCm: 21 },
  { id: 'a6', label: 'A6', group: 'iso', widthCm: 10.5, heightCm: 14.8 },
  { id: 'f4', label: 'F4 / Folio', group: 'iso', widthCm: 21.5, heightCm: 33 },
  { id: 'kartu-nama', label: 'Kartu Nama', group: 'kartu', widthCm: 9, heightCm: 5.5 },
  { id: 'id-card-cr80', label: 'ID Card (CR80)', group: 'kartu', widthCm: 8.56, heightCm: 5.4 },
  { id: 'x-banner', label: 'X-Banner', group: 'banner', widthCm: 60, heightCm: 160 },
  { id: 'roll-up', label: 'Roll-Up Banner', group: 'banner', widthCm: 85, heightCm: 200 },
  { id: 'spanduk-3x1', label: 'Spanduk 3×1 m', group: 'banner', widthCm: 300, heightCm: 100 },
];

export function findPaperPreset(id: string): PaperPreset | undefined {
  return PAPER_PRESETS.find((p) => p.id === id);
}
