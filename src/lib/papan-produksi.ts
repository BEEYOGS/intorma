/**
 * Pembantu papan produksi (kanban): pengurutan dan pengelompokan SPK.
 *
 * Papan produksi menampilkan antrean SPK siap produksi, diurutkan berdasarkan
 * prioritas (urgent lebih dulu), lalu tenggat (lebih dekat lebih dulu), lalu
 * tanggal dibuat (FIFO). Modul ini murni agar bisa diuji tanpa DOM.
 */

import type { Order } from './types';

export type PrioritasSpk = 'urgent' | 'tinggi' | 'normal' | 'rendah';

export interface ItemPapan {
  code: string;
  stage: string;
  priority: PrioritasSpk;
  dueAt: string | null; // ISO date
  createdAt: string; // ISO date
  machine?: string;
}

const BOBOT_PRIORITAS: Record<PrioritasSpk, number> = {
  urgent: 0,
  tinggi: 1,
  normal: 2,
  rendah: 3,
};

/** Status yang sudah tidak dihitung terlambat (dua kosakata: papan umum & Order). */
const STATUS_TUNTAS = new Set(['done', 'cancelled', 'selesai', 'batal']);

export function prioritasValid(p: string): p is PrioritasSpk {
  return p === 'urgent' || p === 'tinggi' || p === 'normal' || p === 'rendah';
}

function bobotPrioritas(p: string): number {
  return prioritasValid(p) ? BOBOT_PRIORITAS[p] : 2;
}

/** Tanggal rusak/kosong dianggap paling akhir, bukan NaN yang merusak urutan. */
function waktuMs(nilai: string | null | undefined): number {
  if (!nilai) return Number.POSITIVE_INFINITY;
  const ms = Date.parse(nilai);
  return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
}

/** Mengubah pesanan menjadi item papan tanpa mengubah kontrak Order. */
export function itemPapanDariOrder(
  order: Pick<Order, 'code' | 'status' | 'priority' | 'deadline_at' | 'created_at'>,
): ItemPapan {
  return {
    code: order.code,
    stage: order.status,
    priority: order.priority === 'urgent' ? 'urgent' : 'normal',
    dueAt: order.deadline_at ?? null,
    createdAt: order.created_at,
  };
}

export function urutkanPapan(items: ItemPapan[]): ItemPapan[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const pa = bobotPrioritas(a.item.priority);
      const pb = bobotPrioritas(b.item.priority);
      if (pa !== pb) return pa - pb;
      const da = waktuMs(a.item.dueAt);
      const db = waktuMs(b.item.dueAt);
      if (da !== db) return da - db;
      const ca = waktuMs(a.item.createdAt);
      const cb = waktuMs(b.item.createdAt);
      if (ca !== cb) return ca - cb;
      if (a.item.code !== b.item.code) return a.item.code < b.item.code ? -1 : 1;
      return a.index - b.index;
    })
    .map(({ item }) => item);
}

export function kelompokkanPerTahap(items: ItemPapan[]): Record<string, ItemPapan[]> {
  const out: Record<string, ItemPapan[]> = {};
  for (const it of items) {
    (out[it.stage] ??= []).push(it);
  }
  for (const k of Object.keys(out)) {
    out[k] = urutkanPapan(out[k]);
  }
  return out;
}

export function hitungTerlambat(items: ItemPapan[], now: Date = new Date()): number {
  const batas = now.getTime();
  return items.filter((it) => {
    if (STATUS_TUNTAS.has(it.stage)) return false;
    if (!it.dueAt) return false;
    const due = Date.parse(it.dueAt);
    return Number.isFinite(due) && due < batas;
  }).length;
}
