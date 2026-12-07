<script setup lang="ts">
/**
 * Buku pelanggan.
 *
 * Data diambil dari pesanan, bukan tabel pelanggan terpisah, sehingga angka
 * yang tampil selalu bisa ditelusuri ke pesanan asalnya. Klik satu baris untuk
 * melihat riwayat lengkap dan mengirim pesan WhatsApp langsung.
 */
import { computed, ref } from 'vue';
import { MessageCircle, Search } from '@lucide/vue';
import AppLink from '../../shell/AppLink.vue';
import Badge from '../../components/ui/Badge.vue';
import Button from '../../components/ui/Button.vue';
import EmptyState from '../../components/ui/EmptyState.vue';
import Input from '../../components/ui/Input.vue';
import Skeleton from '../../components/ui/Skeleton.vue';
import StatusBadge from '../../components/ui/StatusBadge.vue';
import { useAdminData } from '../../stores/admin-data';
import { evaluateCustomerBadges } from '../../lib/customer-badges';
import { formatWaDisplay, rupiah, tanggal, waHref } from '../../lib/format';
import type { CustomerSummary } from '../../lib/types';

const { data, loading, error, reload } = useAdminData();

const customers = computed(() => data.value?.customers ?? []);
const search = ref('');
const sortKey = ref<'spend' | 'recent' | 'orders'>('spend');
const selected = ref<string | null>(null);

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase();
  const list = customers.value.filter((customer) => {
    if (!q) return true;
    return (customer.name + ' ' + customer.wa).toLowerCase().includes(q);
  });
  return [...list].sort((a, b) => {
    if (sortKey.value === 'spend') return b.spent - a.spent;
    if (sortKey.value === 'orders') return b.orders - a.orders;
    return new Date(b.last_at).getTime() - new Date(a.last_at).getTime();
  });
});

const selectedCustomer = computed(() => customers.value.find((customer) => customer.wa === selected.value) ?? null);

const totals = computed(() => ({
  count: customers.value.length,
  repeat: customers.value.filter((customer) => customer.orders > 1).length,
  due: customers.value.reduce((sum, customer) => sum + customer.due, 0),
}));

function toneFor(badgeId: string): 'success' | 'accent' | 'warning' | 'danger' | 'neutral' {
  if (badgeId === 'VIP') return 'success';
  if (badgeId === 'LANGGANAN') return 'accent';
  if (badgeId === 'PERHATIAN') return 'danger';
  return 'neutral';
}

function badgeList(customer: CustomerSummary) {
  return evaluateCustomerBadges(customer);
}
</script>

<template>
  <div class="cust">
    <header class="cust-head">
      <div>
        <h1 class="cust-title">Pelanggan</h1>
        <p class="cust-copy">
          {{ totals.count }} kontak · {{ totals.repeat }} pernah pesan lebih dari sekali ·
          {{ rupiah(totals.due) }} belum lunas.
        </p>
      </div>
      <Button variant="secondary" size="sm" :loading="loading" @click="reload({ force: true })">Segarkan</Button>
    </header>

    <p v-if="error" class="cust-error" role="alert">{{ error }}</p>

    <div class="cust-toolbar">
      <label class="cust-search">
        <Search width="14" height="14" aria-hidden="true" />
        <Input v-model="search" type="search" size="sm" placeholder="Cari nama atau WhatsApp…" />
      </label>
      <label class="cust-sort">
        Urutkan
        <select v-model="sortKey">
          <option value="spend">Belanja terbesar</option>
          <option value="orders">Paling sering</option>
          <option value="recent">Terbaru</option>
        </select>
      </label>
    </div>

    <div v-if="loading && !customers.length" class="cust-loading">
      <Skeleton v-for="n in 6" :key="n" :height="44" />
    </div>

    <EmptyState
      v-else-if="!filtered.length"
      title="Belum ada pelanggan"
      description="Data pelanggan terbentuk otomatis dari pesanan yang masuk."
    />

    <div v-else class="cust-table">
      <div class="cust-row cust-row--head">
        <span>Pelanggan</span>
        <span>Badge</span>
        <span>Pesanan</span>
        <span>Belanja</span>
        <span>Sisa</span>
        <span>Terakhir</span>
      </div>

      <button
        v-for="customer in filtered"
        :key="customer.wa"
        type="button"
        class="cust-row"
        :class="{ active: selected === customer.wa }"
        @click="selected = customer.wa"
      >
        <span class="cust-ident">
          <span class="cust-name">{{ customer.name }}</span>
          <span class="cust-wa mono">{{ formatWaDisplay(customer.wa) }}</span>
        </span>
        <span class="cust-badges">
          <Badge v-for="badge in badgeList(customer)" :key="badge.id" :tone="toneFor(badge.id)" size="sm">{{ badge.label }}</Badge>
          <span v-if="!badgeList(customer).length" class="cust-dash">—</span>
        </span>
        <span class="mono">{{ customer.orders }}×</span>
        <span class="mono">{{ rupiah(customer.spent) }}</span>
        <span class="mono" :class="{ due: customer.due > 0 }">{{ customer.due > 0 ? rupiah(customer.due) : '—' }}</span>
        <span class="cust-date">{{ tanggal(customer.last_at) }}</span>
      </button>
    </div>

    <aside v-if="selectedCustomer" class="cust-detail">
      <div class="cust-detail-head">
        <div>
          <h2 class="cust-detail-name">{{ selectedCustomer.name }}</h2>
          <p class="cust-detail-wa mono">{{ formatWaDisplay(selectedCustomer.wa) }}</p>
        </div>
        <a :href="waHref(selectedCustomer.wa)" target="_blank" rel="noopener">
          <Button variant="secondary" size="sm" :icon-left="MessageCircle">Chat</Button>
        </a>
      </div>

      <div class="cust-detail-facts">
        <span><b>{{ selectedCustomer.orders }}</b> pesanan</span>
        <span><b>{{ selectedCustomer.paid_orders }}</b> lunas</span>
        <span><b>{{ rupiah(selectedCustomer.spent) }}</b> total belanja</span>
        <span v-if="selectedCustomer.due > 0"><b>{{ rupiah(selectedCustomer.due) }}</b> belum lunas</span>
      </div>

      <p class="cust-detail-first">Pelanggan sejak {{ tanggal(selectedCustomer.first_at) }}</p>

      <ul class="cust-history">
        <li v-for="order in selectedCustomer.history" :key="order.code">
          <AppLink to="/admin/pesanan" class="cust-history-row">
            <span class="mono">{{ order.code }}</span>
            <span class="cust-history-service">{{ order.service_label }}</span>
            <StatusBadge :status="order.status" />
            <span class="mono">{{ rupiah(order.price) }}</span>
            <span class="cust-date">{{ tanggal(order.created_at) }}</span>
          </AppLink>
        </li>
      </ul>

      <p v-if="!selectedCustomer.history.length" class="cust-detail-first">Belum ada riwayat pesanan.</p>
    </aside>
  </div>
</template>

<style scoped>
.cust {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.cust-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
}

.cust-title {
  font-family: var(--font-display);
  font-size: 1.375rem;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--text-primary);
}

.cust-copy {
  margin-top: 0.1875rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.cust-error {
  font-size: 0.75rem;
  color: var(--danger);
}

.cust-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.cust-search {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  flex: 1 1 200px;
  max-width: 260px;
  padding-inline: 0.5rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--bg);
  color: var(--text-muted);
}

.cust-search :deep(input) {
  border: none;
  box-shadow: none;
  background: transparent;
  padding-inline: 0;
}

.cust-sort {
  display: flex;
  align-items: center;
  gap: 0.3125rem;
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.cust-sort select {
  height: 30px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--bg);
  color: var(--text-primary);
  font-size: 0.6875rem;
  padding-inline: 0.5rem;
  cursor: pointer;
}

.cust-loading {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.cust-table {
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
  overflow: hidden;
}

.cust-row {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 0.8fr) 70px 110px 110px 90px;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  padding: 0.5rem 0.625rem;
  border: none;
  border-bottom: 1px solid var(--border);
  background: transparent;
  text-align: left;
  font-size: 0.75rem;
  color: var(--text-secondary);
  cursor: pointer;
}

.cust-row:last-child {
  border-bottom: none;
}

.cust-row:hover {
  background: var(--surface-hover);
}

.cust-row.active {
  background: color-mix(in oklab, var(--accent) 6%, var(--bg));
  box-shadow: inset 2px 0 0 var(--accent);
}

.cust-row--head {
  background: var(--bg-subtle);
  font-family: var(--font-mono);
  font-size: 0.625rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
  cursor: default;
}

@media (max-width: 860px) {
  .cust-row,
  .cust-row--head {
    grid-template-columns: minmax(0, 1fr) 84px;
  }

  .cust-row--head span:nth-child(n + 3),
  .cust-row > :nth-child(n + 3) {
    display: none;
  }
}

.cust-ident {
  display: flex;
  flex-direction: column;
  gap: 0.0625rem;
}

.cust-name {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
}

.cust-wa {
  font-size: 0.625rem;
  color: var(--text-muted);
}

.mono {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
}

.due {
  color: var(--danger);
}

.cust-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.1875rem;
}

.cust-dash {
  color: var(--text-muted);
}

.cust-date {
  font-family: var(--font-mono);
  font-size: 0.625rem;
  color: var(--text-muted);
}

.cust-detail {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  padding: 0.875rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg-subtle);
}

.cust-detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.cust-detail-name {
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--text-primary);
}

.cust-detail-wa {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.cust-detail-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.cust-detail-facts b {
  color: var(--text-primary);
  font-weight: 600;
}

.cust-detail-first {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.cust-history {
  list-style: none;
  display: flex;
  flex-direction: column;
}

.cust-history-row {
  display: grid;
  grid-template-columns: 90px minmax(0, 1fr) 100px 90px 84px;
  align-items: center;
  gap: 0.5rem;
  padding: 0.375rem 0;
  border-bottom: 1px solid var(--border);
  font-size: 0.75rem;
  color: inherit;
  text-decoration: none;
}

.cust-history-row:last-child {
  border-bottom: none;
}

.cust-history-service {
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
