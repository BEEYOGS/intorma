/**
 * Satu jalur untuk menyimpan dan membaca daftar teks di `localStorage`.
 *
 * KENAPA ADA — cacat yang sudah terbukti, bukan dugaan:
 *
 * `intorma-recent-orders` (kode pesanan yang pernah dibuka pelanggan) ditulis
 * oleh dua berkas dan dibaca oleh dua berkas, masing-masing dengan salinan
 * logikanya sendiri. `OrderPage.tsx` menulis dengan
 *
 *     const prev = JSON.parse(localStorage.getItem(...) || '[]') as string[];
 *     localStorage.setItem(..., JSON.stringify(next));
 *
 * — tidak ada pemeriksaan bahwa isinya memang array. Karena `next` dibentuk
 * dari `[...prev.filter(...)]`, `prev` yang bukan array **melempar**, lalu
 * ditelan `catch {}` kosong: kode pesanan TIDAK tersimpan sama sekali dan
 * pengguna tidak diberi tahu. Saat membaca, `TrackPage.tsx` sudah punya penjaga
 * `Array.isArray`, sehingga hasilnya hanya "riwayat hilang" tanpa galat — bagian
 * paling sulit dilacak.
 *
 * Dibuktikan di browser: dengan isi `{"a":1}`, `"INT-999"`, atau `42`,
 * `saved.filter(...)` melempar TypeError. Fungsi di modul ini tidak pernah
 * melempar untuk itu: isi yang tidak berbentuk array string dianggap kosong,
 * dan penulisan berikutnya memperbaikinya.
 *
 * Ia juga tidak pernah melempar saat penyimpanan penuh/diblokir (mode privat
 * Safari, kuota habis) — pemanggil mendapat `false` dan tetap bisa jalan.
 * Berbeda dari pola lama, diamnya di sini BUKAN menyembunyikan kerusakan data:
 * data yang gagal ditulis hanya berarti riwayat tidak tersimpan, dan itu
 * memang perilaku yang benar untuk data non-kritis di perangkat pengguna.
 */

/** Batas panjang satu nilai agar penyimpanan tidak dipenuhi masukan liar. */
const MAX_ITEM_LENGTH = 64;

/**
 * Baca daftar string dari kunci `localStorage`.
 *
 * Selalu mengembalikan array. Isi yang rusak, bukan JSON, bukan array, atau
 * berisi elemen bukan-string disaring — tidak pernah melempar.
 */
export function readStringList(key: string, storage: Storage | undefined = safeStorage()): string[] {
  if (!storage) return [];
  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return [];
  }
  if (!raw) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const bersih = parsed
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0 && item.length <= MAX_ITEM_LENGTH);

  // Tanpa duplikat, urutan dipertahankan.
  return [...new Set(bersih)];
}

/**
 * Tambahkan `item` ke depan daftar di kunci `key`, simpan, dan kembalikan
 * daftar yang benar-benar tersimpan.
 *
 * Inilah yang menggantikan pola `JSON.parse(...) as string[]` yang bocor:
 * pembacaan dan penulisan memakai aturan yang SAMA, sehingga isi yang rusak
 * tidak lagi merusak fitur.
 */
export function prependUnique(
  key: string,
  item: string,
  options: { limit?: number; storage?: Storage } = {},
): string[] {
  const { limit = 6, storage = safeStorage() } = options;
  const bersih = item.trim();
  if (!bersih || bersih.length > MAX_ITEM_LENGTH) {
    return readStringList(key, storage);
  }

  const next = [bersih, ...readStringList(key, storage).filter((c) => c !== bersih)].slice(0, limit);

  if (storage) {
    try {
      storage.setItem(key, JSON.stringify(next));
    } catch {
      // Penyimpanan penuh/diblokir: daftar tetap dikembalikan agar UI benar
      // untuk sesi ini. Riwayat tidak persisten — itu batas perangkat, bukan
      // kerusakan data.
    }
  }
  return next;
}

/**
 * Tulis daftar string apa adanya ke `localStorage`.
 *
 * Dipakai untuk aksi yang MENGURANGI isi (mis. membatalkan favorit) — di situ
 * `prependUnique` tidak berlaku. Isinya tetap disaring lewat aturan yang sama
 * dengan pembacaan agar tulis dan baca tidak menyimpang.
 *
 * Kembalikan `true` bila benar-benar tersimpan. Tidak pernah melempar.
 */
export function writeStringList(
  key: string,
  items: readonly string[],
  storage: Storage | undefined = safeStorage(),
): boolean {
  const bersih = [...new Set(
    items
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter((item) => item.length > 0 && item.length <= MAX_ITEM_LENGTH),
  )];

  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(bersih));
    return true;
  } catch {
    return false;
  }
}

/** `localStorage` bisa melempar bahkan saat diakses (mode privat/iframe). */
function safeStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}

/** Kunci yang dipakai aplikasi; dikumpulkan agar tidak salah ketik. */
export const STORAGE_KEYS = {
  recentOrders: 'intorma-recent-orders',
  favorites: 'intorma-favorites',
  theme: 'intorma-theme',
  comfort: 'intorma-comfort',
  pwaInstallDismissed: 'intorma-pwa-install-dismissed',
} as const;

/**
 * Kunci berbentuk DAFTAR teks. Untuk kunci-kunci ini, menulis langsung dengan
 * `localStorage.setItem(kunci, JSON.stringify(...))` tanpa membaca-ulang lewat
 * `readStringList` adalah cara cacat `intorma-recent-orders` lahir. Tes
 * `local-store.test.ts` melarangnya di seluruh `src/`.
 */
export const LIST_STORAGE_KEYS: readonly string[] = [STORAGE_KEYS.recentOrders, STORAGE_KEYS.favorites];
