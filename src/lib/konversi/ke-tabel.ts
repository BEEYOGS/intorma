/**
 * Ubah isi berkas apa pun menjadi tabel, lalu ke Excel/CSV.
 *
 * Prinsipnya jujur soal batas: yang bisa dibaca di browser tanpa server adalah
 * teks terstruktur (CSV/TSV/TXT, JSON, tabel HTML, tabel Markdown) dan berkas
 * spreadsheet (XLSX/XLS lewat SheetJS). PDF dan gambar TIDAK bisa diubah menjadi
 * teks tanpa OCR, jadi keduanya dilaporkan sebagai tidak didukung dengan pesan
 * yang jelas, bukan hasil kosong yang membingungkan.
 *
 * Fungsi di sini murni (tanpa DOM) supaya bisa diuji tanpa browser; halaman
 * hanya menangani berkas dan unduhan.
 */

/** Satu tabel hasil deteksi. `baris` selalu larik sel teks.**/
export interface Tabel {
  /** Nama kolom bila terdeteksi (mis. header CSV); kosong bila tidak ada. */
  header: string[];
  /** Isi data (tanpa header bila `adaHeader`). */
  baris: string[][];
  /** Sumber yang terdeteksi, untuk ditampilkan ke pengguna. */
  jenis: 'csv' | 'tsv' | 'json' | 'html' | 'markdown' | 'teks' | 'xlsx';
  /** Catatan/peringatan yang perlu ditampilkan (dipotong, digabung, dsb). */
  catatan: string[];
}

export type HasilKonversi =
  | { ok: true; tabel: Tabel }
  | { ok: false; error: string };

/** Batas sel per tabel agar browser tidak macet pada berkas raksasa. */
export const MAKS_BARIS = 20_000;
export const MAKS_KOLOM = 200;

const MAKS_PANJANG_SEL = 32_000;

/** Potong sel yang sangat panjang agar pratinjau dan Excel tetap wajar. */
function rapikanSel(nilai: unknown): string {
  const teks = String(nilai ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim();
  return teks.length > MAKS_PANJANG_SEL ? `${teks.slice(0, MAKS_PANJANG_SEL)}…` : teks;
}

/**
 * Samakan jumlah kolom setiap baris.
 *
 * `lebarMin` adalah jumlah kolom header: tanpa itu, tabel yang baris datanya
 * lebih pendek dari headernya (umum pada CSV dan spreadsheet) akan kehilangan
 * kolom kosong di akhir — dan di Excel kolom itu tidak akan ada sama sekali.
 */
function ratakan(
  rows: string[][],
  lebarMin = 0,
): { baris: string[][]; kolom: number; dipotong: number } {
  let kolom = lebarMin;
  for (const row of rows.slice(0, MAKS_BARIS)) kolom = Math.max(kolom, row.length);
  kolom = Math.min(kolom, MAKS_KOLOM);
  const dipotong = Math.max(0, rows.length - MAKS_BARIS);
  const baris = rows.slice(0, MAKS_BARIS).map((row) => {
    const hasil = row.slice(0, kolom).map(rapikanSel);
    while (hasil.length < kolom) hasil.push('');
    return hasil;
  });
  return { baris, kolom, dipotong };
}

/**
 * Tebak pemisah dari beberapa baris pertama.
 * Titik koma didahulukan saat seri: Excel berbahasa Indonesia menyimpan CSV
 * dengan `;`, sedangkan koma lazim pada ekspor lain.
 */
export function deteksiPemisah(teks: string): string {
  const contoh = teks
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((baris) => baris.trim())
    .slice(0, 5)
    .join('\n');
  if (!contoh) return ',';
  const kandidat = ['\t', ';', ',', '|'];
  let terbaik = { p: ',', n: 0 };
  for (const p of kandidat) {
    // Hitung kolom pada baris yang punya pemisah terbanyak, bukan total:
    // satu sel berisi koma tidak boleh mengalahkan pemisah yang konsisten.
    const jumlah = contoh
      .split(/\r?\n/)
      .map((baris) => uraiBaris(baris, p).length)
      .sort((a, b) => b - a)[0];
    if (jumlah > terbaik.n) terbaik = { p, n: jumlah };
  }
  return terbaik.n > 1 ? terbaik.p : ',';
}

/** Urai satu baris ber-kutip standar (CSV/TSV). */
export function uraiBaris(baris: string, pemisah: string): string[] {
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

/** Tebak apakah baris pertama adalah header (berbeda bentuk dari baris data). */
export function sepertiHeader(baris: string[]): boolean {
  const isi = baris.filter((sel) => sel.trim());
  if (!isi.length) return false;
  // Header hampir selalu tanpa angka murni dan pendek.
  const angka = isi.filter((sel) => /^-?\d+([.,]\d+)?$/.test(sel.trim())).length;
  const panjang = isi.every((sel) => sel.trim().length <= 60);
  return angka === 0 && panjang;
}

/** Susun hasil akhir dari header + data mentah. */
function rangkai(
  headerMentah: string[],
  dataMentah: string[][],
  jenis: Tabel['jenis'],
  catatan: string[],
  pesanKosong = 'Tidak ada baris data.',
): HasilKonversi {
  const header = headerMentah.map(rapikanSel);
  const { baris, kolom, dipotong } = ratakan(dataMentah, header.length);
  const semua = [...catatan];
  if (dipotong > 0) semua.push(`${dipotong} baris terakhir dilewati (batas ${MAKS_BARIS} baris).`);
  if (kolom > MAKS_KOLOM) semua.push(`Dipotong menjadi ${MAKS_KOLOM} kolom pertama.`);
  if (!baris.length) return { ok: false, error: pesanKosong };
  return { ok: true, tabel: { header, baris, jenis, catatan: semua } };
}

function dariDelimited(teks: string, pemisah: string, jenis: Tabel['jenis']): HasilKonversi {
  const rows = teks
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((baris) => uraiBaris(baris, pemisah))
    .filter((row) => row.some((sel) => sel.trim()));
  if (!rows.length) return { ok: false, error: 'Berkas tidak memuat baris data.' };

  const adaHeader = sepertiHeader(rows[0]);
  const header = adaHeader ? rows[0] : [];
  const data = adaHeader ? rows.slice(1) : rows;
  return rangkai(header, data, jenis, [], 'Hanya ada baris judul; tidak ada data.');
}

function dariJson(teks: string): HasilKonversi {
  let data: unknown;
  try {
    data = JSON.parse(teks);
  } catch {
    return { ok: false, error: 'Isi terlihat seperti JSON tetapi tidak bisa dibaca.' };
  }
  const catatan: string[] = [];
  const larik = Array.isArray(data)
    ? data
    : Array.isArray((data as { data?: unknown })?.data)
      ? (data as { data: unknown[] }).data
      : null;

  if (!larik) {
    // Satu objek: jadikan tabel kunci/nilai.
    if (!data || typeof data !== 'object') {
      return { ok: false, error: 'JSON tidak berisi larik atau objek yang bisa dijadikan tabel.' };
    }
    const rows = Object.entries(data as Record<string, unknown>).map(([k, v]): string[] => [
      k,
      typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v ?? ''),
    ]);
    catatan.push('Objek tunggal diubah menjadi tabel kunci/nilai.');
    return rangkai(['kunci', 'nilai'], rows, 'json', catatan, 'JSON tidak memuat baris data.');
  }

  if (larik.every((e) => Array.isArray(e))) {
    const rows = (larik as unknown[][]).map((e) =>
      e.map((sel) => (typeof sel === 'object' && sel !== null ? JSON.stringify(sel) : String(sel ?? ''))),
    );
    const adaHeader = rows.length > 0 && sepertiHeader(rows[0]);
    return rangkai(
      adaHeader ? rows[0] : [],
      adaHeader ? rows.slice(1) : rows,
      'json',
      catatan,
      'JSON tidak memuat baris data.',
    );
  }

  if (larik.every((e) => e && typeof e === 'object')) {
    // Larik objek: gabungkan seluruh kunci agar kolom tidak hilang.
    const kunci: string[] = [];
    for (const obj of larik as Record<string, unknown>[]) {
      for (const k of Object.keys(obj)) if (!kunci.includes(k)) kunci.push(k);
    }
    const rows = (larik as Record<string, unknown>[]).map((obj) =>
      kunci.map((k) => {
        const v = obj[k];
        if (v === undefined || v === null) return '';
        return typeof v === 'object' ? JSON.stringify(v) : String(v);
      }),
    );
    return rangkai(kunci, rows, 'json', catatan, 'JSON tidak memuat baris data.');
  }

  catatan.push('Larik berisi nilai tunggal; dibuat satu kolom.');
  return rangkai(
    ['nilai'],
    larik.map((e): string[] => [String(e ?? '')]),
    'json',
    catatan,
    'JSON tidak memuat baris data.',
  );
}

const ENTITAS: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

export function lepasEntitasHtml(teks: string): string {
  return teks
    .replace(/&#(\d+);/g, (_, kode) => String.fromCodePoint(Number(kode)))
    .replace(/&#x([0-9a-f]+);/gi, (_, kode) => String.fromCodePoint(parseInt(kode, 16)))
    .replace(/&([a-z]+);/gi, (utuh, nama) => ENTITAS[nama.toLowerCase()] ?? utuh);
}

function teksSel(html: string): string {
  return lepasEntitasHtml(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

/** Tabel HTML pertama pada teks (dipakai untuk menyimpan halaman web / email). */
export function dariHtml(teks: string): HasilKonversi {
  const tabel = /<table[\s\S]*?<\/table>/i.exec(teks);
  if (!tabel) return { ok: false, error: 'Tidak ada <table> di berkas HTML ini.' };
  const rows: string[][] = [];
  for (const tr of tabel[0].match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
    const sel = [...tr.matchAll(/<(td|th)[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => teksSel(m[2]));
    if (sel.length) rows.push(sel);
  }
  if (!rows.length) return { ok: false, error: 'Tabel HTML tidak berisi baris.' };
  return rangkai(rows[0], rows.slice(1), 'html', [
    'Diambil tabel pertama dari berkas HTML.',
  ], 'Tabel HTML tidak berisi baris data.');
}

/** Tabel Markdown (`| a | b |` diikuti baris pemisah `|---|---|`). */
export function dariMarkdown(teks: string): HasilKonversi {
  const lines = teks.split(/\r?\n/);
  const mulai = lines.findIndex((baris, i) => {
    const berikut = lines[i + 1] ?? '';
    return (
      /^\s*\|.*\|\s*$/.test(baris) &&
      /^\s*\|?[\s:|-]+\|?\s*$/.test(berikut) &&
      berikut.includes('-')
    );
  });
  if (mulai < 0) return { ok: false, error: 'Tidak ada tabel Markdown.' };
  const urai = (baris: string) =>
    baris
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((sel) => sel.trim());
  const header = urai(lines[mulai]);
  const rows: string[][] = [];
  for (let i = mulai + 2; i < lines.length; i++) {
    if (!/^\s*\|.*\|\s*$/.test(lines[i])) break;
    rows.push(urai(lines[i]));
  }
  return rangkai(header, rows, 'markdown', [], 'Tabel Markdown tidak berisi baris data.');
}

/**
 * Deteksi otomatis dari teks apa pun.
 * Urutan penting: Markdown & HTML sebelum CSV, karena keduanya memuat koma
 * dan pemisah lain yang bisa salah ditebak sebagai CSV.
 */
export function teksKeTabel(teks: string): HasilKonversi {
  const bersih = teks.replace(/^\uFEFF/, '').trim();
  if (!bersih) return { ok: false, error: 'Berkas kosong.' };

  if (bersih.startsWith('{') || bersih.startsWith('[')) {
    const json = dariJson(bersih);
    if (json.ok) return json;
    // Bukan JSON sah: lanjut mencoba format lain.
  }
  if (/<table[\s>]/i.test(bersih)) {
    const html = dariHtml(bersih);
    if (html.ok) return html;
  }
  if (/^\s*\|.*\|/m.test(bersih) && /\|\s*-{2,}/.test(bersih)) {
    const md = dariMarkdown(bersih);
    if (md.ok) return md;
  }

  const pemisah = deteksiPemisah(bersih);
  const jenis: Tabel['jenis'] =
    pemisah === '\t' ? 'tsv' : pemisah === ',' || pemisah === ';' ? 'csv' : 'teks';
  return dariDelimited(bersih, pemisah, jenis);
}

/** Baca spreadsheet (XLSX/XLS) yang sudah diurai SheetJS menjadi tabel. */
export function sheetKeTabel(rows: unknown[][], catatan: string[] = []): HasilKonversi {
  const bersih = rows
    .map((row) => (Array.isArray(row) ? row : [row]))
    .map((row) => row.map((sel) => (sel === null || sel === undefined ? '' : String(sel))))
    .filter((row) => row.some((sel) => sel.trim()));
  if (!bersih.length) return { ok: false, error: 'Spreadsheet tidak memuat data.' };
  const adaHeader = sepertiHeader(bersih[0]);
  return rangkai(
    adaHeader ? bersih[0] : [],
    adaHeader ? bersih.slice(1) : bersih,
    'xlsx',
    catatan,
    'Spreadsheet tidak memuat data.',
  );
}

/** Pesan untuk jenis berkas yang tidak bisa dibaca tanpa OCR. */
export function pesanTidakDidukung(nama: string): string | null {
  const ext = (nama.split('.').pop() ?? '').toLowerCase();
  if (ext === 'pdf') {
    return 'PDF belum bisa diubah: butuh OCR/ekstraksi teks yang tidak tersedia di browser. Ekspor PDF-nya menjadi CSV/XLSX dari sumber aslinya.';
  }
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'heic'].includes(ext)) {
    return 'Gambar belum bisa diubah: butuh OCR. Tempel teksnya dulu, lalu berkas teks apa pun bisa dikonversi di sini.';
  }
  return null;
}

/** Nama berkas unduhan dari nama asli. */
export function namaUnduhan(nama: string, ekstensi: 'xlsx' | 'csv'): string {
  const dasar =
    (nama.replace(/\.[^.]+$/, '') || 'data')
      .normalize('NFKD')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .toLowerCase()
      .slice(0, 60) || 'data';
  return `${dasar}.${ekstensi}`;
}
