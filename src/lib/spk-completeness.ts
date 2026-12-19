/**
 * Penjaga: SPK belum lengkap tidak dapat dikirim.
 *
 * Sebuah SPK (Surat Perintah Kerja) hanya boleh dikirim ke produksi bila
 * field wajib terisi: kode, nama pelanggan, daftar item, jumlah, tenggat.
 * Modul ini murni agar bisa diuji.
 */

export interface SpkDraft {
  code?: string;
  customerName?: string;
  items?: Array<{ name: string; qty: number }>;
  deadline?: string | null;
  machine?: string | null;
}

export interface HasilKelengkapan {
  lengkap: boolean;
  kurang: string[];
}

export function cekKelengkapanSpk(spk: SpkDraft): HasilKelengkapan {
  const kurang: string[] = [];
  if (!spk.code || !spk.code.trim()) kurang.push('kode SPK');
  if (!spk.customerName || !spk.customerName.trim()) kurang.push('nama pelanggan');
  if (!Array.isArray(spk.items) || spk.items.length === 0) kurang.push('daftar item');
  else {
    for (const it of spk.items) {
      if (!it.name || !it.name.trim()) kurang.push('nama item');
      if (!Number.isFinite(it.qty) || it.qty <= 0) kurang.push('jumlah item');
    }
  }
  if (!spk.deadline) kurang.push('tenggat');
  return { lengkap: kurang.length === 0, kurang: Array.from(new Set(kurang)) };
}
