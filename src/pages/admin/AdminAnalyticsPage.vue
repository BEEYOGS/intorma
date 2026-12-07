<script setup lang="ts">
/**
 * Analitik.
 *
 * Semua angka dihitung dari daftar pesanan yang sama dengan papan pesanan,
 * jadi tidak ada metrik "karangan". Grafik dibuat dari div bergaris sederhana
 * (tanpa library) supaya muat cepat dan tetap terbaca di layar sempit.
 */
import { computed, ref } from 'vue';
import { Download } from '@lucide/vue';
import Badge from '../../components/ui/Badge.vue';
import Button from '../../components/ui/Button.vue';
import EmptyState from '../../components/ui/EmptyState.vue';
import Skeleton from '../../components/ui/Skeleton.vue';
import StatTile from '../../components/ui/StatTile.vue';
import { useAdminData } from '../../stores/admin-data';
import { notify, errorMessage } from '../../stores/toast';
import {
  buildDailySeries,
  buildServiceBreakdown,
  buildStatusCounts,
  computeOrderMetrics,
  filterOrdersByRange,
} from '../../lib/analytics';
import { buildCsv, csvDateStamp, downloadCsv } from '../../lib/export-csv';
import { rupiah, tanggal } from '../../lib/format';
import { STATUS_META } from '../../lib/status';
import type { RangeKey } from '../../lib/analytics';

const { data, loading, error, reload } = useAdminData();

const range = ref<RangeKey>('30');
const RANGES: Array<{ key: RangeKey; label: string }> = [
  { key: '7', label: '7 hari' },
  { key: '30', label: '30 hari' },
  { key: '90', label: '90 hari' },
  { key: 'all', label: 'Semua' },
];

const orders = computed(() => data.value?.orders ?? []);
const scoped = computed(() => filterOrdersByRange(orders.value, range.value));
const metrics = computed(() => computeOrderMetrics(scoped.value));

/** Ringkasan untuk petak statistik, dihitung di sini agar template tetap ringkas. */
const orderHint = computed(
  () => metrics.value.waitingCount + ' menunggu · ' + metrics.value.activeCount + ' berjalan',
);
const doneHint = computed(
  () => metrics.value.doneCount + ' selesai · ' + metrics.value.cancelledCount + ' batal',
);
const series = computed(() => buildDailySeries(orders.value, range.value));
/** Sub-teks petak pendapatan. */
const paidHint = computed(() => metrics.value.paidCount + ' pesanan dibayar');

const services = computed(() => buildServiceBreakdown(scoped.value));
const statusCounts = computed(() => buildStatusCounts(scoped.value));

const maxRevenue = computed(() => Math.max(1, ...series.value.map((point) => point.revenue)));
const maxOrders = computed(() => Math.max(1, ...series.value.map((point) => point.orders)));

// Skala bilah "Kinerja layanan" diambil dari pendapatan layanan tertinggi,
// bukan dari pendapatan harian: keduanya besaran berbeda sehingga bilah bisa
// tampak melebihi 100% bila disamakan.
const serviceBest = computed(() => Math.max(...services.value.map((service) => service.revenue), 0));

const paymentSplit = computed(() => {
  const paid = scoped.value.filter((order) => order.paid && order.status !== 'batal');
  const unpaid = scoped.value.filter((order) => !order.paid && order.status !== 'batal');
  const total = paid.length + unpaid.length;
  return {
    paid,
    unpaid,
    paidPercent: total ? Math.round((paid.length / total) * 100) : 0,
  };
});

const weekdayLoad = computed(() => {
  const buckets = new Map<string, number>();
  const labels = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
  for (const order of scoped.value) {
    const date = new Date(order.created_at);
    const index = (date.getDay() + 6) % 7;
    const key = labels[index];
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  return labels.map((label) => ({ label, count: buckets.get(label) ?? 0 }));
});

const maxWeekday = computed(() => Math.max(1, ...weekdayLoad.value.map((day) => day.count)));

function exportCsv() {
  try {
    const rows = scoped.value.map((order) => ({
      code: order.code,
      tanggal: tanggal(order.created_at),
      nama: order.name,
      wa: order.wa,
      layanan: order.service_label,
      status: STATUS_META[order.status].label,
      harga: order.price ?? 0,
      bayar: order.paid ? 'lunas' : 'belum',
    }));
    const csv = buildCsv(rows, [
      { header: 'Kode', value: (row) => row.code },
      { header: 'Tanggal', value: (row) => row.tanggal },
      { header: 'Nama', value: (row) => row.nama },
      { header: 'WhatsApp', value: (row) => row.wa },
      { header: 'Layanan', value: (row) => row.layanan },
      { header: 'Status', value: (row) => row.status },
      { header: 'Harga', value: (row) => row.harga },
      { header: 'Pembayaran', value: (row) => row.bayar },
    ]);
    downloadCsv('analitik-' + csvDateStamp() + '.csv', csv);
    notify.success('Laporan diunduh');
  } catch (cause) {
    notify.error('Gagal membuat laporan', errorMessage(cause));
  }
}

const rangeLabel = computed(() => (range.value === 'all' ? 'sepanjang waktu' : RANGES.find((r) => r.key === range.value)?.label.toLowerCase() ?? ''));
</script>

<template>
  <div class="ana">
    <header class="ana-head">
      <div>
        <h1 class="ana-title">Analitik</h1>
        <p class="ana-copy">Ringkasan {{ rangeLabel }} dari {{ scoped.length }} pesanan.</p>
      </div>
      <div class="ana-actions">
        <div class="ana-range">
          <button v-for="option in RANGES" :key="option.key" type="button" :class="{ active: range === option.key }" @click="range = option.key">
            {{ option.label }}
          </button>
        </div>
        <Button variant="secondary" size="sm" :icon-left="Download" @click="exportCsv">Unduh CSV</Button>
      </div>
    </header>

    <p v-if="error" class="ana-error" role="alert">{{ error }}</p>

    <div v-if="loading && !orders.length" class="ana-loading">
      <Skeleton v-for="n in 4" :key="n" :height="88" />
    </div>

    <template v-else>
      <section class="tiles">
        <StatTile label="Pesanan" :value="metrics.total" :hint="orderHint" />
        <StatTile label="Pendapatan lunas" :value="metrics.revenue" prefix="Rp" tone="success" :hint="paidHint" />
        <StatTile label="Rata-rata nilai order" :value="metrics.avgPrice" prefix="Rp" tone="accent" />
        <StatTile label="Tingkat selesai" :value="metrics.completionRate" suffix="%" :hint="doneHint" />
      </section>

      <section class="chart-card">
        <div class="chart-head">
          <h2 class="chart-title">Pesanan harian</h2>
          <span class="chart-legend">
            <span class="dot orders" /> pesanan <span class="dot revenue" /> pendapatan
          </span>
        </div>

        <EmptyState v-if="!scoped.length" title="Belum ada data pada rentang ini" description="Pilih rentang lebih panjang atau tunggu pesanan berikutnya." />

        <div v-else class="chart">
          <div class="chart-scale">
            <span>{{ rupiah(maxRevenue) }}</span>
            <span>0</span>
          </div>
          <div class="chart-bars">
            <div v-for="point in series" :key="point.day" class="chart-col">
              <div class="chart-col-inner">
                <span class="bar-orders" :style="{ height: (point.orders / maxOrders) * 100 + '%' }" :title="point.orders + ' pesanan'" />
                <span class="bar-revenue" :style="{ height: (point.revenue / maxRevenue) * 100 + '%' }" :title="rupiah(point.revenue)" />
              </div>
              <span class="chart-label">{{ point.label }}</span>
            </div>
          </div>
        </div>
      </section>

      <div class="split">
        <section class="card">
          <h2 class="card-title">Kinerja layanan</h2>
          <EmptyState v-if="!services.length" title="Belum ada layanan terjual" description="Data muncul setelah pesanan pertama pada rentang ini." />
          <ul v-else class="svc-list">
            <li v-for="service in services" :key="service.serviceId" class="svc-row">
              <span class="svc-name">{{ service.serviceName }}</span>
              <div class="svc-bar">
                <span :style="{ width: (service.revenue / Math.max(1, serviceBest)) * 100 + '%' }" />
              </div>
              <span class="mono">{{ service.orders }}×</span>
              <span class="mono">{{ rupiah(service.revenue) }}</span>
            </li>
          </ul>
        </section>

        <section class="card">
          <h2 class="card-title">Distribusi status</h2>
          <ul class="status-list">
            <li v-for="(count, status) in statusCounts" :key="status" class="status-row">
              <Badge :tone="status === 'selesai' ? 'success' : status === 'batal' ? 'danger' : status === 'menunggu' ? 'warning' : 'accent'" size="sm">
                {{ STATUS_META[status].label }}
              </Badge>
              <div class="status-bar"><span :style="{ width: (count / Math.max(1, metrics.total)) * 100 + '%' }" /></div>
              <span class="mono">{{ count }}</span>
            </li>
          </ul>

          <div class="pay-split">
            <div class="pay-split-bar">
              <span class="paid" :style="{ width: paymentSplit.paidPercent + '%' }" />
            </div>
            <p class="pay-split-copy">
              {{ paymentSplit.paidPercent }}% pesanan lunas · {{ rupiah(metrics.unpaidAmount) }} belum masuk
            </p>
          </div>
        </section>
      </div>

      <section class="card">
        <h2 class="card-title">Beban per hari</h2>
        <p class="card-hint">Membantu menentukan kapan produksi paling padat dan kapan bisa menerima job mendadak.</p>
        <div class="weekday">
          <div v-for="day in weekdayLoad" :key="day.label" class="weekday-col">
            <div class="weekday-track">
              <span
                class="weekday-bar"
                :style="{ height: Math.round((day.count / maxWeekday) * 100) + '%' }"
                :title="day.label + ': ' + day.count + ' pesanan'"
              />
            </div>
            <span class="weekday-label">{{ day.label }}</span>
            <span class="weekday-count">{{ day.count }}</span>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.ana {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.ana-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
}

.ana-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.ana-title {
  font-family: var(--font-display);
  font-size: 1.375rem;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--text-primary);
}

.ana-copy {
  margin-top: 0.1875rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.ana-error {
  font-size: 0.75rem;
  color: var(--danger);
}

.ana-range {
  display: inline-flex;
  padding: 2px;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--bg-subtle);
}

.ana-range button {
  height: 26px;
  padding-inline: 0.625rem;
  border: none;
  border-radius: 9999px;
  background: transparent;
  font-size: 0.6875rem;
  color: var(--text-muted);
  cursor: pointer;
}

.ana-range button.active {
  background: var(--bg);
  color: var(--text-primary);
}

.ana-loading {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 0.5rem;
}

.tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 0.5rem;
}

.chart-card,
.card {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  padding: 0.875rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
}

.chart-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.chart-title,
.card-title {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
}

.chart-legend {
  display: inline-flex;
  align-items: center;
  gap: 0.3125rem;
  font-size: 0.625rem;
  color: var(--text-muted);
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 2px;
}

.dot.orders {
  background: var(--accent);
}

.dot.revenue {
  background: color-mix(in oklab, var(--accent) 30%, var(--surface));
}

.chart {
  display: flex;
  gap: 0.5rem;
  height: 160px;
}

.chart-scale {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  color: var(--text-muted);
}

.chart-bars {
  display: flex;
  flex: 1;
  align-items: stretch;
  gap: 1px;
  overflow: hidden;
}

.chart-col {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  flex: 1;
  min-width: 0;
}

.chart-col-inner {
  position: relative;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 1px;
  flex: 1;
}

.bar-orders,
.bar-revenue {
  width: 5px;
  min-height: 1px;
  border-radius: 2px 2px 0 0;
  transition: height 240ms var(--motion-ease);
}

.bar-orders {
  background: var(--accent);
}

.bar-revenue {
  background: color-mix(in oklab, var(--accent) 32%, transparent);
}

.chart-label {
  margin-top: 0.25rem;
  font-family: var(--font-mono);
  font-size: 0.5rem;
  text-align: center;
  color: var(--text-muted);
  overflow: hidden;
  white-space: nowrap;
}

.split {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 0.5rem;
}

.card-hint {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.svc-list,
.status-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.svc-row {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) 40px 100px;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.svc-name {
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.svc-bar {
  height: 6px;
  border-radius: 9999px;
  background: var(--surface);
  overflow: hidden;
}

.svc-bar span {
  display: block;
  height: 100%;
  background: var(--accent);
  border-radius: inherit;
}

.mono {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
}

.status-row {
  display: grid;
  /* Kolom label harus memuat "Menunggu konfirmasi" tanpa menabrak bilah;
     batang status dimulai tepat setelahnya sehingga semua baris rata. */
  grid-template-columns: 8.75rem minmax(0, 1fr) 1.75rem;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.75rem;
}

.status-row :deep(.badge) {
  justify-self: start;
  white-space: nowrap;
}

.status-bar {
  height: 6px;
  border-radius: 9999px;
  background: var(--surface);
  overflow: hidden;
}

.status-bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--border-strong);
}

.pay-split {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-top: 0.25rem;
}

.pay-split-bar {
  height: 6px;
  border-radius: 9999px;
  background: var(--surface);
  overflow: hidden;
}

.pay-split-bar .paid {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: color-mix(in oklab, var(--success) 70%, var(--accent));
}

.pay-split-copy {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.weekday {
  display: flex;
  align-items: flex-end;
  gap: 0.5rem;
}

.weekday-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  flex: 1;
  gap: 0.1875rem;
}

/* Tinggi tetap: bilah memakai tinggi persentase, dan persentase hanya
   terhitung bila wadahnya punya tinggi pasti (bukan auto). */
.weekday-track {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  width: 100%;
  height: 84px;
}

.weekday-bar {
  width: 100%;
  max-width: 34px;
  min-height: 2px;
  border-radius: 3px 3px 0 0;
  background: color-mix(in oklab, var(--accent) 55%, transparent);
  transition: height 0.25s var(--ease-out, ease-out);
}

.weekday-label {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  color: var(--text-muted);
}

.weekday-count {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  color: var(--text-secondary);
}
</style>