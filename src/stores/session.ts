/**
 * Identitas pelanggan (nama + no. WhatsApp) dan sesi admin.
 *
 * Pelanggan tidak memakai kata sandi: kepemilikan pesanan dibuktikan dengan
 * nomor WhatsApp yang dipakai saat memesan. Sesi admin disimpan di
 * sessionStorage lewat klien API.
 */
import { ref } from 'vue';
import {
  api,
  ApiError,
  getAdminToken,
  getSavedCustomer,
  setAdminToken,
  setSavedCustomer,
} from '../lib/api';
import type { Order } from '../lib/types';

interface CustomerSession {
  name: string;
  wa: string;
}

const customer = ref<CustomerSession | null>(null);
const admin = ref<{ actor: string } | null>(null);

/** Sesi pelanggan aktif (null bila belum ada). Baca saja; pakai fungsi di bawah. */
export const customerSession = customer;
/** Sesi admin aktif (null bila belum masuk konsol). */
export const adminSession = admin;

export function initSession(): void {
  customer.value = getSavedCustomer();
  if (getAdminToken()) admin.value = { actor: 'admin' };
  void verifyAdminSession();
}

/**
 * Pastikan token lokal masih sah. Endpoint dashboard adalah satu-satunya
 * pemeriksaan token yang tersedia, jadi kegagalan 401 membuang sesi supaya
 * pengguna kembali ke layar login alih-alih menatap layar kosong.
 */
async function verifyAdminSession(): Promise<void> {
  if (!getAdminToken()) return;
  try {
    await api.adminDashboard();
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) invalidateAdminSession();
  }
}

export function signInCustomer(next: CustomerSession): void {
  customer.value = { name: next.name.trim(), wa: next.wa.trim() };
  setSavedCustomer(customer.value);
}

export function signOutCustomer(): void {
  customer.value = null;
  setSavedCustomer(null);
}

export function updateCustomerName(name: string): void {
  if (!customer.value) return;
  customer.value = { ...customer.value, name: name.trim() || customer.value.name };
  setSavedCustomer(customer.value);
}

export async function signInAdmin(password: string): Promise<{ token: string; actor: string }> {
  const res = await api.adminLogin(password);
  setAdminToken(res.token);
  admin.value = { actor: res.actor ?? 'admin' };
  return { token: res.token, actor: res.actor ?? 'admin' };
}

export async function bootstrapAdmin(password: string): Promise<{ token: string; actor: string }> {
  const res = await api.adminBootstrap(password);
  setAdminToken(res.token);
  admin.value = { actor: res.actor ?? 'admin' };
  return res;
}

export async function signOutAdmin(): Promise<void> {
  try {
    await api.adminLogout();
  } catch {
    // Token lokal tetap dibuang meski server tidak bisa dihubungi.
  }
  setAdminToken(null);
  admin.value = null;
}

/** Dipanggil bila server menolak token (kedaluwarsa / secret berubah). */
export function invalidateAdminSession(): void {
  setAdminToken(null);
  admin.value = null;
}

/** Simpan ringkasan pelanggan terakhir agar formulir berikutnya tidak kosong. */
export function rememberFromOrder(order: Pick<Order, 'name' | 'wa'>): void {
  if (!order?.name || !order?.wa) return;
  customer.value = { name: order.name, wa: order.wa };
  setSavedCustomer(customer.value);
}
