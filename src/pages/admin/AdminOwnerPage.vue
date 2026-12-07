<script setup lang="ts">
/**
 * Ruang Pemilik — satu layar untuk keputusan harian.
 *
 * Isi layar ini sengaja sempit: uang, beban produksi, dan hal yang perlu
 * tindakan hari ini. Detail analitik ada di menu Analitik; di sini hanya
 * angka yang bisa memicu keputusan.
 */
import { computed, ref } from 'vue';
import { ArrowRight, Banknote, CalendarClock, ListChecks, TrendingUp } from '@lucide/vue';
import AppLink from '../../shell/AppLink.vue';
import Badge from '../../components/ui/Badge.vue';
import EmptyState from '../../components/ui/EmptyState.vue';
import Skeleton from '../../components/ui/Skeleton.vue';
import StatTile from '../../components/ui/StatTile.vue';
import StatusBadge from '../../components/ui/StatusBadge.vue';
import SpotlightCard from '../../vue-bits/SpotlightCard/SpotlightCard.vue';
import { useAdminData } from '../../stores/admin-data';
import { computeOrderMetrics, filterOrdersByRange } from '../../lib/analytics';
import { deadlineBadgeInfo, rupiah, tanggalJam } from '../../lib/format';
import { productionProgress } from '../../lib/production';

const { data, loading, error } = useAdminData();

const orders = computed(() => data.value?.orders ?? []);

const allMetrics = computed(() => computeOrderMetrics(orders.value));
const last30 = computed(() => computeOrderMetrics(filterOrdersByRange(orders.value, '30')));
const prior30 = computed(() => {
  const now = new Date();
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - 30);
  const prior = new Date(now);
  prior.setDate(prior.getDate() - 60);
  return computeOrderMetrics(
    orders.value.filter((order) => {
      const created = new Date(order.created_at).getTime();
      return created >= prior.getTime() && created < cutoff.getTime();
    }),
  );
});

const revenueDelta = computed(() => {
  if (!prior30.value.revenue) return null;
  return Math.round(((last30.value.revenue - prior30.value.revenue) / prior30.value.revenue) * 100);
});

/** Pesanan aktif yang tenggatnya lewat atau kurang dari 3 hari. */
const urgent = computed(() =>
  orders.value
    .filter((order) => order.status !== 'selesai' && order.status !== 'batal')
    .map((order) => ({ order, badge: deadlineBadgeInfo(order.deadline_at, order.status) }))
    .filter((entry) => entry.badge !== null && entry.badge.tone !== 'ok')
    .sort((a, b) => new Date(a.order.deadline_at ?? 0).getTime() - new Date(b.order.deadline_at ?? 0).getTime())
    .slice(0, 6),
);

/** Pesanan yang siap diserahkan: semua tahap selesai tapi belum ditutup. */
const readyToClose = computed(() =>
  orders.value.filter(
    (order) =>
      (order.status === 'dikerjakan' || order.status === 'revisi') &&
      productionProgress(order.production_tasks).complete === true,
  ),
);

const unpaid = computed(() => orders.value.filter((order) => !order.paid && order.status !== 'batal'));

const topServices = computed(() => {
  const map = new Map<string, { name: string; orders: number; revenue: number }>();
  for (const order of orders.value) {
    if (order.status === 'batal') continue;
    const entry = map.get(order.service_id) ?? { name: order.service_label, orders: 0, revenue: 0 };
    entry.orders += 1;
    entry.revenue += order.paid ? Number(order.price ?? 0) : 0;
    map.set(order.service_id, entry);
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5);
});

const greeting = computed(() => {
  const hour = new Date().getHours();
  if (hour < 5) return 'Masih begadang?';
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 19) return 'Selamat sore';
  return 'Selamat malam';
});

const range = ref<'30' | 'all'>('30');
</script>

<template>
  <div class="owner">
    <header class="owner-head">
      <div>
        <p class="owner-greet">{{ greeting }}, pemilik.</p>
        <h1 class="owner-title">Kondisi studio hari ini</h1>
      </div>
      <div class="owner-range">
        <button type="button" :class="{ active: range === '30' }" @click="range = '30'">30 hari</button>
        <button type="button" :class="{ active: range === 'all' }" @click="range = 'all'">Semua</button>
      </div>
    </header>

    <p v-if="error" class="owner-error" role="alert">{{ error }}</p>

    <div v-if="loading && !data" class="owner-loading">
      <Skeleton v-for="n in 4" :key="n" :height="92" />
    </div>

    <template v-else>
      <section class="tiles">
        <StatTile
          label="Pendapatan (30 hari)"
          :value="last30.revenue"
          prefix="Rp"
          :hint="revenueDelta === null ? 'Belum ada pembanding periode sebelumnya' : (revenueDelta >= 0 ? 'Naik ' : 'Turun ') + Math.abs(revenueDelta) + '% dari 30 hari sebelumnya'"
          :tone="revenueDelta !== null && revenueDelta < 0 ? 'danger' : 'success'"
        />
        <StatTile
          label="Pesanan masuk (30 hari)"
          :value="last30.total"
          :hint="last30.activeCount + ' masih berjalan · ' + last30.waitingCount + ' menunggu konfirmasi'"
        />
        <StatTile
          label="Belum lunas"
          :value="unpaid.length"
          :hint="rupiah(unpaid.reduce((sum, order) => sum + Number(order.price ?? 0), 0)) + ' menunggu pembayaran'"
          :tone="unpaid.length ? 'danger' : 'neutral'"
        />
        <StatTile
          label="Tingkat selesai"
          :value="allMetrics.completionRate"
          suffix="%"
          :hint="allMetrics.doneCount + ' dari ' + allMetrics.total + ' pesanan selesai'"
          tone="accent"
        />
      </section>

      <div class="split">
        <SpotlightCard
          class="card"
          :spotlight-color="'#0070f3'"
          :intensity="0.55"
          :spotlight-size="260"
          :border-glow="0.42"
          theme="light"
        >
          <div class="card-head">
            <CalendarClock width="14" height="14" />
            <h2 class="card-title">Perlu ditindak</h2>
          </div>

          <EmptyState
            v-if="!urgent.length"
            title="Tidak ada tenggat kritis"
            description="Semua pesanan aktif masih di dalam jadwal produksi."
          />

          <ul v-else class="urgent-list">
            <li v-for="entry in urgent" :key="entry.order.code" class="urgent-row">
              <div class="urgent-main">
                <span class="mono">{{ entry.order.code }}</span>
                <span class="urgent-name">{{ entry.order.name }}</span>
              </div>
              <span class="urgent-badge" :class="entry.badge!.tone">{{ entry.badge!.label }}</span>
            </li>
          </ul>

          <AppLink to="/admin/pesanan" class="card-link">
            Buka papan pesanan <ArrowRight width="12" height="12" />
          </AppLink>
        </SpotlightCard>

        <div class="card card-flat">
          <div class="card-head">
            <ListChecks width="14" height="14" />
            <h2 class="card-title">Siap diserahkan</h2>
            <Badge v-if="readyToClose.length" tone="accent" size="sm">{{ readyToClose.length }}</Badge>
          </div>

          <EmptyState
            v-if="!readyToClose.length"
            title="Belum ada yang siap ditutup"
            description="Pesanan muncul di sini setelah semua tahap produksi dicentang."
          />

          <ul v-else class="ready-list">
            <li v-for="order in readyToClose" :key="order.code">
              <AppLink :to="'/admin/pesanan'" class="ready-row">
                <span class="mono">{{ order.code }}</span>
                <span class="ready-service">{{ order.service_label }}</span>
                <StatusBadge :status="order.status" />
              </AppLink>
            </li>
          </ul>
        </div>
      </div>

      <div class="split">
        <div class="card card-flat">
          <div class="card-head">
            <TrendingUp width="14" height="14" />
            <h2 class="card-title">Layanan paling menguntungkan</h2>
          </div>

          <EmptyState v-if="!topServices.length" title="Belum ada data penjualan" description="Data muncul setelah pesanan pertama masuk." />

          <ul v-else class="rank">
            <li v-for="(service, index) in topServices" :key="service.name" class="rank-row">
              <span class="rank-index">{{ index + 1 }}</span>
              <span class="rank-name">{{ service.name }}</span>
              <span class="rank-count">{{ service.orders }}×</span>
              <span class="rank-value mono">{{ rupiah(service.revenue) }}</span>
            </li>
          </ul>
        </div>

        <div class="card card-flat">
          <div class="card-head">
            <Banknote width="14" height="14" />
            <h2 class="card-title">Aktivitas terakhir</h2>
          </div>

          <EmptyState v-if="!data?.audits.length" title="Belum ada aktivitas tercatat" description="Setiap perubahan data pesanan akan muncul di sini." />

          <ul v-else class="audit">
            <li v-for="entry in data.audits.slice(0, 8)" :key="entry.id" class="audit-row">
              <div class="audit-line">
                <span class="audit-action">{{ entry.action }}</span>
                <span class="audit-target mono">{{ entry.target }}</span>
              </div>
              <div class="audit-meta">
                <span>{{ entry.actor }}</span>
                <span>{{ tanggalJam(entry.created_at) }}</span>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.owner {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.owner-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
}

.owner-greet {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-muted);
}

.owner-title {
  margin-top: 0.1875rem;
  font-family: var(--font-display);
  font-size: 1.5rem;
  font-weight: 600;
  letter-spacing: -0.035em;
  color: var(--text-primary);
}

.owner-range {
  display: inline-flex;
  padding: 2px;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--bg-subtle);
}

.owner-range button {
  height: 26px;
  padding-inline: 0.625rem;
  border: none;
  border-radius: 9999px;
  background: transparent;
  font-size: 0.6875rem;
  color: var(--text-muted);
  cursor: pointer;
}

.owner-range button.active {
  background: var(--bg);
  color: var(--text-primary);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}

.owner-error {
  font-size: 0.75rem;
  color: var(--danger);
}

.owner-loading {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 0.5rem;
}

.tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 0.5rem;
}

.split {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 0.5rem;
}

.card {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  padding: 0.875rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
}

.card-flat {
  box-shadow: none;
}

.card-head {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  color: var(--text-muted);
}

.card-title {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
}

.card-link {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  margin-top: auto;
  font-size: 0.75rem;
  color: var(--accent);
  text-decoration: none;
}

.urgent-list,
.ready-list,
.rank,
.audit {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.urgent-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.3125rem 0;
  border-bottom: 1px solid var(--border);
  font-size: 0.75rem;
}

.urgent-row:last-child {
  border-bottom: none;
}

.urgent-main {
  display: flex;
  align-items: baseline;
  gap: 0.375rem;
}

.mono {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  color: var(--text-primary);
}

.urgent-name {
  color: var(--text-secondary);
}

.urgent-badge {
  font-family: var(--font-mono);
  font-size: 0.625rem;
  padding: 0.0625rem 0.375rem;
  border-radius: 9999px;
  white-space: nowrap;
}

.urgent-badge.overdue {
  background: color-mix(in oklab, var(--danger) 10%, transparent);
  color: var(--danger);
}

.urgent-badge.soon {
  background: color-mix(in oklab, var(--warning) 12%, transparent);
  color: color-mix(in oklab, var(--warning) 75%, var(--text-primary));
}

.ready-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.3125rem 0;
  border-bottom: 1px solid var(--border);
  font-size: 0.75rem;
  color: inherit;
  text-decoration: none;
}

.ready-row:hover .ready-service {
  color: var(--text-primary);
}

.ready-service {
  flex: 1;
  color: var(--text-secondary);
}

.rank-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.3125rem 0;
  border-bottom: 1px solid var(--border);
  font-size: 0.75rem;
}

.rank-row:last-child {
  border-bottom: none;
}

.rank-index {
  width: 14px;
  font-family: var(--font-mono);
  font-size: 0.625rem;
  color: var(--text-muted);
}

.rank-name {
  flex: 1;
  color: var(--text-secondary);
}

.rank-count {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.rank-value {
  color: var(--text-primary);
}

.audit-row {
  display: flex;
  flex-direction: column;
  gap: 0.0625rem;
  padding: 0.3125rem 0;
  border-bottom: 1px solid var(--border);
}

.audit-row:last-child {
  border-bottom: none;
}

.audit-line {
  display: flex;
  align-items: baseline;
  gap: 0.375rem;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.audit-action {
  color: var(--text-primary);
}

.audit-target {
  color: var(--text-muted);
}

.audit-meta {
  display: flex;
  gap: 0.5rem;
  font-size: 0.625rem;
  color: var(--text-muted);
}
</style>
