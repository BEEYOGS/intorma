<script setup lang="ts">
/**
 * Papan pesanan konsol.
 *
 * Tiga hal yang harus selalu terlihat tanpa membuka detail: status, uang, dan
 * waktu. Urutannya mengikuti beban kerja: tenggat terdekat dulu.
 *
 * Penyuntingan memakai panel samping agar daftar tidak hilang dari pandangan
 * dan pindah-pindah pesanan tetap satu klik. Setiap perubahan status dikirim
 * ke server; bila server menolak transisi, pesan galatnya ditampilkan apa
 * adanya (server adalah penjaga aturan, bukan UI).
 */
import { computed, ref, watch } from 'vue';
import {
  ArrowUpDown,
  CircleAlert,
  Download,
  RefreshCw,
  Search,
  Wallet,
} from '@lucide/vue';
import Button from '../../components/ui/Button.vue';
import Badge from '../../components/ui/Badge.vue';
import EmptyState from '../../components/ui/EmptyState.vue';
import Skeleton from '../../components/ui/Skeleton.vue';
import StatusBadge from '../../components/ui/StatusBadge.vue';
import Input from '../../components/ui/Input.vue';
import Tabs from '../../components/ui/Tabs.vue';
import PillFilter from '../../components/shop/PillFilter.vue';
import AdminOrderPanel from '../../components/admin/AdminOrderPanel.vue';
import { useAdminData } from '../../stores/admin-data';
import { notify, errorMessage } from '../../stores/toast';
import { api } from '../../lib/api';
import { deadlineBadgeInfo, rupiah, tanggalJam, formatWaDisplay, waHref } from '../../lib/format';
import { STATUSES, STATUS_META } from '../../lib/status';
import { buildCsv, downloadCsv, csvDateStamp } from '../../lib/export-csv';
import type { Order, OrderStatus } from '../../lib/types';

const { data, loading, error, reload } = useAdminData();

const search = ref('');
const statusFilter = ref<OrderStatus | 'semua'>('semua');
const paymentFilter = ref<'semua' | 'lunas' | 'belum'>('semua');
const sortKey = ref<'tenggat' | 'baru' | 'nilai'>('tenggat');
const selectedCode = ref<string | null>(null);
const selection = ref<string[]>([]);
const bulkBusy = ref(false);

const orders = computed<Order[]>(() => data.value?.orders ?? []);

const counts = computed(() => {
  const map = new Map<string, number>();
  for (const order of orders.value) map.set(order.status, (map.get(order.status) ?? 0) + 1);
  return map;
});

/** Daftar pesanan persis seperti yang tampil di papan (setelah saring + urut). */
const filtered = computed(() => {
  const q = search.value.trim().toLowerCase();
  const list = orders.value.filter((order) => {
    if (statusFilter.value !== 'semua' && order.status !== statusFilter.value) return false;
    if (paymentFilter.value === 'lunas' && !order.paid) return false;
    if (paymentFilter.value === 'belum' && order.paid) return false;
    if (!q) return true;
    return [order.code, order.name, order.wa, order.service_label, order.brief].join(' ').toLowerCase().includes(q);
  });

  const sorted = [...list];
  if (sortKey.value === 'tenggat') {
    // Pesanan yang sudah tutup (selesai/batal) turun ke bawah: papan ini
    // dipakai untuk kerja hari ini, jadi yang masih perlu ditangani dulu.
    const rank = (order: Order) => (order.status === 'selesai' || order.status === 'batal' ? 1 : 0);
    sorted.sort((a, b) => {
      const group = rank(a) - rank(b);
      if (group !== 0) return group;
      const at = a.deadline_at ? new Date(a.deadline_at).getTime() : Number.MAX_SAFE_INTEGER;
      const bt = b.deadline_at ? new Date(b.deadline_at).getTime() : Number.MAX_SAFE_INTEGER;
      if (at !== bt) return at - bt;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  } else if (sortKey.value === 'baru') {
    sorted.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  } else {
    sorted.sort((a, b) => (b.price ?? 0) - (a.price ?? 0));
  }
  return sorted;
});

const selectedOrder = computed(() => orders.value.find((order) => order.code === selectedCode.value) ?? null);

/** Uang yang sudah masuk vs sisa tagihan dari pesanan yang masih hidup. */
const revenue = computed(() => {
  const list = orders.value.filter((order) => order.status !== 'batal');
  let paid = 0;
  let outstanding = 0;
  for (const order of list) {
    const total = Number(order.price ?? 0);
    if (order.paid) paid += total;
    else outstanding += total;
  }
  return { paid, outstanding };
});

const STATUS_TABS = computed(() => [
  { value: 'semua', label: 'Semua', badge: orders.value.length },
  ...STATUSES.map((status) => ({
    value: status,
    label: STATUS_META[status].short,
    badge: counts.value.get(status) ?? 0,
  })),
]);

watch(
  () => data.value,
  () => {
    if (selectedCode.value && !orders.value.some((order) => order.code === selectedCode.value)) {
      selectedCode.value = null;
    }
  },
);

function toggleSelection(code: string) {
  selection.value = selection.value.includes(code)
    ? selection.value.filter((entry) => entry !== code)
    : [...selection.value, code];
}

async function bulkAction(payload: { status?: OrderStatus; paid?: boolean }) {
  if (!selection.value.length) return;
  bulkBusy.value = true;
  try {
    const result = await api.adminBulkOrders(selection.value, payload);
    notify.success(result.updated + ' pesanan diperbarui');
    selection.value = [];
    await reload({ force: true });
  } catch (cause) {
    notify.error('Pembaruan massal gagal', errorMessage(cause));
  } finally {
    bulkBusy.value = false;
  }
}

const CSV_COLUMNS = [
  { header: 'Kode', value: (row: Order) => row.code },
  { header: 'Dibuat', value: (row: Order) => tanggalJam(row.created_at) },
  { header: 'Pelanggan', value: (row: Order) => row.name },
  { header: 'WhatsApp', value: (row: Order) => formatWaDisplay(row.wa) },
  { header: 'Layanan', value: (row: Order) => row.service_label },
  { header: 'Status', value: (row: Order) => STATUS_META[row.status].label },
  { header: 'Lunas', value: (row: Order) => (row.paid ? 'lunas' : 'belum') },
  { header: 'Total', value: (row: Order) => row.price ?? 0 },
  { header: 'Tenggat', value: (row: Order) => (row.deadline_at ? tanggalJam(row.deadline_at) : '') },
];

function exportCsv() {
  if (!filtered.value.length) {
    notify.error('Tidak ada data untuk diekspor');
    return;
  }
  downloadCsv('pesanan-' + csvDateStamp() + '.csv', buildCsv(filtered.value, CSV_COLUMNS));
}

function deadline(order: Order) {
  return deadlineBadgeInfo(order.deadline_at, order.status);
}
</script>

<template>
  <div class="board">
    <header class="board-head">
      <div>
        <h1 class="board-title">Pesanan</h1>
        <p class="board-copy">
          {{ orders.length }} pesanan tercatat · {{ rupiah(revenue.paid) }} sudah masuk ·
          {{ rupiah(revenue.outstanding) }} belum lunas.
        </p>
      </div>
      <div class="board-actions">
        <Button variant="secondary" size="sm" :icon-left="Download" @click="exportCsv">Ekspor CSV</Button>
        <Button variant="secondary" size="sm" :icon-left="RefreshCw" :loading="loading" @click="reload({ force: true })">
          Segarkan
        </Button>
      </div>
    </header>

    <p v-if="error" class="board-error" role="alert">
      <CircleAlert width="14" height="14" />
      <span>{{ error }}</span>
    </p>

    <div class="board-toolbar">
      <label class="board-search">
        <Search width="14" height="14" aria-hidden="true" />
        <Input v-model="search" type="search" size="sm" placeholder="Cari kode, nama, WhatsApp…" />
      </label>
      <PillFilter
        v-model="paymentFilter"
        :options="[
          { value: 'semua', label: 'Semua pembayaran' },
          { value: 'lunas', label: 'Lunas' },
          { value: 'belum', label: 'Belum lunas' },
        ]"
        aria-label="Filter pembayaran"
      />
      <label class="board-sort">
        <ArrowUpDown width="13" height="13" aria-hidden="true" />
        <select v-model="sortKey" aria-label="Urutkan pesanan">
          <option value="tenggat">Tenggat terdekat</option>
          <option value="baru">Terbaru</option>
          <option value="nilai">Nilai terbesar</option>
        </select>
      </label>
    </div>

    <Tabs v-model="statusFilter" :tabs="STATUS_TABS" />

    <div v-if="selection.length" class="bulk-bar">
      <span>{{ selection.length }} dipilih</span>
      <Button variant="secondary" size="sm" :loading="bulkBusy" @click="bulkAction({ status: 'dikerjakan' })">
        Tandai dikerjakan
      </Button>
      <Button variant="secondary" size="sm" :loading="bulkBusy" @click="bulkAction({ paid: true })">
        Tandai lunas
      </Button>
      <Button variant="ghost" size="sm" @click="selection = []">Batal pilih</Button>
    </div>

    <div v-if="loading && !orders.length" class="board-loading">
      <Skeleton v-for="n in 5" :key="n" :height="52" />
    </div>

    <EmptyState
      v-else-if="!filtered.length"
      title="Tidak ada pesanan di tampilan ini"
      description="Ubah filter status atau kata kunci pencarian untuk melihat pesanan lain."
    />

    <ul v-else class="board-list">
      <li v-for="order in filtered" :key="order.code" class="row" :class="{ active: selectedCode === order.code }">
        <button
          type="button"
          class="row-check"
          :aria-pressed="selection.includes(order.code)"
          :aria-label="'Pilih pesanan ' + order.code"
          @click="toggleSelection(order.code)"
        >
          <span v-if="selection.includes(order.code)">✓</span>
        </button>

        <button type="button" class="row-open" @click="selectedCode = order.code">
          <div class="row-main">
            <span class="row-code">{{ order.code }}</span>
            <span class="row-name">{{ order.name }}</span>
            <span class="row-service">{{ order.service_label }}</span>
          </div>

          <div class="row-meta">
            <StatusBadge :status="order.status" />
            <Badge v-if="order.paid" tone="success" size="sm" dot>Lunas</Badge>
            <Badge v-else-if="order.payment_status === 'pending_review'" tone="warning" size="sm" dot>Verifikasi bayar</Badge>
            <Badge v-else tone="neutral" size="sm">Belum bayar</Badge>
            <span v-if="deadline(order)" class="deadline" :class="deadline(order)!.tone">
              {{ deadline(order)!.label }}
            </span>
          </div>

          <div class="row-money">
            <span class="money">{{ rupiah(order.price) }}</span>
            <span class="money-sub">{{ tanggalJam(order.created_at) }}</span>
          </div>
        </button>

        <a :href="waHref(order.wa)" class="row-wa" target="_blank" rel="noopener" :title="'Chat ' + formatWaDisplay(order.wa)">
          <Wallet width="14" height="14" />
        </a>
      </li>
    </ul>

    <AdminOrderPanel
      v-if="selectedOrder"
      :order="selectedOrder"
      :siblings="filtered"
      :services="data?.services ?? []"
      @close="selectedCode = null"
      @changed="reload({ force: true })"
      @move="selectedCode = $event"
    />
  </div>
</template>

<style scoped>
.board {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.board-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
}

.board-title {
  font-family: var(--font-display);
  font-size: 1.375rem;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--text-primary);
}

.board-copy {
  margin-top: 0.1875rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.board-actions {
  display: flex;
  gap: 0.375rem;
}

.board-error {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px solid color-mix(in oklab, var(--danger) 30%, transparent);
  background: color-mix(in oklab, var(--danger) 8%, transparent);
  font-size: 0.75rem;
  color: var(--danger);
}

.board-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.board-search {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  flex: 1 1 220px;
  max-width: 300px;
  padding-inline: 0.5rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--bg);
  color: var(--text-muted);
}

.board-search :deep(input) {
  border: none;
  box-shadow: none;
  background: transparent;
  padding-inline: 0;
}

.board-sort {
  display: flex;
  align-items: center;
  gap: 0.3125rem;
  margin-left: auto;
  color: var(--text-muted);
}

.board-sort select {
  height: 32px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--bg);
  color: var(--text-primary);
  font-size: 0.75rem;
  padding-inline: 0.5rem;
  cursor: pointer;
}

.bulk-bar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4375rem 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--bg-subtle);
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.board-loading {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.board-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
  overflow: hidden;
}

.row {
  display: flex;
  align-items: stretch;
  border-bottom: 1px solid var(--border);
  transition: background-color 130ms ease;
}

.row:last-child {
  border-bottom: none;
}

.row:hover {
  background: var(--surface-hover);
}

.row.active {
  background: color-mix(in oklab, var(--accent) 6%, var(--bg));
  box-shadow: inset 2px 0 0 var(--accent);
}

.row-check {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  border: none;
  background: transparent;
  color: var(--accent);
  font-size: 0.6875rem;
  cursor: pointer;
  border-right: 1px solid var(--border);
}

.row-open {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.375rem;
  flex: 1;
  min-width: 0;
  padding: 0.625rem 0.75rem;
  border: none;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

@media (min-width: 900px) {
  .row-open {
    grid-template-columns: minmax(0, 1.4fr) minmax(0, 1.2fr) 150px;
    align-items: center;
    gap: 0.75rem;
  }
}

.row-main {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.4375rem;
}

.row-code {
  font-family: var(--font-mono);
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-primary);
}

.row-name {
  font-size: 0.8125rem;
  color: var(--text-secondary);
}

.row-service {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

@media (min-width: 900px) {
  .row-service {
    display: none;
  }
}

.row-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3125rem;
}

.deadline {
  font-family: var(--font-mono);
  font-size: 0.625rem;
  padding: 0.125rem 0.375rem;
  border-radius: 9999px;
  border: 1px solid var(--border);
  color: var(--text-muted);
  white-space: nowrap;
}

.deadline.soon {
  border-color: color-mix(in oklab, var(--warning) 40%, transparent);
  color: color-mix(in oklab, var(--warning) 78%, var(--text-primary));
}

.deadline.overdue {
  border-color: color-mix(in oklab, var(--danger) 40%, transparent);
  color: var(--danger);
}

.row-money {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.0625rem;
}

@media (min-width: 900px) {
  .row-money {
    align-items: flex-end;
  }
}

.money {
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--text-primary);
}

.money-sub {
  font-size: 0.625rem;
  color: var(--text-muted);
}

.row-wa {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  border-left: 1px solid var(--border);
  color: var(--text-muted);
  transition: color 130ms ease;
}

.row-wa:hover {
  color: var(--text-primary);
}
</style>
