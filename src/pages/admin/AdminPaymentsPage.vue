<script setup lang="ts">
/**
 * Rekonsiliasi pembayaran.
 *
 * Satu baris = satu pesanan yang uangnya relevan. Verifikasi langsung dari
 * sini supaya admin tidak perlu membuka panel pesanan satu per satu saat
 * memeriksa mutasi bank pagi hari.
 */
import { computed, ref } from 'vue';
import { Check, CircleCheck, CircleX, RefreshCw, Send } from '@lucide/vue';
import Badge from '../../components/ui/Badge.vue';
import Button from '../../components/ui/Button.vue';
import EmptyState from '../../components/ui/EmptyState.vue';
import Skeleton from '../../components/ui/Skeleton.vue';
import StatusBadge from '../../components/ui/StatusBadge.vue';
import AppLink from '../../shell/AppLink.vue';
import { useAdminData } from '../../stores/admin-data';
import { notify, errorMessage } from '../../stores/toast';
import { api } from '../../lib/api';
import { formatWaDisplay, rupiah, tanggalJam } from '../../lib/format';
import { parsePaymentProofNote } from '../../lib/payment';
import type { Order } from '../../lib/types';

const { data, loading, error, reload } = useAdminData();

const tab = ref<'menunggu' | 'belum' | 'lunas' | 'semua'>('menunggu');
const busyCode = ref<string | null>(null);

const orders = computed(() =>
  (data.value?.orders ?? []).filter((order) => order.status !== 'batal'),
);

const counts = computed(() => ({
  pendingReview: orders.value.filter((order) => order.payment_status === 'pending_review' && !order.paid).length,
  unpaid: orders.value.filter((order) => !order.paid).length,
  paid: orders.value.filter((order) => order.paid).length,
}));

const rows = computed(() => {
  const list = orders.value.filter((order) => {
    if (tab.value === 'menunggu') return order.payment_status === 'pending_review' && !order.paid;
    if (tab.value === 'belum') return !order.paid;
    if (tab.value === 'lunas') return order.paid;
    return true;
  });
  return [...list].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
});

const totalUnpaid = computed(() =>
  orders.value.filter((order) => !order.paid).reduce((sum, order) => sum + Number(order.price ?? 0), 0),
);

async function approve(order: Order) {
  busyCode.value = order.code;
  try {
    await api.adminUpdateOrder(order.code, { paid: true, payment_status: 'approved' });
    notify.success('Pembayaran ' + order.code + ' dikonfirmasi');
    await reload({ force: true });
  } catch (cause) {
    notify.error('Gagal mengonfirmasi pembayaran', errorMessage(cause));
  } finally {
    busyCode.value = null;
  }
}

async function reject(order: Order) {
  busyCode.value = order.code;
  try {
    await api.adminUpdateOrder(order.code, { paid: false, payment_status: 'rejected' });
    notify.warning('Bukti bayar ' + order.code + ' ditolak', 'Kabari pelanggan lewat WhatsApp agar mengirim ulang.');
    await reload({ force: true });
  } catch (cause) {
    notify.error('Gagal menolak bukti bayar', errorMessage(cause));
  } finally {
    busyCode.value = null;
  }
}

async function remind(order: Order) {
  busyCode.value = order.code;
  try {
    await api.adminSendPaymentReminder(order.code);
    notify.success('Pengingat dikirim untuk ' + order.code);
  } catch (cause) {
    notify.error('Pengingat gagal dikirim', errorMessage(cause));
  } finally {
    busyCode.value = null;
  }
}

function proof(order: Order) {
  return parsePaymentProofNote(order.payment_proof_note);
}

const settings = computed(() => data.value?.settings ?? null);
</script>

<template>
  <div class="pay">
    <header class="pay-head">
      <div>
        <h1 class="pay-title">Pembayaran</h1>
        <p class="pay-copy">
          {{ counts.pendingReview }} bukti menunggu verifikasi · {{ counts.paid }} lunas ·
          {{ rupiah(totalUnpaid) }} belum masuk.
        </p>
      </div>
      <Button variant="secondary" size="sm" :icon-left="RefreshCw" :loading="loading" @click="reload({ force: true })">
        Segarkan
      </Button>
    </header>

    <p v-if="error" class="pay-error" role="alert">{{ error }}</p>

    <div v-if="settings" class="pay-bank">
      <div>
        <span class="pay-bank-label">Rekening tujuan</span>
        <p class="pay-bank-value">{{ settings.bankName }} · {{ settings.bankAccount }} · a.n. {{ settings.bankHolder }}</p>
      </div>
      <Badge :tone="settings.enabled ? 'success' : 'neutral'" size="sm" dot>
        {{ settings.enabled ? 'Pembayaran aktif' : 'Pembayaran nonaktif' }}
      </Badge>
    </div>

    <div class="pay-tabs">
      <button type="button" :class="{ active: tab === 'menunggu' }" @click="tab = 'menunggu'">
        Menunggu verifikasi<span v-if="counts.pendingReview"> · {{ counts.pendingReview }}</span>
      </button>
      <button type="button" :class="{ active: tab === 'belum' }" @click="tab = 'belum'">Belum lunas</button>
      <button type="button" :class="{ active: tab === 'lunas' }" @click="tab = 'lunas'">Lunas</button>
      <button type="button" :class="{ active: tab === 'semua' }" @click="tab = 'semua'">Semua</button>
    </div>

    <div v-if="loading && !orders.length" class="pay-loading">
      <Skeleton v-for="n in 5" :key="n" :height="52" />
    </div>

    <EmptyState
      v-else-if="!rows.length"
      title="Tidak ada tagihan di tampilan ini"
      description="Pindah tab untuk melihat pesanan yang sudah lunas atau belum mengirim bukti."
    />

    <ul v-else class="pay-list">
      <li v-for="order in rows" :key="order.code" class="pay-row">
        <div class="pay-ident">
          <AppLink to="/admin/pesanan" class="pay-code mono">{{ order.code }}</AppLink>
          <span class="pay-name">{{ order.name }}</span>
          <span class="pay-wa mono">{{ formatWaDisplay(order.wa) }}</span>
        </div>

        <div class="pay-money">
          <span class="mono">{{ rupiah(order.price) }}</span>
          <span v-if="order.paid" class="pay-state ok">Lunas</span>
          <span v-else-if="order.payment_status === 'pending_review'" class="pay-state review">Perlu verifikasi</span>
          <span v-else-if="order.payment_status === 'rejected'" class="pay-state bad">Ditolak</span>
          <span v-else class="pay-state">Belum ada bukti</span>
        </div>

        <div class="pay-proof">
          <template v-if="order.payment_proof_note">
            <span class="pay-proof-method">{{ proof(order).method ?? 'Bukti transfer' }}</span>
            <span class="pay-proof-sender">{{ proof(order).sender ?? '' }}</span>
            <span class="pay-proof-date">{{ order.payment_proof_at ? tanggalJam(order.payment_proof_at) : '' }}</span>
          </template>
          <span v-else class="pay-proof-empty">—</span>
        </div>

        <div class="pay-status"><StatusBadge :status="order.status" /></div>

        <div class="pay-actions">
          <Button
            v-if="!order.paid"
            variant="primary"
            size="sm"
            :icon-left="Check"
            :loading="busyCode === order.code"
            @click="approve(order)"
          >
            Konfirmasi
          </Button>
          <Button
            v-if="!order.paid && order.payment_status === 'pending_review'"
            variant="ghost"
            size="sm"
            :icon-left="CircleX"
            @click="reject(order)"
          >
            Tolak
          </Button>
          <Button v-if="!order.paid" variant="ghost" size="sm" :icon-left="Send" @click="remind(order)">Ingatkan</Button>
          <span v-if="order.paid" class="pay-paid-mark"><CircleCheck width="14" height="14" /> Terkonfirmasi</span>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.pay {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.pay-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
}

.pay-title {
  font-family: var(--font-display);
  font-size: 1.375rem;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--text-primary);
}

.pay-copy {
  margin-top: 0.1875rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.pay-error {
  font-size: 0.75rem;
  color: var(--danger);
}

.pay-bank {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.625rem 0.75rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-subtle);
}

.pay-bank-label {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.pay-bank-value {
  font-size: 0.8125rem;
  color: var(--text-primary);
}

.pay-tabs {
  display: inline-flex;
  padding: 2px;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--bg-subtle);
}

.pay-tabs button {
  height: 26px;
  padding-inline: 0.625rem;
  border: none;
  border-radius: 9999px;
  background: transparent;
  font-size: 0.6875rem;
  color: var(--text-muted);
  cursor: pointer;
}

.pay-tabs button.active {
  background: var(--bg);
  color: var(--text-primary);
}

.pay-loading {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.pay-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
  overflow: hidden;
}

.pay-row {
  display: grid;
  /* Kolom status memakai lebar konten: label "Menunggu konfirmasi" lebih
     panjang dari kolom tetap dan tidak boleh tertutup tombol aksi. */
  grid-template-columns: minmax(0, 1.2fr) 130px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.625rem;
  border-bottom: 1px solid var(--border);
  font-size: 0.75rem;
}

.pay-row:last-child {
  border-bottom: none;
}

@media (max-width: 900px) {
  .pay-row {
    grid-template-columns: minmax(0, 1fr) auto;
    row-gap: 0.25rem;
  }

  .pay-proof,
  .pay-status {
  white-space: nowrap;
    display: none;
  }
}

.pay-ident {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.3125rem;
  min-width: 0;
}

.pay-code {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-primary);
  text-decoration: none;
}

.pay-code:hover {
  color: var(--accent);
}

.pay-name {
  color: var(--text-secondary);
}

.pay-wa {
  font-size: 0.625rem;
  color: var(--text-muted);
}

.mono {
  font-family: var(--font-mono);
}

.pay-money {
  display: flex;
  flex-direction: column;
  gap: 0.0625rem;
}

.pay-state {
  font-size: 0.625rem;
  color: var(--text-muted);
}

.pay-state.ok {
  color: color-mix(in oklab, var(--success) 80%, var(--text-primary));
}

.pay-state.review {
  color: color-mix(in oklab, var(--warning) 80%, var(--text-primary));
}

.pay-state.bad {
  color: var(--danger);
}

.pay-proof {
  display: flex;
  flex-direction: column;
  gap: 0.0625rem;
  font-size: 0.625rem;
  color: var(--text-muted);
}

.pay-proof-method {
  color: var(--text-primary);
  font-weight: 500;
}

.pay-paid-mark {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.6875rem;
  color: color-mix(in oklab, var(--success) 80%, var(--text-primary));
}

.pay-actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  justify-content: flex-end;
}
</style>
