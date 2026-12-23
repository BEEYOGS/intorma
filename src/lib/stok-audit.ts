/**
 * Validasi konsistensi mutasi stok (audit).
 *
 * Setiap perubahan stok (masuk/keluar/penyesuaian/reservasi/waste) harus
 * menghasilkan catatan mutasi dengan `previous + delta = next`. Modul ini
 * memeriksa konsistensi tersebut agar bug pencatatan (delta salah, arah
 * terbalik) terdeteksi sebelum data masuk laporan.
 */

import type { InventoryMovement } from './types';

export type TipeMutasi = 'in' | 'out' | 'adjust' | 'reserve' | 'waste' | 'release';

export interface CatatanMutasi {
  tipe: TipeMutasi;
  itemId: string;
  itemName: string;
  quantity: number; // besaran perubahan (positif untuk masuk, negatif untuk keluar)
  previousQuantity: number;
  newQuantity: number;
  actor?: string;
  note?: string;
  orderCode?: string;
}

export interface HasilValidasiMutasi {
  ok: boolean;
  errors: string[];
}

const TIPE_VALID: readonly TipeMutasi[] = ['in', 'out', 'adjust', 'reserve', 'waste', 'release'];

export function validasiMutasi(catatan: CatatanMutasi): HasilValidasiMutasi {
  const errors: string[] = [];
  if (!TIPE_VALID.includes(catatan.tipe)) errors.push(`tipe mutasi tidak dikenal: ${catatan.tipe}`);
  if (!catatan.itemId || !catatan.itemId.trim()) errors.push('itemId wajib diisi');
  if (!catatan.itemName || !catatan.itemName.trim()) errors.push('itemName wajib diisi');
  if (!Number.isFinite(catatan.quantity)) errors.push('quantity harus angka terbatas');
  if (!Number.isFinite(catatan.previousQuantity)) errors.push('previousQuantity harus angka terbatas');
  if (!Number.isFinite(catatan.newQuantity)) errors.push('newQuantity harus angka terbatas');
  // konsistensi aritmatika
  const selisih = Math.round((catatan.newQuantity - catatan.previousQuantity) * 1000) / 1000;
  const qty = Math.round(catatan.quantity * 1000) / 1000;
  // untuk in/out quantity adalah besaran; untuk adjust bisa positif/negatif
  const tipe = catatan.tipe;
  if (tipe === 'in' || tipe === 'release') {
    if (Math.abs(selisih - qty) > 1e-9) errors.push(`in/release: new-previous (${selisih}) != quantity (${qty})`);
    if (qty < 0) errors.push('in/release: quantity harus >= 0');
  } else if (tipe === 'out' || tipe === 'reserve' || tipe === 'waste') {
    if (Math.abs(selisih + qty) > 1e-9) errors.push(`${tipe}: new-previous (${selisih}) != -quantity (-${qty})`);
    if (qty < 0) errors.push(`${tipe}: quantity harus >= 0`);
  } else if (tipe === 'adjust') {
    if (Math.abs(selisih - qty) > 1e-9) errors.push(`adjust: new-previous (${selisih}) != quantity (${qty})`);
  }
  // stok tidak boleh negatif setelah mutasi (kecuali adjust yang mungkin koreksi)
  if (catatan.newQuantity < 0 && tipe !== 'adjust') {
    errors.push('stok baru tidak boleh negatif');
  }
  return { ok: errors.length === 0, errors };
}

export function ringkasMutasi(catatan: CatatanMutasi): string {
  // Tampilkan selisih saldo yang benar-benar tercatat (bukan besaran `quantity`),
  // supaya baris yang arahnya salah langsung terlihat: OUT yang menambah saldo
  // akan tampil positif.
  const selisih = Math.round((catatan.newQuantity - catatan.previousQuantity) * 1000) / 1000;
  return `${catatan.tipe.toUpperCase()} ${catatan.itemName}: ${catatan.previousQuantity} -> ${catatan.newQuantity} (${selisih >= 0 ? '+' : ''}${selisih})${catatan.orderCode ? ` [${catatan.orderCode}]` : ''}`;
}

export interface TemuanMutasi {
  movement: InventoryMovement;
  errors: string[];
  ringkasan: string;
}

export interface LaporanMutasi {
  total: number;
  konsisten: number;
  temuan: TemuanMutasi[];
  ok: boolean;
}

/**
 * Periksa deretan catatan mutasi stok yang tersimpan.
 *
 * `validasiMutasi` memeriksa satu catatan; fungsi ini memakainya untuk seluruh
 * riwayat sehingga baris lama yang rusak (mis. ditulis versi kode yang salah
 * menghitung delta) bisa ditemukan sebelum dipakai di laporan.
 */
export function auditMutasi(movements: InventoryMovement[]): LaporanMutasi {
  const temuan: TemuanMutasi[] = [];
  for (const movement of movements) {
    const catatan: CatatanMutasi = {
      tipe: movement.type,
      itemId: movement.item_id,
      itemName: movement.item_name,
      quantity: movement.quantity,
      previousQuantity: movement.previous_quantity,
      newQuantity: movement.new_quantity,
      actor: movement.actor,
      note: movement.note,
      orderCode: movement.order_code ?? undefined,
    };
    const hasil = validasiMutasi(catatan);
    if (!hasil.ok) {
      temuan.push({ movement, errors: hasil.errors, ringkasan: ringkasMutasi(catatan) });
    }
  }
  return {
    total: movements.length,
    konsisten: movements.length - temuan.length,
    temuan,
    ok: temuan.length === 0,
  };
}
