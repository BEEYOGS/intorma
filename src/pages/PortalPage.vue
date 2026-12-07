<script setup lang="ts">
/**
 * Portal pelanggan.
 *
 * Pelanggan tidak memakai kata sandi: memasukkan nomor WhatsApp membuka semua
 * pesanan yang pernah dibuat dengan nomor itu. Identitas disimpan di perangkat
 * agar halaman lacak langsung terbuka tanpa mengetik ulang.
 */
import { computed, onMounted, ref } from 'vue';
import { ArrowRight, LogOut, MessageCircle, Search, ShoppingBag } from '@lucide/vue';
import AppLink from '../shell/AppLink.vue';
import Badge from '../components/ui/Badge.vue';
import Button from '../components/ui/Button.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import Field from '../components/ui/Field.vue';
import Input from '../components/ui/Input.vue';
import Skeleton from '../components/ui/Skeleton.vue';
import StatusBadge from '../components/ui/StatusBadge.vue';
import { api, ApiError } from '../lib/api';
import { push } from '../lib/router';
import { notify, errorMessage } from '../stores/toast';
import { bootstrapData } from '../stores/bootstrap';
import { customerSession, signInCustomer, signOutCustomer, updateCustomerName } from '../stores/session';
import { formatWaDisplay, normalizeWA, rupiah, tanggal, tanggalJam, waHref } from '../lib/format';
import type { Order } from '../lib/types';

const settings = computed(() => bootstrapData().value.settings);

const waInput = ref(customerSession.value?.wa ?? '');
const nameInput = ref(customerSession.value?.name ?? '');
const editingName = ref(false);

const orders = ref<Order[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);
const notice = ref<string | null>(null);
const searched = ref(false);

const activeOrders = computed(() => orders.value.filter((order) => order.status !== 'selesai' && order.status !== 'batal'));
const doneOrders = computed(() => orders.value.filter((order) => order.status === 'selesai'));
const totalPaid = computed(() => orders.value.filter((order) => order.paid).reduce((sum, order) => sum + (order.price ?? 0), 0));
const totalDue = computed(() => orders.value.filter((order) => !order.paid && order.status !== 'batal').reduce((sum, order) => sum + (order.price ?? 0), 0));

async function openPortal() {
  const wa = normalizeWA(waInput.value);
  if (wa.length < 9) {
    error.value = 'Nomor WhatsApp belum valid.';
    return;
  }
  loading.value = true;
  error.value = null;
  notice.value = null;
  try {
    const result = await api.customerAuth(wa);
    orders.value = result.orders;
    searched.value = true;
    notice.value = result.notice ?? null;
    signInCustomer({ name: result.customer.name || nameInput.value, wa: result.customer.wa });
    waInput.value = result.customer.wa;
    nameInput.value = result.customer.name;
  } catch (cause) {
    orders.value = [];
    searched.value = false;
    if (cause instanceof ApiError && cause.status === 404) {
      error.value = 'Tidak ada pesanan untuk nomor ini. Periksa kembali atau buat pesanan baru.';
    } else {
      error.value = errorMessage(cause);
    }
  } finally {
    loading.value = false;
  }
}

function saveName() {
  if (!customerSession.value) return;
  const trimmed = nameInput.value.trim();
  if (trimmed.length < 2) {
    notify.error('Nama terlalu pendek');
    return;
  }
  updateCustomerName(trimmed);
  editingName.value = false;
  notify.success('Nama diperbarui');
}

function signOut() {
  signOutCustomer();
  orders.value = [];
  searched.value = false;
  waInput.value = '';
  nameInput.value = '';
  notify.info('Keluar dari portal');
}

function openOrder(code: string) {
  push('/lacak/' + code);
}

// Pelanggan yang sudah pernah masuk langsung melihat daftar pesanannya;
// tombol "Muat pesanan" hanya menjadi jalan keluar bila pemuatan gagal.
onMounted(() => {
  if (customerSession.value) void openPortal();
});

function chat() {
  const number = settings.value?.waNumber;
  if (!number) return;
  window.open(waHref(number, 'Halo studio, saya ingin bertanya soal pesanan saya.'), '_blank', 'noopener');
}
</script>
<template>
  <div class="portal-page">
    <header class="portal-head">
      <h1 class="portal-title">Portal pelanggan</h1>
      <p class="portal-sub">Masuk dengan nomor WhatsApp untuk melihat semua pesananmu.</p>
    </header>

    <section v-if="!customerSession" class="login-card">
      <div class="login-copy">
        <h2 class="login-title">Tanpa kata sandi</h2>
        <p class="login-text">
          Kami memakai nomor WhatsApp yang kamu isi saat memesan. Tidak ada akun yang perlu dibuat, tidak ada
          data yang kami minta lebih dari itu.
        </p>
      </div>
      <form class="login-form" @submit.prevent="openPortal">
        <Field label="Nomor WhatsApp" :error="error" hint="Contoh: 0812xxxxxxx atau +62 812-xxxx-xxxx">
          <Input v-model="waInput" type="tel" placeholder="0812xxxxxxx" autocomplete="tel" />
        </Field>
        <Button variant="primary" type="submit" :loading="loading">Buka portal</Button>
      </form>
    </section>

    <template v-else>
      <section class="who-card">
        <div class="who-main">
          <span class="avatar" aria-hidden="true">{{ customerSession.name.charAt(0).toUpperCase() || '?' }}</span>
          <div class="who-text">
            <template v-if="!editingName">
              <span class="who-name">{{ customerSession.name || 'Pelanggan' }}</span>
            </template>
            <input v-else v-model="nameInput" class="who-input" @keydown.enter="saveName" />
            <span class="who-wa">{{ formatWaDisplay(customerSession.wa) }}</span>
          </div>
        </div>
        <div class="who-actions">
          <Button v-if="!editingName" variant="ghost" size="sm" @click="editingName = true">Ubah nama</Button>
          <template v-else>
            <Button variant="ghost" size="sm" @click="editingName = false">Batal</Button>
            <Button variant="primary" size="sm" @click="saveName">Simpan</Button>
          </template>
          <Button variant="ghost" size="sm" :icon-left="LogOut" @click="signOut">Keluar</Button>
        </div>
      </section>

      <div v-if="loading" class="portal-loading">
        <Skeleton :height="80" />
        <Skeleton :height="160" />
      </div>

      <p v-else-if="error" class="portal-error" role="alert">{{ error }}</p>

      <p v-else-if="notice" class="portal-notice">{{ notice }}</p>

      <template v-else-if="!searched">
        <EmptyState
          title="Buka daftar pesananmu"
          description="Tekan tombol di bawah untuk memuat semua pesanan yang dibuat dengan nomor ini."
        />
        <Button variant="secondary" :icon-left="Search" :loading="loading" @click="openPortal">Muat pesanan</Button>
      </template>

      <template v-else>
        <section class="stats">
          <div class="stat">
            <span class="stat-label">Total pesanan</span>
            <span class="stat-value">{{ orders.length }}</span>
          </div>
          <div class="stat">
            <span class="stat-label">Sedang berjalan</span>
            <span class="stat-value">{{ activeOrders.length }}</span>
          </div>
          <div class="stat">
            <span class="stat-label">Sudah dibayar</span>
            <span class="stat-value">{{ rupiah(totalPaid) }}</span>
          </div>
          <div class="stat">
            <span class="stat-label">Tagihan terbuka</span>
            <span class="stat-value" :class="{ due: totalDue > 0 }">{{ rupiah(totalDue) }}</span>
          </div>
        </section>

        <EmptyState
          v-if="!orders.length"
          title="Belum ada pesanan"
          description="Mulai dari katalog untuk memesan layanan pertama kamu."
        />

        <ul v-else class="order-list">
          <li v-for="order in orders" :key="order.code" class="order-row">
            <button type="button" class="order-main" @click="openOrder(order.code)">
              <span class="order-code">{{ order.code }}</span>
              <span class="order-service">{{ order.service_label }}</span>
              <span class="order-date">{{ tanggal(order.created_at) }}</span>
            </button>
            <span class="order-price">{{ order.price != null ? rupiah(order.price) : '-' }}</span>
            <Badge :tone="order.paid ? 'success' : 'warning'" size="sm">{{ order.paid ? 'Lunas' : 'Belum lunas' }}</Badge>
            <StatusBadge :status="order.status" />
            <Button variant="ghost" size="sm" :icon-left="ArrowRight" aria-label="Buka pesanan" @click="openOrder(order.code)" />
          </li>
        </ul>

        <p v-if="doneOrders.length" class="portal-note">
          {{ doneOrders.length }} pesanan selesai. Buka detail untuk mengunduh berkas akhir.
        </p>
      </template>

      <footer class="portal-foot">
        <div>
          <p class="foot-title">Butuh bantuan?</p>
          <p class="foot-sub">Tim studio membalas pada jam kerja 09.00 sampai 18.00 WIB.</p>
        </div>
        <div class="foot-actions">
          <Button variant="secondary" size="sm" :icon-left="MessageCircle" @click="chat">Chat studio</Button>
          <AppLink to="/katalog">
            <Button variant="ghost" size="sm" :icon-left="ShoppingBag">Pesan lagi</Button>
          </AppLink>
        </div>
      </footer>
    </template>
  </div>
</template>

<style scoped>
.portal-page {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  max-width: 820px;
  margin-inline: auto;
  padding: 1rem;
}

.portal-head {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.portal-title {
  font-family: var(--font-display);
  font-size: 1.75rem;
  font-weight: 600;
  letter-spacing: -0.025em;
  color: var(--text-primary);
}

.portal-sub {
  font-size: 0.8125rem;
  color: var(--text-muted);
}

.login-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: 1rem;
  padding: 1rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg-subtle);
}

.login-title {
  font-size: 1.125rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--text-primary);
}

.login-text {
  margin-top: 0.25rem;
  font-size: 0.75rem;
  line-height: 1.65;
  color: var(--text-muted);
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.who-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.75rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-strong);
  background: var(--surface);
}

.who-main {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 9999px;
  background: var(--accent);
  color: #fff;
  font-size: 0.875rem;
  font-weight: 600;
}

.who-text {
  display: flex;
  flex-direction: column;
  gap: 0.0625rem;
}

.who-name {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-primary);
}

.who-input {
  height: 26px;
  padding-inline: 0.375rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--bg);
  color: var(--text-primary);
  font-size: 0.8125rem;
}

.who-wa {
  font-family: var(--font-mono);
  font-size: 0.625rem;
  color: var(--text-muted);
}

.who-actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.portal-loading {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.portal-error {
  font-size: 0.75rem;
  color: var(--danger);
}

.portal-notice {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 0.5rem;
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 0.0625rem;
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg);
}

.stat-label {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.stat-value {
  font-family: var(--font-display);
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
}

.stat-value.due {
  color: var(--warning);
}

.order-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.3125rem;
}

.order-row {
  display: grid;
  /* Kolom status memakai lebar konten: label seperti "Sedang dikerjakan"
     lebih panjang dari kolom tetap dan tidak boleh menabrak tombol panah. */
  grid-template-columns: minmax(0, 1fr) 92px 84px auto 34px;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4375rem 0.5rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg);
}

.order-main {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  border: none;
  background: transparent;
  cursor: pointer;
  text-align: left;
  min-width: 0;
}

.order-code {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.order-service {
  font-size: 0.6875rem;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.order-date {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  color: var(--text-muted);
}

.order-price {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  color: var(--text-secondary);
  text-align: right;
}

.portal-note {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.portal-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.75rem;
  border-radius: var(--radius-md);
  background: var(--bg-subtle);
}

.foot-title {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
}

.foot-sub {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.foot-actions {
  display: flex;
  align-items: center;
  gap: 0.3125rem;
}

@media (max-width: 700px) {
  .login-card {
    grid-template-columns: minmax(0, 1fr);
  }

  .order-row {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-auto-rows: min-content;
  }

  .order-date,
  .order-price {
    display: none;
  }
}
</style>
