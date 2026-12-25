export interface BleedPreset {
  id: string;
  label: string;
  bleedMm: number;
  safeMarginMm: number;
  note: string;
}

export const BLEED_PRESETS: ReadonlyArray<BleedPreset> = [
  { id: 'kartu-nama', label: 'Kartu Nama', bleedMm: 2, safeMarginMm: 4, note: 'Ukuran jadi 90×55 mm (area desain 94×59 mm).' },
  { id: 'brosur', label: 'Brosur / Flyer', bleedMm: 3, safeMarginMm: 5, note: 'Sisakan bleed 3 mm di tiap sisi untuk potong guillotine.' },
  { id: 'stiker', label: 'Stiker Kiss-Cut', bleedMm: 2, safeMarginMm: 3, note: 'Garis potong wajib terpisah di layer vektor.' },
  { id: 'spanduk', label: 'Spanduk Mata Ayam', bleedMm: 30, safeMarginMm: 40, note: 'Beri jarak aman 4 cm dari tepi agar teks tidak kena lubang mata ayam.' },
  { id: 'buku', label: 'Buku / Kalender', bleedMm: 3, safeMarginMm: 8, note: 'Tambahkan margin jilid di sisi punggung/spiral.' },
];

export function getBleedPreset(id: string): BleedPreset {
  return BLEED_PRESETS.find((p) => p.id === id) ?? BLEED_PRESETS[0];
}
