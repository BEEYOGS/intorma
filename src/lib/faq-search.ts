/**
 * Pencarian cepat FAQ studio berbasis kata kunci.
 */
export interface FaqEntry {
  q: string;
  a: string;
  tags: string[];
}

export const STUDIO_FAQ_INDEX: readonly FaqEntry[] = [
  { q: 'Format file apa yang paling bagus?', a: 'Gunakan PDF siap cetak, CDR/AI (convert font), atau PNG/JPG 150–300 DPI.', tags: ['file', 'pdf', 'dpi', 'resolusi'] },
  { q: 'Apakah bisa bayar dengan QRIS atau DP?', a: 'Ya, mendukung QRIS otomatis Midtrans, transfer BCA 8171 7002 13, serta skema DP 30%/50%.', tags: ['bayar', 'qris', 'bca', 'dp', 'midtrans'] },
  { q: 'Kapan jam buka studio Singkawang?', a: 'Senin–Sabtu pukul 08:00–17:00 WIB. Form order online tetap buka 24 jam.', tags: ['jam', 'buka', 'lokasi', 'singkawang'] },
  { q: 'Berapa lama proses cetak?', a: 'Reguler 2–3 hari kerja, tersedia layanan Ekspres 24 Jam & Kilat Same-Day.', tags: ['lama', 'estimasi', 'kilat', 'sameday'] },
];

export function filterFaqEntries(query: string, entries: readonly FaqEntry[] = STUDIO_FAQ_INDEX): FaqEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...entries];
  return entries.filter((e) =>
    `${e.q} ${e.a} ${e.tags.join(' ')}`.toLowerCase().includes(q),
  );
}
