/**
 * Rekomendasi ICC Color Profile untuk konsistensi warna cetak.
 */
export type PrintProcess = 'large_format' | 'laser_a3' | 'sublimasi' | 'digital_web';

export function recommendColorProfile(process: PrintProcess): {
  profile: string;
  colorSpace: string;
  tip: string;
} {
  switch (process) {
    case 'large_format':
      return { profile: 'ISO Coated v2 (FOGRA39)', colorSpace: 'CMYK', tip: 'Hindari hitam pekat K:100 saja untuk blok besar; pakai Rich Black C40 M30 Y30 K100.' };
    case 'laser_a3':
      return { profile: 'Japan Color 2001 Coated', colorSpace: 'CMYK', tip: 'Pastikan font hitam kecil memakai K:100 murni agar tidak berbayang.' };
    case 'sublimasi':
      return { profile: 'sRGB IEC61966-2.1 (Mirror)', colorSpace: 'RGB', tip: 'Wajib aktifkan mode Mirror sebelum cetak ke kertas sublimasi.' };
    default:
      return { profile: 'sRGB IEC61966-2.1', colorSpace: 'RGB', tip: 'Gunakan resolusi konsisten untuk tampilan layar & katalog web.' };
  }
}
