/**
 * F-3: portal pelanggan tidak boleh menerima dokumen Order mentah.
 *
 * Membuktikan dua arah sekaligus:
 *  1. field kerja internal studio tidak ikut terkirim;
 *  2. data yang MEMANG dipakai halaman pelanggan tetap ada (agar perbaikan
 *     keamanan tidak diam-diam merusak UI lacak/nota).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { toCustomerPortalOrder, type CustomerPortalOrder } from './customer';
import type { FieldStatus, Order, OrderStatus } from './types';

function makeOrder(): Order {
  return {
    id: 1,
    code: 'INT-121224001',
    service_id: 'banner',
    service_label: 'Spanduk',
    category: 'cetak' as Order['category'],
    name: 'Budi',
    wa: '081234567890',
    brief: 'Spanduk promo',
    file_link: 'https://drive.example/x',
    file_name: 'logo.png',
    qty: 2,
    width_cm: 300,
    height_cm: 100,
    unit_label: 'm2',
    unit_rate: 25000,
    subtotal: 750000,
    discount_amount: 0,
    promo_code: '',
    price: 750000,
    paid: false,
    payment_status: 'menunggu' as Order['payment_status'],
    payment_proof_note: 'transfer bca',
    payment_proof_at: '2026-01-01T00:00:00.000Z',
    status: 'desain' as OrderStatus,
    deadline_at: '2026-01-10T00:00:00.000Z',
    admin_note: 'Revisi warna hijau',
    cancel_requested_at: null,
    cancel_reason: 'Stok habis',
    snapshot: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-02T00:00:00.000Z',
    qc: {
      status: 'lolos',
      note: 'warna aman',
      waste_qty: null,
      waste_unit: '',
      waste_note: '',
      checked_at: null,
      rework_count: 1,
    },
    workflow: {
      design_stage: 'revisi',
      designer: 'Rina',
      spk_no: 'SPK-99',
      folder_url: 'https://drive.example/folder',
      design_note: 'catatan desainer',
      preflight_note: 'cek bahan',
      verified_by: 'admin',
      verified_at: '2026-01-03T00:00:00.000Z',
      history: [],
      updated_at: '2026-01-03T00:00:00.000Z',
      field: {
        enabled: true,
        status: 'belum' as FieldStatus,
        scheduled_at: null,
        crew: 'Tim A',
        address: 'Jl. Mawar 1',
        contact_name: 'Budi',
        note: '',
        before_url: '',
        after_url: '',
        signature: '',
        completed_at: null,
      },
    },
  };
}

/** Ubah objek Order menjadi bentuk bebas untuk diperiksa kunci-kuncinya. */
function asRecord(order: CustomerPortalOrder): Record<string, unknown> {
  return order as unknown as Record<string, unknown>;
}

test('F-3: qc, workflow, dan production_tasks tidak terkirim ke pelanggan', () => {
  const projected = asRecord(toCustomerPortalOrder(makeOrder()));
  for (const secret of ['qc', 'workflow', 'production_tasks', 'internal_note']) {
    assert.equal(secret in projected, false, `field internal bocor: ${secret}`);
  }
  // Tidak ada jejak nilai internal.
  const json = JSON.stringify(projected);
  assert.equal(json.includes('Rina'), false, 'nama desainer bocor');
  assert.equal(json.includes('SPK-99'), false, 'nomor SPK bocor');
  assert.equal(json.includes('catatan desainer'), false, 'catatan desain bocor');
});

test('F-3: data yang dipakai UI pelanggan tetap lengkap', () => {
  const projected = toCustomerPortalOrder(makeOrder());
  // TrackPage: harga, bukti bayar, catatan studio, alasan pembatalan.
  assert.equal(projected.price, 750000);
  assert.equal(projected.payment_proof_note, 'transfer bca');
  assert.equal(projected.admin_note, 'Revisi warna hijau', 'admin_note memang ditampilkan sebagai Catatan Studio');
  assert.equal(projected.cancel_reason, 'Stok habis');
  assert.equal(projected.status, 'desain');
  assert.equal(projected.deadline_at, '2026-01-10T00:00:00.000Z');
  // NotaPage: nomor pesanan + ukuran.
  assert.equal(projected.code, 'INT-121224001');
  assert.equal(projected.width_cm, 300);
  assert.equal(projected.qty, 2);
});

test('F-3: proyeksi tetap aman bila field opsional tidak ada', () => {
  const minimal = {
    ...makeOrder(),
    file_name: undefined,
    payment_proof_note: undefined,
    cancel_reason: undefined,
  };
  const projected = asRecord(toCustomerPortalOrder(minimal));
  assert.equal('qc' in projected, false);
  assert.equal(projected.code, 'INT-121224001');
});
