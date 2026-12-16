/**
 * Kemas beberapa berkas teks menjadi satu ZIP "store" (tanpa kompresi).
 *
 * Kenapa ditulis sendiri dan bukan `jszip`: berkasnya hanya beberapa SVG teks
 * (puluhan KB). ZIP "store" adalah header + data apa adanya, dan memakai
 * `fflate` (MIT, ±8 KB) sudah cukup tanpa menambah ketergantungan besar.
 *
 * Kalau kompresi benar-benar dibutuhkan nanti, cukup ganti `storeZip` dengan
 * `zipSync` dari pustaka yang sama.
 */
import { zipSync } from 'fflate';

/** Ubah beberapa berkas (nama -> isi teks) menjadi Blob ZIP. */
export function zipTeks(berkas: Record<string, string>): Blob {
  const isi: Record<string, Uint8Array> = {};
  const encoder = new TextEncoder();
  for (const [nama, teks] of Object.entries(berkas)) {
    isi[nama] = encoder.encode(teks);
  }
  const bytes = zipSync(isi, { level: 0 });
  return new Blob([bytes as BlobPart], { type: 'application/zip' });
}

/**
 * Unduh satu Blob dengan nama tertentu.
 *
 * Dipilih `a.download` + object URL (bukan `showSaveFilePicker`) agar jalan di
 * semua browser termasuk Safari iOS dan WebView WhatsApp.
 */
export function unduhBlob(blob: Blob, namaBerkas: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = namaBerkas;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  /* Beri waktu browser memulai unduhan sebelum URL dilepas. */
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
