/**
 * Daftar periksa operasional harian (buka & tutup shift) studio cetak in.torma.
 */
export interface ShiftChecklistItem {
  id: string;
  shift: 'open' | 'close';
  label: string;
}

export const STUDIO_SHIFT_CHECKLIST: readonly ShiftChecklistItem[] = [
  { id: 'open-nozzle', shift: 'open', label: 'Lakukan nozzle check & head cleaning ringan pada printer' },
  { id: 'open-ink', shift: 'open', label: 'Periksa level tinta CMYK, tinta putih DTF, dan cairan pembersih' },
  { id: 'open-media', shift: 'open', label: 'Cek stok bahan utama (Flexi, Chromo, AC230, Vinyl)' },
  { id: 'open-orders', shift: 'open', label: 'Tinjau Radar Deadline & prioritas SPK hari ini' },
  { id: 'open-wa', shift: 'open', label: 'Cek pesan masuk pelanggan di /admin/pesan & konfirmasi DP' },
  { id: 'close-cap', shift: 'close', label: 'Parkir & capping printhead sebelum mematikan mesin' },
  { id: 'close-backup', shift: 'close', label: 'Pastikan backup harian JSON/Neon tersimpan aman' },
  { id: 'close-area', shift: 'close', label: 'Rapikan hasil cetak siap ambil & labeli nama pelanggan' },
  { id: 'close-power', shift: 'close', label: 'Matikan mesin press, laminasi, dan kompresor udara' },
];

export function checklistByShift(shift: 'open' | 'close'): ShiftChecklistItem[] {
  return STUDIO_SHIFT_CHECKLIST.filter((i) => i.shift === shift);
}
