/**
 * Generator checklist QC (Quality Control) berdasarkan jenis cetakan.
 */
export type QcCategory = 'banner' | 'stiker' | 'booklet' | 'jersey' | 'signage';

export const QC_CHECKLISTS: Record<QcCategory, string[]> = {
  banner: ['Ukuran sesuai SPK', 'Warna tidak banding/bergaris', 'Lipatan tepi rapi', 'Jumlah mata ayam sesuai', 'Packing gulung aman'],
  stiker: ['Warna tajam sesuai ACC', 'Pisau potong kiss/die-cut presisi', 'Tidak ada gelembung laminasi', 'Jumlah lembar/pcs cukup'],
  booklet: ['Urutan halaman benar', 'Margin aman tidak terpotong', 'Jilid/staples kuat & lurus', 'Cover bebas gores'],
  jersey: ['Nama & nomor punggung sesuai roster', 'Ukuran S/M/L/XL lengkap', 'Warna sublimasi cerah', 'Jahitan rapi'],
  signage: ['Permukaan akrilik bebas baret', 'LED menyala merata tanpa kedip', 'Adaptor sesuai daya Watt', 'Baut/pen iklan lengkap'],
};

export function scoreQcChecklist(total: number, checked: number): { percent: number; passed: boolean } {
  const t = Math.max(1, total);
  const c = Math.max(0, Math.min(t, checked));
  const percent = Math.round((c / t) * 100);
  return { percent, passed: c === t };
}
