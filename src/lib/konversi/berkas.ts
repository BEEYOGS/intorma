/**
 * Baca satu berkas unggahan menjadi tabel untuk halaman Konversi Data.
 *
 * Dipisah dari halaman supaya perilakunya bisa diuji sungguhan di Node:
 * XLSX/XLS lewat SheetJS, CSV/JSON/HTML/Markdown/TSV/TXT lewat `teksKeTabel`,
 * dan PDF/gambar ditolak lebih awal dengan pesan OCR yang jelas. Semua
 * pemrosesan terjadi di browser pemanggil; tidak ada jaringan.
 */
import {
  pesanTidakDidukung,
  sheetKeTabel,
  teksKeTabel,
  type Tabel,
} from './ke-tabel';

/** Nama berkas dasar yang aman untuk unduhan (tanpa ekstensi). */
export function namaDasar(nama: string): string {
  const bersih = String(nama ?? '')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return bersih || 'data';
}

/** Susun tabel menjadi CSV (BOM UTF-8, CRLF, kutip standar). */
export function keCsv(tabel: Tabel): string {
  const baris = (tabel.header.length ? [tabel.header, ...tabel.baris] : tabel.baris).map((row) =>
    row
      .map((sel) => {
        const s = String(sel ?? '');
        return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      })
      .join(','),
  );
  // BOM agar Excel Windows membaca UTF-8 dengan benar.
  return '\uFEFF' + baris.join('\r\n');
}

/** Bentuk minimal berkas yang dibutuhkan (File browser memenuhinya). */
export interface BerkasSumber {
  name: string;
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
}

/**
 * Baca berkas apa pun yang didukung menjadi tabel.
 *
 * `type: 'buffer'` + Uint8Array dipilih karena terbukti membaca ArrayBuffer,
 * Uint8Array, dan Node Buffer pada xlsx 0.20.3 (lihat `impor-nama.ts`).
 * `raw: false` mempertahankan format sel (mis. nol di depan nomor telepon)
 * sebagai teks agar tidak berubah menjadi notasi ilmiah.
 */
export async function bacaBerkasData(berkas: BerkasSumber): Promise<Tabel> {
  const ext = berkas.name.toLowerCase().split('.').pop() ?? '';
  const tidakDidukung = pesanTidakDidukung(berkas.name);
  if (tidakDidukung) throw new Error(tidakDidukung);

  if (ext === 'xlsx' || ext === 'xls') {
    const XLSX = await import('xlsx');
    const buffer = await berkas.arrayBuffer();
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const wb = XLSX.read(bytes, { type: 'buffer' });
    const sheetName = wb.SheetNames[0];
    if (!sheetName) throw new Error('Berkas spreadsheet kosong (tidak ada sheet).');
    const sheet = wb.Sheets[sheetName];
    if (!sheet) throw new Error(`Lembar "${sheetName}" tidak terbaca.`);
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: false,
      blankrows: false,
    }) as unknown[][];
    const hasil = sheetKeTabel(rows);
    if (!hasil.ok) throw new Error(hasil.error);
    return hasil.tabel;
  }

  const teks = await berkas.text();
  const hasil = teksKeTabel(teks);
  if (!hasil.ok) throw new Error(hasil.error);
  return hasil.tabel;
}
