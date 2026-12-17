/**
 * Penataan nama undangan: gelar depan, nama, gelar akademik, keterangan pasangan.
 *
 * Data nyata (452 nama dari `data_nama_undangan-rapi.xlsx`) jauh lebih beragam
 * daripada contoh di spesifikasi. Terukur dari data asli:
 *
 *   452 baris berisi nama
 *   283 diawali `Bp.`/`Bpk.`        69 diawali `Ibu`       99 tanpa gelar depan
 *   289 mengandung `&`              63 bergelar akademik (koma + huruf)
 *     8 mengandung `/`  ("Ibu. Gama / Mahoran", "Ibu. Ida/ Tempok")
 *     0 `sekeluarga`
 *
 * Pola yang TIDAK ada di spec tetapi ada di data:
 *   `Pdt. Prof. Dr. Muner Daliman, MA, M.Pd.K., M.Th., D.Th`   gelar depan 3 lapis,
 *                                                              gelar belakang 4 bagian
 *   `Pdt. Martinus Pien, S. Pd. K & Istri`                     gelar bertitik berspasi
 *   `Pdt. Hosea C. Adinata, S.Th. & istri`                     `&` huruf kecil
 *   `Pdt. Dr. Petrus Kiman, M.Th.& istri`                      `&` tanpa spasi
 *   `Ibu. Ida/ Tempok`                                         garis miring sebagai pemisah
 *   `Ibu. Gama / Mahoran`                                      garis miring berspasi
 *
 * Aturan pemilik: "Mempertahankan Format Asli: Tidak mengubah kapitalisasi".
 * Jadi fungsi di sini TIDAK pernah mengubah huruf besar/kecil; hanya memangkas
 * spasi berlebih dan memutus baris.
 */

/** Gelar/julukan depan yang dikenal, diurutkan dari yang terpanjang. */
const GELAR_DEPAN = [
  'Pdt.', 'Pendeta', 'Ev.', 'Evangelis', 'Ust.', 'Ustadz', 'Ustadzah',
  'Prof.', 'Dr.', 'Drs.', 'Dra.', 'Ir.', 'Hj.', 'H.', 'KH.', 'Bpk.', 'Bp.',
  'Ibu.', 'Ibu', 'Sdr.', 'Sdri.', 'Saudara', 'Keluarga', 'Kel.', 'Tn.', 'Ny.', 'Nn.',
];

/** Keterangan pasangan/keluarga; dipisah ke baris kedua bila perlu. */
const PENGHUBUNG_PASANGAN = /\s*(?:&|\bdan\b|\bserta\b)\s*(?:istri|suami|keluarga|partner|pasangan)\b/i;

export interface NamaTerurai {
  /** Bagian sebelum nama utama, mis. "Bp." atau "Pdt. Prof. Dr.". */
  gelarDepan: string;
  /** Nama inti tanpa gelar, mis. "Muhammad Agung Setiawan". */
  nama: string;
  /** Gelar akademik di belakang koma, mis. "S.Kom., M.T.". */
  gelarBelakang: string;
  /** Keterangan pasangan, mis. "& Istri". Kosong bila tidak ada. */
  pasangan: string;
  /** Bentuk asli setelah pemangkasan spasi. */
  asli: string;
}

/** Rapikan spasi ganda / spasi di ujung, tanpa mengubah huruf. */
export function rapikanSpasi(teks: string): string {
  return teks.replace(/\s+/g, ' ').trim();
}

/**
 * Pisahkan satu baris nama menjadi bagian-bagiannya.
 *
 * Urutan pengerjaan penting: `& Istri` harus dipotong SEBELUM gelar akademik,
 * karena pada `"Indri Kusuma Putri, S.Pd & Suami"` koma pertama milik gelar
 * akademik sedangkan `& Suami` adalah keterangan pasangan. Memotong pasangan
 * dulu membuat sisa `"Indri Kusuma Putri, S.Pd"` diurai dengan benar.
 */
export function uraiNama(pendekatan: string): NamaTerurai {
  const asli = rapikanSpasi(pendekatan);
  let sisa = asli;

  // 1. Keterangan pasangan (kalimat setelah & / dan + istri/suami/keluarga).
  let pasangan = '';
  const posPasangan = sisa.search(PENGHUBUNG_PASANGAN);
  if (posPasangan >= 0) {
    pasangan = sisa.slice(posPasangan).trim();
    sisa = sisa.slice(0, posPasangan).trim();
    // Koma yang menggantung sebelum '&' dibuang: "Bp. Andi, & Istri" -> "Bp. Andi"
    sisa = sisa.replace(/[,\s]+$/, '');
  }

  // 2. Gelar akademik: deretan setelah koma yang berbentuk "S.Kom", "M.Th.", "MA", "S. Pd. K".
  let gelarBelakang = '';
  const posKoma = sisa.indexOf(',');
  if (posKoma >= 0) {
    gelarBelakang = sisa.slice(posKoma + 1).trim();
    sisa = sisa.slice(0, posKoma).trim();
  }

  // 3. Gelar depan: ambil kata-kata awal yang cocok daftar, berulang untuk "Pdt. Prof. Dr.".
  const kata = sisa.split(' ');
  let gelarDepan = '';
  let i = 0;
  while (i < kata.length) {
    const cocok = GELAR_DEPAN.find((g) => kata[i].toLowerCase() === g.toLowerCase());
    if (!cocok) break;
    gelarDepan = gelarDepan ? `${gelarDepan} ${kata[i]}` : kata[i];
    i++;
  }
  const nama = kata.slice(i).join(' ').trim();

  return { gelarDepan, nama, gelarBelakang, pasangan, asli };
}

/**
 * Teks yang akan dicetak, digabung kembali dalam bentuk kanonik.
 *
 * CACAT YANG PERNAH TERJADI: fungsi ini dulu mengabaikan `pasangan`, sehingga
 * `"Bp. Tole & Istri"` tercetak `"Bp. Tole"` — nama pasangan HILANG dari 289
 * dari 452 stiker. Ditemukan hanya karena seluruh data nyata dijalankan
 * lewat fungsi ini dan setiap kata asli dicocokkan kembali ke hasil.
 * Tes sintetis tidak menangkapnya karena tidak pernah memeriksa
 * "semua kata asli masih ada".
 */
export function gabungNama(u: NamaTerurai, sertakanPasangan = true): string {
  const bagian: string[] = [];
  if (u.gelarDepan) bagian.push(u.gelarDepan);
  if (u.nama) bagian.push(u.nama);
  let hasil = bagian.join(' ');
  if (u.gelarBelakang) hasil += `, ${u.gelarBelakang}`;
  if (sertakanPasangan && u.pasangan) hasil += ` ${u.pasangan}`;
  return rapikanSpasi(hasil);
}

export interface PotonganBaris {
  /** Baris teks yang akan dirender, sudah final. */
  baris: string[];
  /** Apakah pemisahan dilakukan karena teks terlalu panjang. */
  dipotong: boolean;
}

export interface OpsiPecah {
  /** Lebar fungsi pengukur: menerima teks & ukuran font, mengembalikan lebar (satuan bebas). */
  ukur: (teks: string, ukuran: number) => number;
  /** Batas lebar satu baris (satuan sama dengan `ukur`). */
  lebarMaks: number;
  /** Ukuran font ideal. */
  ukuranIdeal: number;
  /** Batas bawah agar tetap terbaca (spec: 9,5 pt). */
  ukuranMin: number;
  /** Batas bawah absolut untuk fallback ekstrem (spec: 8 pt). */
  ukuranAbsolut: number;
  /**
   * Paksa keterangan pasangan ("& Istri", "dan Suami", "sekeluarga") ke baris
   * kedua, walaupun sebenarnya muat satu baris. Dipakai halaman Alat Stiker
   * lewat centang "Pasangan di baris ke-2".
   */
  pasanganDiBarisKedua?: boolean;
}

export interface HasilPecah extends PotonganBaris {
  /** Ukuran font akhir yang dipakai. */
  ukuran: number;
}

/**
 * Pecah nama menjadi 1 atau 2 baris mengikuti aturan spesifikasi.
 *
 * Urutan, persis seperti spec §4:
 *   a. Coba 1 baris pada ukuran ideal.
 *   b. Bila tidak muat, kecilkan bertahap sampai `ukuranMin` pada 1 baris.
 *   c. Bila masih tidak muat, pecah ke 2 baris:
 *        - Bila ada keterangan pasangan: baris 1 = gelar depan + nama + gelar
 *          akademik, baris 2 = keterangan pasangan.
 *        - Bila nama sendiri panjang: JANGAN biarkan gelar depan sendirian di
 *          baris 1 (contoh salah di spec). Pecah pada batas kata setelah
 *          nama depan, sehingga baris 1 = gelar depan + nama depan.
 *   d. Bila salah satu baris masih terlalu lebar, kecilkan font baris itu,
 *      batas bawah `ukuranAbsolut`.
 *
 * "Jangan memotong di tengah kata" dijaga: pemecahan hanya pada spasi.
 */
export function pecahNama(u: NamaTerurai, opsi: OpsiPecah): HasilPecah {
  const { ukur, lebarMaks, ukuranIdeal, ukuranMin, ukuranAbsolut } = opsi;

  const satuBaris = gabungNama(u);
  if (!satuBaris) return { baris: [''], dipotong: false, ukuran: ukuranIdeal };

  /*
   * (0) Opsi "pasangan di baris ke-2": keterangan pasangan selalu dipisah,
   * walau muat satu baris. Baris 1 memakai ukuran TERBESAR yang masih muat
   * (mulai dari ukuranIdeal), bukan langsung turun ke ukuranMin seperti
   * jalur pemecahan karena kepanjangan.
   */
  if (opsi.pasanganDiBarisKedua && u.pasangan) {
    const atas = gabungNama({ ...u, pasangan: '' }, false);
    const bawah = u.pasangan;
    const ukuran = ukuranDuaBaris([atas, bawah], ukur, lebarMaks, ukuranIdeal, ukuranAbsolut);
    return {
      baris: [atas, bawah].filter((b) => b !== ''),
      dipotong: true,
      ukuran,
    };
  }

  if (ukur(satuBaris, ukuranIdeal) <= lebarMaks) {
    return { baris: [satuBaris], dipotong: false, ukuran: ukuranIdeal };
  }

  // (b) kecilkan bertahap, langkah 0,25 pt, sampai ukuranMin
  for (let s = ukuranIdeal - 0.25; s >= ukuranMin - 1e-9; s -= 0.25) {
    if (ukur(satuBaris, s) <= lebarMaks) {
      return { baris: [satuBaris], dipotong: false, ukuran: Number(s.toFixed(2)) };
    }
  }

  // (c) dua baris
  let atas: string;
  let bawah: string;

  if (u.pasangan) {
    atas = gabungNama({ ...u, pasangan: '' }, false);
    bawah = u.pasangan;
  } else {
    const depan = [u.gelarDepan, u.nama].filter(Boolean).join(' ');
    const potong = pecahPadaKata(depan, ukur, lebarMaks, ukuranMin);
    atas = potong.atas;
    bawah = [potong.bawah, u.gelarBelakang].filter(Boolean).join(' ');
    /*
     * Bila pemecahan kata membuat baris 1 TIDAK memuat nama (hanya gelar
     * depan), itu contoh salah di spec. Paksa ambil satu kata nama ke baris 1.
     */
    if (u.gelarDepan && !namaAdaDi(atas, u.nama)) {
      const kataNama = u.nama.split(' ');
      if (kataNama.length > 1) {
        atas = rapikanSpasi(`${u.gelarDepan} ${kataNama[0]}`);
        bawah = rapikanSpasi([kataNama.slice(1).join(' '), u.gelarBelakang].filter(Boolean).join(' '));
      }
    }
  }

  // (d) turunkan font baris bila masih terlalu lebar
  const ukuranAtas = muatkan(atas, ukur, lebarMaks, ukuranMin, ukuranAbsolut);
  const ukuranBawah = muatkan(bawah, ukur, lebarMaks, ukuranMin, ukuranAbsolut);

  return {
    baris: [atas, bawah].filter((b) => b !== ''),
    dipotong: true,
    ukuran: Math.min(ukuranAtas, ukuranBawah),
  };
}

/** Apakah ada kata dari `nama` yang muncul di `teks`. */
function namaAdaDi(teks: string, nama: string): boolean {
  const kata = nama.toLowerCase().split(' ').filter(Boolean);
  const ada = teks.toLowerCase();
  return kata.some((k) => ada.includes(k));
}

/**
 * Ukuran font bersama untuk dua baris yang dipaksa terpisah (nama + pasangan):
 * mulai dari `ukuranIdeal` lalu turun 0,25 pt sampai SEMUA baris muat.
 */
function ukuranDuaBaris(
  baris: string[],
  ukur: (t: string, s: number) => number,
  lebarMaks: number,
  ukuranIdeal: number,
  ukuranAbsolut: number,
): number {
  for (let s = ukuranIdeal; s >= ukuranAbsolut - 1e-9; s -= 0.25) {
    if (baris.every((t) => !t || ukur(t, s) <= lebarMaks)) return Number(s.toFixed(2));
  }
  return ukuranAbsolut;
}

/** Ukuran font terbesar (<= ukuranMin) yang membuat teks muat. */
function muatkan(
  teks: string,
  ukur: (t: string, s: number) => number,
  lebarMaks: number,
  ukuranMin: number,
  ukuranAbsolut: number,
): number {
  if (!teks) return ukuranMin;
  for (let s = ukuranMin; s >= ukuranAbsolut - 1e-9; s -= 0.25) {
    if (ukur(teks, s) <= lebarMaks) return Number(s.toFixed(2));
  }
  return ukuranAbsolut;
}

/**
 * Pecah teks pada spasi sehingga baris 1 selebar mungkin <= lebarMaks.
 * Tidak pernah memotong di tengah kata.
 */
export function pecahPadaKata(
  teks: string,
  ukur: (t: string, s: number) => number,
  lebarMaks: number,
  ukuran: number,
): { atas: string; bawah: string } {
  const kata = teks.split(' ').filter(Boolean);
  if (kata.length <= 1) return { atas: teks, bawah: '' };

  let batas = 0;
  for (let i = 1; i <= kata.length; i++) {
    if (ukur(kata.slice(0, i).join(' '), ukuran) <= lebarMaks) batas = i;
    else break;
  }

  /* Jangan pernah menghasilkan baris 1 kosong atau baris 2 kosong. */
  const n = Math.min(Math.max(batas, 1), kata.length - 1);
  return { atas: kata.slice(0, n).join(' '), bawah: kata.slice(n).join(' ') };
}
