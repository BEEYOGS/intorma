<script setup lang="ts">
/**
 * Kalkulator harga lintas layanan.
 *
 * Semua angka berasal dari /api/quote. Beberapa layanan bisa dibandingkan
 * sekaligus, lalu total gabungannya dikirim ke formulir pesanan agar
 * pelanggan tidak menghitung manual.
 */
import { computed, ref, watch } from 'vue';
import { ArrowRight, Calculator, Plus, Trash2 } from '@lucide/vue';
import AppLink from '../shell/AppLink.vue';
import Badge from '../components/ui/Badge.vue';
import Button from '../components/ui/Button.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import Skeleton from '../components/ui/Skeleton.vue';
import QuoteBreakdown from '../components/shop/QuoteBreakdown.vue';
import { api } from '../lib/api';
import { push } from '../lib/router';
import { errorMessage } from '../stores/toast';
import { addToCart, cartQuantity } from '../stores/cart';
import { bootstrapData, findService } from '../stores/bootstrap';
import { getDefaultSelection } from '../lib/pricing';
import { notify } from '../stores/toast';
import { rupiah } from '../lib/format';
import type { QuoteResponse, Service } from '../lib/types';

interface CalcRow {
  key: number;
  serviceId: string;
  qty: string;
  widthCm: string;
  heightCm: string;
  selection: Record<string, string[]>;
  quote: QuoteResponse | null;
  error: string | null;
  pending: boolean;
}

const data = bootstrapData();
const services = computed<Service[]>(() => data.value.services.filter((service) => service.active));

let seq = 0;
const rows = ref<CalcRow[]>([]);

function makeRow(service: Service): CalcRow {
  seq += 1;
  return {
    key: seq,
    serviceId: service.id,
    qty: String(service.min_qty ?? 1),
    widthCm: service.pricing_model === 'area' ? '100' : '',
    heightCm: service.pricing_model === 'area' ? '100' : '',
    selection: getDefaultSelection(service),
    quote: null,
    error: null,
    pending: false,
  };
}

watch(services, (list) => {
  if (rows.value.length || !list.length) return;
  rows.value = [makeRow(list[0])];
}, { immediate: true });

function addRow() {
  const service = services.value.find((item) => !rows.value.some((row) => row.serviceId === item.id)) ?? services.value[0];
  if (!service) return;
  rows.value = [...rows.value, makeRow(service)];
}

function removeRow(key: number) {
  rows.value = rows.value.filter((row) => row.key !== key);
}

function switchService(row: CalcRow, serviceId: string) {
  const service = services.value.find((item) => item.id === serviceId);
  if (!service) return;
  const fresh = makeRow(service);
  const next = rows.value.map((item) =>
    item.key === row.key
      ? { ...item, serviceId: service.id, qty: fresh.qty, widthCm: fresh.widthCm, heightCm: fresh.heightCm, selection: fresh.selection, quote: null, error: null }
      : item,
  );
  rows.value = next;
}

const timers = new Map<number, ReturnType<typeof setTimeout>>();

async function quoteRow(row: CalcRow) {
  const index = rows.value.findIndex((item) => item.key === row.key);
  if (index === -1) return;
  rows.value[index] = { ...rows.value[index], pending: true };
  try {
    const result = await api.quote({
      serviceId: row.serviceId,
      qty: row.qty,
      widthCm: row.widthCm,
      heightCm: row.heightCm,
      selected: row.selection,
    });
    rows.value[index] = { ...rows.value[index], quote: result.quote, error: null, pending: false };
  } catch (cause) {
    rows.value[index] = { ...rows.value[index], quote: null, error: errorMessage(cause), pending: false };
  }
}

function schedule({ key, serviceId, qty, widthCm, heightCm, selection }: CalcRow) {
  const existing = timers.get(key);
  if (existing) clearTimeout(existing);
  const snapshot = { key, serviceId, qty, widthCm, heightCm, selection } as CalcRow;
  timers.set(key, setTimeout(() => void quoteRow(snapshot), 340));
}

watch(
  () => rows.value.map((row) => ({ key: row.key, serviceId: row.serviceId, qty: row.qty, widthCm: row.widthCm, heightCm: row.heightCm, selection: row.selection })),
  (list, previous) => {
    const known = new Set((previous ?? []).map((row) => row.key));
    for (const row of list) {
      if (!known.has(row.key) || previous) schedule(row as CalcRow);
    }
  },
  { deep: true, immediate: true },
);

const grandTotal = computed(() => rows.value.reduce((sum, row) => sum + (row.quote?.total ?? 0), 0));
const anyPending = computed(() => rows.value.some((row) => row.pending));

function sendToOrder() {
  for (const row of rows.value) addToCart(row.serviceId, Number(row.qty) || 1);
  notify.info('Keranjang diperbarui', cartQuantity.value + ' pcs siap dipesan.');
  push('/order');
}

function serviceOf(row: CalcRow): Service | undefined {
  return findService(row.serviceId);
}

function updateSelection(row: CalcRow, group: string, option: string) {
  const service = serviceOf(row);
  if (!service) return;
  const groupDef = service.option_groups.find((item) => item.code === group);
  if (!groupDef) return;
  const current = row.selection[group] ?? [];
  const nextValues =
    groupDef.select_type === 'single'
      ? [option]
      : current.includes(option)
        ? current.filter((value) => value !== option)
        : [...current, option];
  row.selection = { ...row.selection, [group]: nextValues };
}

function toggle(row: CalcRow, group: string, option: string) {
  updateSelection(row, group, option);
}
</script>
<template>
  <div class="calc-page">
    <header class="calc-head">
      <h1 class="calc-title"><Calculator width="18" height="18" /> Kalkulator harga</h1>
      <p class="calc-sub">
        Bandingkan beberapa layanan sekaligus. Harga dihitung server memakai tarif resmi yang sama dengan invoice.
      </p>
    </header>

    <Skeleton v-if="!services.length" :height="200" />

    <EmptyState
      v-else-if="!rows.length"
      title="Belum ada layanan dipilih"
      description="Tambahkan satu layanan untuk mulai menghitung perkiraan biaya."
    />

    <template v-else>
      <div class="rows">
        <article v-for="row in rows" :key="row.key" class="row-card">
          <header class="row-head">
            <select
              class="row-select"
              :value="row.serviceId"
              :disabled="row.pending"
              @change="switchService(row, ($event.target as HTMLSelectElement).value)"
            >
              <option v-for="service in services" :key="service.id" :value="service.id">{{ service.name }}</option>
            </select>
            <Button
              v-if="rows.length > 1"
              variant="ghost"
              size="sm"
              :icon-left="Trash2"
              aria-label="Hapus baris"
              @click="removeRow(row.key)"
            />
          </header>

          <div class="row-fields">
            <label class="mini-field">
              <span>{{ serviceOf(row)?.unit_label || 'Jumlah' }}</span>
              <input v-model="row.qty" type="number" min="1" />
            </label>
            <template v-if="serviceOf(row)?.pricing_model === 'area'">
              <label class="mini-field">
                <span>Lebar (cm)</span>
                <input v-model="row.widthCm" type="number" min="1" />
              </label>
              <label class="mini-field">
                <span>Tinggi (cm)</span>
                <input v-model="row.heightCm" type="number" min="1" />
              </label>
            </template>
          </div>

          <div v-if="serviceOf(row)?.option_groups.length" class="row-options">
            <div v-for="group in serviceOf(row)?.option_groups ?? []" :key="group.code" class="opt-group">
              <span class="opt-label">{{ group.label }}</span>
              <div class="opt-chips">
                <button
                  v-for="option in group.options.filter((item) => item.active !== false)"
                  :key="option.code"
                  type="button"
                  class="opt-chip"
                  :class="{ active: (row.selection[group.code] ?? []).includes(option.code) }"
                  @click="toggle(row, group.code, option.code)"
                >
                  {{ option.label }}
                </button>
              </div>
            </div>
          </div>

          <QuoteBreakdown :quote="row.quote" :loading="row.pending" :error="row.error" />
        </article>
      </div>

      <div class="calc-actions">
        <Button variant="secondary" :icon-left="Plus" @click="addRow">Tambah layanan</Button>
      </div>

      <footer class="summary">
        <div class="summary-main">
          <span class="summary-label">Perkiraan total</span>
          <span class="summary-value" :class="{ pending: anyPending }">{{ rupiah(grandTotal) }}</span>
        </div>
        <div class="summary-actions">
          <Badge tone="neutral" size="sm">{{ rows.length }} layanan</Badge>
          <Button variant="primary" :icon-left="ArrowRight" @click="sendToOrder">Lanjut ke pesanan</Button>
        </div>
      </footer>

      <p class="calc-note">
        Angka di atas adalah perkiraan sebelum promo dan penyesuaian minimum order. Total final tetap mengikuti invoice
        studio setelah brief ditinjau.
      </p>
    </template>

    <AppLink to="/katalog" class="calc-link">Jelajahi seluruh katalog</AppLink>
  </div>
</template>
<style scoped>
.calc-page {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  max-width: 940px;
  margin-inline: auto;
  padding: 1rem;
}

.calc-head {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.calc-title {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  font-family: var(--font-display);
  font-size: 1.5rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--text-primary);
}

.calc-sub {
  font-size: 0.8125rem;
  color: var(--text-muted);
}

.rows {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

.row-card {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
}

.row-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.row-select {
  flex: 1;
  height: 30px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-size: 0.75rem;
  padding-inline: 0.4375rem;
}

.row-fields {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

.mini-field {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  flex: 1 1 110px;
}

.mini-field span {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.mini-field input {
  height: 30px;
  padding-inline: 0.5rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-size: 0.75rem;
}

.row-options {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.opt-group {
  display: flex;
  flex-direction: column;
  gap: 0.1875rem;
}

.opt-label {
  font-size: 0.625rem;
  color: var(--text-muted);
}

.opt-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}

.opt-chip {
  height: 24px;
  padding-inline: 0.4375rem;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: transparent;
  font-size: 0.625rem;
  color: var(--text-muted);
  cursor: pointer;
}

.opt-chip.active {
  border-color: var(--accent);
  background: color-mix(in oklab, var(--accent) 10%, transparent);
  color: color-mix(in oklab, var(--accent) 78%, var(--text-primary));
}

.calc-actions {
  display: flex;
  justify-content: flex-start;
}

.summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.75rem 0.875rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-strong);
  background: var(--surface);
}

.summary-main {
  display: flex;
  flex-direction: column;
  gap: 0.0625rem;
}

.summary-label {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.summary-value {
  font-family: var(--font-display);
  font-size: 1.5rem;
  font-weight: 600;
  color: var(--text-primary);
  transition: opacity 200ms var(--motion-ease);
}

.summary-value.pending {
  opacity: 0.55;
}

.summary-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.calc-note {
  font-size: 0.6875rem;
  line-height: 1.55;
  color: var(--text-muted);
}

.calc-link {
  font-size: 0.75rem;
  color: var(--accent);
  text-decoration: none;
}
</style>
