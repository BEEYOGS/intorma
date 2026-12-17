/**
 * Baca daftar nama dari berkas XLSX/CSV yang diunggah pengguna.
 *
 * Kenapa modul terpisah: membaca berkas adalah bagian yang paling mudah
 * menghasilkan data salah tanpa terlihat (kolom tertukar, header ikut
 * tercetak, baris kosong jadi stiker kosong). Semua aturan di sini diuji di
 * `impor-nama.test.ts` dengan data sintetis; data pelanggan asli tidak
 * pernah masuk repo.
 */
import { cleanStickerText } from './fit-teks';
import type { StickerItem } from './tipe';

/** Satu baris hasil impor. */
export interface BarisImpor {
  /** Nama apa adanya dari berkas, sudah dirapikan spasinya. */
  asli: string;
  /** Nomor baris di berkas (1-based, termasuk header) untuk pesan galat. */
  nomorBaris: number;
}

export interface HasilImpor {
  /** Nama yang akan dicetak. */
  nama: BarisImpor[];
  /** Baris yang dilewati, dengan alasannya. */
  dilewati: Array<{ nomorBaris: number; isi: string; alasan: string }>;
  /** Kolom yang dipakai (0-based) dan judulnya bila ada header. */
  kolom: { indeks: number; judul: string | null };
  /** Apakah baris pertama dikenali sebagai header. */
  adaHeader: boolean;
}

/** Judul kolom yang lazim dipakai di berkas undangan. */
const JUDUL_NAMA = [
  'nama',
  'name',
  'nama tamu',
  'nama undangan',
  'nama penerima',
  'tamu',
  'guest',
  'guest name',
  'penerima',
  'kepada',
  'to',
];

/**
 * Rapikan spasi: banyak spasi/tab/newline menjadi satu spasi, trim ujung.
 *
 * Data nyata dari Excel sering mengandung spasi ganda atau non-breaking space
 * (U+00A0) akibat copy-paste dari Word/WhatsApp. Tanpa ini nama akan
 * mengukur lebih lebar dari seharusnya dan terpecah ke 2 baris.
 */
export function rapikanSel(sel: unknown): string {
  if (sel === null || sel === undefined) return '';
  return String(sel)
    .replace(/[\u00A0\u202F\t\r\n]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
}

/** Apakah baris ini terlihat seperti header (judul kolom nama)? */
export function sepertiHeader(nilai: string): boolean {
  const n = nilai.toLowerCase().replace(/[.:*]/g, '').trim();
  return JUDUL_NAMA.includes(n);
}

/**
 * Pilih kolom nama dari sebuah tabel.
 *
 * Urutan keputusan (penting agar tidak salah kolom):
 *   1. Bila ada header yang cocok dengan daftar judul -> pakai kolom itu.
 *   2. Bila tidak, pakai kolom yang sel-selnya paling banyak berisi teks
 *      dengan panjang wajar (bukan angka, bukan tanggal, bukan alamat surel).
 *
 * Kolom nomor urut ("No", 1, 2, 3) otomatis tersingkir oleh aturan (2) karena
 * isinya angka.
 */
export function pilihKolom(tabel: string[][]): { indeks: number; adaHeader: boolean; judul: string | null } {
  const barisHeader = tabel.findIndex((r) => r.some((sel) => sepertiHeader(rapikanSel(sel))));

  if (barisHeader >= 0) {
    const indeks = tabel[barisHeader].findIndex((sel) => sepertiHeader(rapikanSel(sel)));
    return { indeks, adaHeader: true, judul: rapikanSel(tabel[barisHeader][indeks]) };
  }

  /* Tanpa header: hitung kolom mana yang paling banyak memuat nama. */
  const jumlahKolom = Math.max(0, ...tabel.map((r) => r.length));
  let terbaik = 0;
  let skorTerbaik = -1;

  for (let k = 0; k < jumlahKolom; k++) {
    let skor = 0;
    for (const baris of tabel) {
      const sel = rapikanSel(baris[k]);
      if (/^\d+([.,]\d+)?$/.test(sel)) continue; // angka biasa -> bukan nama
      if (sel.includes('@')) continue; // surel
      if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(sel)) continue; // tanggal
      if (sel.length >= 2) skor++;
    }
    if (skor > skorTerbaik) {
      skorTerbaik = skor;
      terbaik = k;
    }
  }
  return { indeks: terbaik, adaHeader: false, judul: null };
}

/**
 * Ubah tabel dua dimensi (hasil SheetJS) menjadi daftar nama.
 *
 * @param tabel array baris; setiap baris array sel. Baris pertama boleh header.
 * @param opsi.buangDuplikat hapus nama yang sama persis (case-insensitive).
 */
export function bacaTabel(
  tabel: unknown[][],
  opsi: { buangDuplikat?: boolean } = {},
): HasilImpor {
  const bersih = tabel.map((r) => (Array.isArray(r) ? r.map(rapikanSel) : []));
  const isi = bersih.filter((r) => r.some((s) => s !== ''));

  const nama: BarisImpor[] = [];
  const dilewati: HasilImpor['dilewati'] = [];

  if (isi.length === 0) {
    return { nama, dilewati, kolom: { indeks: 0, judul: null }, adaHeader: false };
  }

  /*
   * Header HARUS dicari dari `isi` LENGKAP. Percobaan pertama saya membuang
   * baris header lebih dulu lalu memanggil `pilihKolom` dengan sisa barisnya,
   * sehingga `pilihKolom` tidak pernah melihat header dan mengembalikan
   * `adaHeader: false`. Akibatnya judul kolom ("Nama") ikut tercetak sebagai
   * nama tamu — cacat yang justru ingin dicegah tes ini.
   */
  const { indeks, adaHeader, judul } = pilihKolom(isi);
  const mulai = adaHeader ? 1 : 0;

  const sudahAda = new Set<string>();

  for (let i = mulai; i < isi.length; i++) {
    const baris = isi[i];
    const nilai = rapikanSel(baris[indeks]);
    const nomor = i + 1;

    if (nilai === '') {
      dilewati.push({ nomorBaris: nomor, isi: baris.join(' | '), alasan: 'kolom nama kosong' });
      continue;
    }
    /*
     * Nama minimal 2 karakter: satu huruf tunggal hampir selalu bukan nama
     * orang dan biasanya sisa penomoran ("A", "B" pada daftar pilihan).
     */
    if (nilai.length < 2) {
      dilewati.push({ nomorBaris: nomor, isi: nilai, alasan: 'terlalu pendek' });
      continue;
    }
    /*
     * Nomor HP / NIK 8-16 digit: bukan nama. Data undangan sering menyertakan
     * kolom nomor kontak di sebelah nama.
     */
    if (/^\+?\d[\d\s-]{6,}$/.test(nilai)) {
      dilewati.push({ nomorBaris: nomor, isi: nilai, alasan: 'berisi nomor, bukan nama' });
      continue;
    }

    const kunci = nilai.toLowerCase();
    if (opsi.buangDuplikat && sudahAda.has(kunci)) {
      dilewati.push({ nomorBaris: nomor, isi: nilai, alasan: 'duplikat' });
      continue;
    }
    sudahAda.add(kunci);
    nama.push({ asli: nilai, nomorBaris: nomor });
  }

  return { nama, dilewati, kolom: { indeks, judul }, adaHeader };
}

/**
 * Baca berkas XLSX menjadi tabel.
 *
 * Dipisah dari `bacaTabel` agar logika parsing bisa diuji tanpa berkas biner.
 *
 * CATATAN yang pernah menipu: SheetJS `read(data, { type: 'array' })`
 * mengharapkan ArrayBuffer asli. Kalau diberi `Uint8Array` hasil
 * `new Uint8Array(arrayBuffer)`, ia TIDAK melempar galat tetapi mengembalikan
 * buku kerja kosong (0 baris) — sangat mudah disalahkan sebagai "berkas
 * kosong". Karena itu konversinya eksplisit di sini, dan tes memakai berkas
 * nyata.
 */
export async function bacaXlsx(data: ArrayBuffer | Uint8Array): Promise<unknown[][]> {
  const XLSX = await import('xlsx');
  const buf = data instanceof Uint8Array ? data : new Uint8Array(data);
  const wb = XLSX.read(buf, { type: 'buffer' });
  const namaSheet = wb.SheetNames[0];
  if (!namaSheet) throw new Error('Berkas tidak memuat satu pun lembar.');
  const sheet = wb.Sheets[namaSheet];
  if (!sheet) throw new Error(`Lembar "${namaSheet}" tidak terbaca.`);
  return XLSX.utils.sheet_to_json(sheet, { header: 1, blankrows: false }) as unknown[][];
}

/**
 * Baca berkas CSV/TSV (dipisah koma, titik koma, atau tab).
 *
 * Ditulis sendiri, bukan memakai pustaka: berkas undangan sederhana, dan
 * pemisahnya harus dideteksi (Excel berbahasa Indonesia memakai titik koma).
 */
export function bacaCsv(teks: string): string[][] {
  const baris = teks.replace(/^\uFEFF/, '').split(/\r?\n/);
  const contoh = baris.slice(0, 5).join('\n');
  const pemisah = [';', ',', '\t']
    .map((p) => ({ p, n: contoh.split(p).length }))
    .sort((a, b) => b.n - a.n)[0].p;

  return baris.map((b) => uraiBarisCsv(b, pemisah));
}

/** Urai satu baris CSV dengan tanda kutip standar. */
export function uraiBarisCsv(baris: string, pemisah: string): string[] {
  const hasil: string[] = [];
  let sel = '';
  let dalamKutip = false;

  for (let i = 0; i < baris.length; i++) {
    const c = baris[i];
    if (dalamKutip) {
      if (c === '"') {
        if (baris[i + 1] === '"') {
          sel += '"';
          i++;
        } else {
          dalamKutip = false;
        }
      } else {
        sel += c;
      }
    } else if (c === '"') {
      dalamKutip = true;
    } else if (c === pemisah) {
      hasil.push(sel);
      sel = '';
    } else {
      sel += c;
    }
  }
  hasil.push(sel);
  return hasil;
}

// ---------------------------------------------------------------------------
// Impor multi-kolom (port `utils/excelParser.ts` repo stiker-nama-generator)
// ---------------------------------------------------------------------------

export interface ParsedSheetResult {
  fileName: string;
  sheetName: string;
  columns: { index: number; header: string; sampleCount: number }[];
  selectedColumnIndex: number;
  rawRows: string[][];
  items: StickerItem[];
}

function buildItemsFromColumn(rawRows: string[][], colIdx: number, startRow: number): StickerItem[] {
  const items: StickerItem[] = [];
  for (let r = startRow; r < rawRows.length; r++) {
    const cell = rawRows[r]?.[colIdx];
    const cleaned = cleanStickerText(cell ?? '');
    if (!cleaned) continue;
    items.push({
      id: `sticker-${r}-${items.length}`,
      rawText: cleaned,
      editedText: cleaned,
      originalIndex: items.length,
    });
  }
  return items;
}

/**
 * Ambil ulang daftar stiker dari kolom lain pada lembar yang sudah dibaca.
 * Baris header (bila dikenali) tidak ikut menjadi stiker.
 */
export function extractItemsForColumn(parsed: ParsedSheetResult, colIdx: number): StickerItem[] {
  const hasHeader = parsed.rawRows.length > 1;
  const firstCell = cleanStickerText(parsed.rawRows[0]?.[colIdx] ?? '');
  const looksLikeHeader =
    hasHeader && /^(nama|name|tamu|undangan|kepada|guest|no\.?)$/i.test(firstCell);
  const startRow =
    looksLikeHeader ||
    parsed.columns.some((c) => /^(nama|name|tamu|undangan|kepada|guest)$/i.test(c.header))
      ? 1
      : 0;
  return buildItemsFromColumn(parsed.rawRows, colIdx, startRow);
}

function bangunParsedSheet(
  rawRows: string[][],
  fileName: string,
  sheetName: string,
): ParsedSheetResult {
  if (rawRows.length === 0) {
    throw new Error('Sheet pertama kosong.');
  }

  const maxCols = rawRows.reduce((max, row) => Math.max(max, row.length), 0);
  const headerRow = rawRows[0] ?? [];

  const columns = Array.from({ length: maxCols }, (_, colIdx) => {
    const header = cleanStickerText(headerRow[colIdx] ?? '') || `Kolom ${colIdx + 1}`;
    let sampleCount = 0;
    for (let r = 1; r < rawRows.length; r++) {
      if (cleanStickerText(rawRows[r]?.[colIdx] ?? '')) {
        sampleCount++;
      }
    }
    return { index: colIdx, header, sampleCount };
  }).filter((col) => col.sampleCount > 0 || cleanStickerText(headerRow[col.index] ?? '') !== '');

  if (columns.length === 0) {
    throw new Error('Tidak ada kolom teks yang ditemukan di sheet pertama.');
  }

  // Deteksi kolom "Nama" (atau variasinya); bila tidak ada, kolom berisi teks terbanyak.
  const namaCol =
    columns.find((c) => /^nama(\s+tamu|\s+undangan)?$/i.test(c.header)) ??
    columns.find((c) => /nama|name|tamu|undangan/i.test(c.header)) ??
    columns.reduce((best, col) => (col.sampleCount > best.sampleCount ? col : best), columns[0]);

  const hasExplicitHeader =
    rawRows.length > 1 &&
    columns.some((c) =>
      /^(nama|name|tamu|undangan|kepada|guest|no\.?|alamat|keterangan)/i.test(c.header),
    );
  const startRow = hasExplicitHeader ? 1 : 0;
  const items = buildItemsFromColumn(rawRows, namaCol.index, startRow);

  return {
    fileName,
    sheetName,
    columns,
    selectedColumnIndex: namaCol.index,
    rawRows,
    items,
  };
}

/** Bangun hasil impor dari tabel dua dimensi (dipakai jalur CSV/TXT). */
export function parseTabelBuffer(
  tabel: unknown[][],
  fileName: string,
  sheetName = 'CSV',
): ParsedSheetResult {
  const rawRows: string[][] = tabel.map((row) =>
    (Array.isArray(row) ? row : []).map((cell) => String(cell ?? '')),
  );
  return bangunParsedSheet(rawRows, fileName, sheetName);
}

/**
 * Baca berkas XLSX/XLS dari buffer menjadi daftar stiker + info kolom.
 *
 * CATATAN SheetJS: `XLSX.read(..., { type: 'array' })` membutuhkan ArrayBuffer
 * asli; diberi Uint8Array ia diam-diam mengembalikan buku kerja kosong. Karena
 * itu buffer dinormalkan dulu ke ArrayBuffer murni.
 */
export async function parseWorkbookBuffer(
  buffer: ArrayBuffer | Uint8Array,
  fileName: string,
): Promise<ParsedSheetResult> {
  const XLSX = await import('xlsx');
  let data: ArrayBuffer;
  if (buffer instanceof Uint8Array) {
    data = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
  } else {
    data = buffer;
  }

  const workbook = XLSX.read(data, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('File tidak memiliki sheet yang dapat dibaca.');
  }
  const worksheet = workbook.Sheets[sheetName];
  if (!worksheet) throw new Error(`Sheet "${sheetName}" tidak bisa dibaca.`);

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: '',
    raw: false,
  });
  const rawRows: string[][] = matrix.map((row) =>
    (Array.isArray(row) ? row : []).map((cell) => String(cell ?? '')),
  );
  // `sheet_to_json` dengan blankrows default false bisa membuang baris kosong.
  return bangunParsedSheet(rawRows, fileName, sheetName);
}

/**
 * Buang nama kembar (case-insensitive, spasi dirapikan) sambil mempertahankan
 * kemunculan pertama. `originalIndex` dinomori ulang agar urutan tampilan rapat.
 */
export function saringNamaKembar(items: StickerItem[]): {
  unik: StickerItem[];
  duplikat: StickerItem[];
} {
  const terlihat = new Set<string>();
  const unik: StickerItem[] = [];
  const duplikat: StickerItem[] = [];
  for (const item of items) {
    const kunci = cleanStickerText(item.editedText).toLowerCase();
    if (kunci && terlihat.has(kunci)) {
      duplikat.push(item);
      continue;
    }
    if (kunci) terlihat.add(kunci);
    unik.push(item);
  }
  return {
    unik: unik.map((item, idx) => ({ ...item, originalIndex: idx })),
    duplikat,
  };
}
