export interface ArtworkChecklistItem {
  id: string;
  label: string;
  hint: string;
  critical: boolean;
}

export const ARTWORK_CHECKLIST_ITEMS: ReadonlyArray<ArtworkChecklistItem> = [
  {
    id: 'format',
    label: 'Format file siap cetak',
    hint: 'Gunakan PDF, CDR, AI, TIFF, atau PNG resolusi tinggi.',
    critical: true,
  },
  {
    id: 'resolution',
    label: 'Gambar tidak pecah',
    hint: 'Minimal 300 DPI untuk ukuran kecil, 72–100 DPI untuk spanduk besar.',
    critical: true,
  },
  {
    id: 'bleed',
    label: 'Jarak aman & bleed tersedia',
    hint: 'Jangan menaruh teks penting terlalu dekat tepi potong (beri jarak 3–5 mm).',
    critical: false,
  },
  {
    id: 'fonts',
    label: 'Font sudah di-outline / embedded',
    hint: 'Agar jenis huruf tidak berubah saat dibuka di komputer studio.',
    critical: false,
  },
  {
    id: 'typo',
    label: 'Nomor HP, tanggal, dan ejaan sudah benar',
    hint: 'Periksa ulang seluruh teks sebelum masuk proses cetak.',
    critical: true,
  },
];

export function artworkChecklistProgress(checkedIds: string[]): {
  checked: number;
  total: number;
  percent: number;
  criticalReady: boolean;
} {
  const set = new Set(checkedIds);
  const total = ARTWORK_CHECKLIST_ITEMS.length;
  const checked = ARTWORK_CHECKLIST_ITEMS.filter((item) => set.has(item.id)).length;
  const criticalReady = ARTWORK_CHECKLIST_ITEMS.filter((item) => item.critical).every((item) =>
    set.has(item.id),
  );
  return {
    checked,
    total,
    percent: total > 0 ? Math.round((checked / total) * 100) : 0,
    criticalReady,
  };
}
