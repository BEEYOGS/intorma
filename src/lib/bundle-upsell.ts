/**
 * Smart Cross-Sell & Upsell Recommender berdasarkan kategori produk utama.
 */
export type MainProductKey = 'spanduk' | 'stiker' | 'kartu_nama' | 'jersey' | 'undangan';

export interface UpsellSuggestion {
  title: string;
  startingPrice: number;
  reason: string;
}

const UPSELL_MAP: Record<MainProductKey, UpsellSuggestion[]> = {
  spanduk: [
    { title: 'X-Banner 60×160 cm', startingPrice: 70000, reason: 'Melengkapi tampilan depan toko atau booth.' },
    { title: 'Stiker Promo A3+', startingPrice: 15000, reason: 'Tarik perhatian di kaca etalase / kemasan.' },
  ],
  stiker: [
    { title: 'Laminasi Doff / Glossy', startingPrice: 12000, reason: 'Tahan air, gores, & lebih awet di produk dingin.' },
    { title: 'Label Roll Waterproof', startingPrice: 180000, reason: 'Lebih hemat untuk produksi kemasan 1.000+ pcs.' },
  ],
  kartu_nama: [
    { title: 'Stempel Flash Otomatis', startingPrice: 65000, reason: 'Lengkap untuk legalisasi nota & dokumen usaha.' },
    { title: 'Amplop & Kop Surat', startingPrice: 65000, reason: 'Identitas kantor makin konsisten & profesional.' },
  ],
  jersey: [
    { title: 'Lanyard & ID Card Panitia', startingPrice: 18000, reason: 'Cocok untuk identitas tim saat event / turnamen.' },
    { title: 'Backdrop Event Korcin', startingPrice: 180000, reason: 'Wajib untuk dokumentasi & panggung foto bersama.' },
  ],
  undangan: [
    { title: 'Stiker Segel Amplop', startingPrice: 15000, reason: 'Sentuhan akhir elegan pada tiap amplop undangan.' },
    { title: 'Banner Selamat Datang', startingPrice: 60000, reason: 'Memandu tamu sejak pintu masuk lokasi acara.' },
  ],
};

export function getUpsellSuggestions(key: MainProductKey): UpsellSuggestion[] {
  return UPSELL_MAP[key] ?? UPSELL_MAP.spanduk;
}
