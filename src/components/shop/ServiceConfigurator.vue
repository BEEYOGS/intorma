<script setup lang="ts">
/**
 * Panel konfigurasi layanan: ukuran/jumlah + semua grup opsi dari server.
 *
 * Aturan tampilan mengikuti tipe grup (single / multi / count / breakdown) dan
 * setiap pilihan langsung memicu kalkulasi ulang harga lewat emit('change').
 * Komponen ini tidak menyimpan total; pemanggil yang memegang hasil quote agar
 * tidak ada dua sumber kebenaran harga.
 */
import { computed } from 'vue';
import { Info } from '@lucide/vue';
import Input from '../ui/Input.vue';
import type { Service, ServiceOption, ServiceOptionGroup } from '../../lib/types';
import { optionPriceLabel, countGroupOption, countGroupFree } from '../../lib/pricing';
import { formatQty } from '../../lib/format';

const props = withDefaults(
  defineProps<{
    service: Service;
    selection: Record<string, string[]>;
    qty?: string;
    widthCm?: string;
    heightCm?: string;
    disabled?: boolean;
  }>(),
  { qty: '', widthCm: '', heightCm: '', disabled: false },
);

const model = defineModel<Record<string, string[]>>('selection', { required: true });
const qtyModel = defineModel<string>('qty');
const widthModel = defineModel<string>('widthCm');
const heightModel = defineModel<string>('heightCm');

void props;

const mode = computed(() => props.service.pricing_model ?? 'flat');
const groups = computed(() => (props.service.option_groups ?? []).filter((group) => group.options.some((option) => option.active !== false)));

const activeGroup = (code: string): ServiceOptionGroup | undefined => groups.value.find((group) => group.code === code);

function picked(group: ServiceOptionGroup): string[] {
  return model.value[group.code] ?? [];
}

function setPicked(group: ServiceOptionGroup, codes: string[]) {
  model.value = { ...model.value, [group.code]: codes };
}

function toggleOption(group: ServiceOptionGroup, option: ServiceOption) {
  const current = picked(group);
  if (group.select_type === 'single') {
    setPicked(group, [option.code]);
    return;
  }
  const next = current.includes(option.code)
    ? current.filter((code) => code !== option.code)
    : [...current, option.code];
  setPicked(group, next);
}

function isActive(group: ServiceOptionGroup, option: ServiceOption): boolean {
  if (group.select_type === 'count' || group.select_type === 'breakdown') {
    const current = picked(group)[0] ?? '';
    return current === option.code || current.startsWith(option.code + ':');
  }
  return picked(group).includes(option.code);
}

/** Grup count: satu pilihan (tier) + jumlah pcs; nilai disimpan sebagai "kode:jumlah". */
function countValue(group: ServiceOptionGroup): { option: ServiceOption | undefined; qty: number } {
  const raw = picked(group)[0] ?? '';
  const [code, qtyText] = raw.split(':');
  const option = group.options.find((candidate) => candidate.code === code) ?? countGroupOption(group);
  const qty = Number(qtyText);
  return { option, qty: Number.isFinite(qty) && qty > 0 ? qty : option ? countGroupFree(option) : 1 };
}

function setCountQty(group: ServiceOptionGroup, value: number) {
  const { option } = countValue(group);
  if (!option) return;
  const safe = Math.max(1, Math.floor(Number.isFinite(value) ? value : 1));
  setPicked(group, [option.code + ':' + safe]);
}

function chooseCountTier(group: ServiceOptionGroup, option: ServiceOption) {
  const { qty } = countValue(group);
  setPicked(group, [option.code + ':' + (qty > 0 ? qty : countGroupFree(option))]);
}

/** Grup breakdown: tiap opsi punya jumlah sendiri, disimpan "kode:jumlah". */
function breakdownQty(group: ServiceOptionGroup, option: ServiceOption): number {
  const raw = picked(group).find((entry) => entry.startsWith(option.code + ':'));
  const qty = Number(raw?.split(':')[1]);
  return Number.isFinite(qty) && qty > 0 ? qty : 0;
}

function setBreakdownQty(group: ServiceOptionGroup, option: ServiceOption, value: number) {
  const others = picked(group).filter((entry) => !entry.startsWith(option.code + ':'));
  const safe = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
  setPicked(group, safe > 0 ? [...others, option.code + ':' + safe] : others);
}

const hasCountGroup = computed(() => groups.value.some((group) => group.select_type === 'count'));
const hasBreakdownGroup = computed(() => groups.value.some((group) => group.select_type === 'breakdown'));

const sizeHint = computed(() => {
  if (mode.value !== 'area') return '';
  const w = Number(widthModel.value);
  const h = Number(heightModel.value);
  if (!(w > 0 && h > 0)) return '';
  // Lebar/tinggi dalam cm; 1 m² = 10.000 cm².
  return ((w * h) / 10000).toFixed(2).replace('.', ',') + ' m² per unit';
});
</script>

<template>
  <div class="config">
    <!-- Jumlah / ukuran -->
    <fieldset v-if="!hasCountGroup && !hasBreakdownGroup" class="config-block">
      <legend class="block-legend">Jumlah</legend>
      <div class="qty-row">
        <Input v-model="qtyModel" type="number" :min="service.min_qty" :max="service.max_qty" inputmode="numeric" :disabled="disabled" />
        <span class="qty-unit">{{ service.unit_label || 'unit' }}</span>
      </div>
      <p class="block-help">
        Minimal {{ formatQty(service.min_qty) }}{{ service.unit_label ? ' ' + service.unit_label : '' }}.
        {{ service.max_qty ? 'Maksimal ' + formatQty(service.max_qty) + '.' : '' }}
      </p>
    </fieldset>

    <fieldset v-if="mode === 'area'" class="config-block">
      <legend class="block-legend">Ukuran (cm)</legend>
      <div class="size-row">
        <label class="size-field">
          <span>Lebar</span>
          <Input v-model="widthModel" type="number" min="1" inputmode="decimal" :disabled="disabled" />
        </label>
        <span class="size-x" aria-hidden="true">×</span>
        <label class="size-field">
          <span>Tinggi</span>
          <Input v-model="heightModel" type="number" min="1" inputmode="decimal" :disabled="disabled" />
        </label>
      </div>
      <p v-if="sizeHint" class="block-help">Luas {{ sizeHint }}</p>
      <p v-else class="block-help">Isi lebar dan tinggi untuk melihat luas dan harga.</p>
    </fieldset>

    <!-- Grup opsi -->
    <fieldset v-for="group in groups" :key="group.code" class="config-block">
      <legend class="block-legend">
        {{ group.label }}
        <span v-if="group.required" class="req">wajib</span>
        <span v-else class="opt">opsional</span>
      </legend>
      <p v-if="group.help" class="block-help">{{ group.help }}</p>

      <!-- Tier pcs (mis. 1-9, 10-49) -->
      <template v-if="group.select_type === 'count'">
        <div class="opt-grid">
          <button
            v-for="option in group.options.filter((o) => o.active !== false)"
            :key="option.code"
            type="button"
            class="opt"
            :class="{ active: countValue(group).option?.code === option.code }"
            :aria-pressed="countValue(group).option?.code === option.code"
            :disabled="disabled"
            @click="chooseCountTier(group, option)"
          >
            <span class="opt-label">{{ option.label }}</span>
            <span class="opt-price">{{ optionPriceLabel(service, option) }}</span>
          </button>
        </div>
        <div class="qty-row">
          <Input
            type="number"
            min="1"
            inputmode="numeric"
            :model-value="countValue(group).qty"
            :disabled="disabled"
            @update:model-value="setCountQty(group, Number($event))"
          />
          <span class="qty-unit">pcs</span>
        </div>
      </template>

      <!-- Rincian per opsi dengan jumlah -->
      <template v-else-if="group.select_type === 'breakdown'">
        <div class="breakdown-list">
          <div v-for="option in group.options.filter((o) => o.active !== false)" :key="option.code" class="breakdown-row">
            <div class="breakdown-info">
              <span class="opt-label">{{ option.label }}</span>
              <span class="opt-price">{{ optionPriceLabel(service, option) }}</span>
            </div>
            <Input
              type="number"
              min="0"
              inputmode="numeric"
              size="sm"
              class="breakdown-qty"
              :model-value="breakdownQty(group, option)"
              :disabled="disabled"
              @update:model-value="setBreakdownQty(group, option, Number($event))"
            />
          </div>
        </div>
      </template>

      <!-- Pilihan tunggal / ganda -->
      <template v-else>
        <div class="opt-grid">
          <button
            v-for="option in group.options.filter((o) => o.active !== false)"
            :key="option.code"
            type="button"
            class="opt"
            :class="{ active: isActive(group, option) }"
            :aria-pressed="isActive(group, option)"
            :disabled="disabled"
            @click="toggleOption(group, option)"
          >
            <span class="opt-label">{{ option.label }}</span>
            <span class="opt-price">{{ optionPriceLabel(service, option) }}</span>
          </button>
        </div>
      </template>
    </fieldset>

    <p v-if="service.requires_file" class="file-note">
      <Info width="13" height="13" aria-hidden="true" />
      <span>Layanan ini butuh berkas desain. Unggah tautan file setelah pesanan dibuat.</span>
    </p>

    <p v-if="service.price_note" class="price-note">{{ service.price_note }}</p>
  </div>
</template>

<style scoped>
.config {
  display: flex;
  flex-direction: column;
  gap: 1.125rem;
}

.config-block {
  border: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.block-legend {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--text-primary);
  padding: 0;
  letter-spacing: -0.01em;
}

.req,
.opt {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 0.0625rem 0.3125rem;
  border-radius: 3px;
  border: 1px solid var(--border);
  color: var(--text-muted);
}

.req {
  border-color: color-mix(in oklab, var(--accent) 34%, transparent);
  color: var(--accent);
}

.block-help {
  font-size: 0.75rem;
  line-height: 1.5;
  color: var(--text-muted);
}

.qty-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  max-width: 220px;
}

.qty-unit {
  font-family: var(--font-mono);
  font-size: 0.75rem;
  color: var(--text-muted);
}

.size-row {
  display: flex;
  align-items: flex-end;
  gap: 0.5rem;
  max-width: 380px;
}

.size-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  flex: 1;
}

.size-field span {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.size-x {
  padding-bottom: 0.75rem;
  color: var(--text-muted);
  font-size: 0.75rem;
}

.opt-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 0.375rem;
}

.opt {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.125rem;
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg);
  text-align: left;
  cursor: pointer;
  transition:
    border-color 140ms ease,
    background-color 140ms ease,
    box-shadow 140ms ease;
}

.opt:hover:not(:disabled) {
  border-color: var(--border-strong);
}

.opt.active {
  border-color: var(--text-primary);
  background: color-mix(in oklab, var(--text-primary) 4%, var(--bg));
  box-shadow: inset 0 0 0 1px var(--text-primary);
}

.opt:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.opt-label {
  font-size: 0.8125rem;
  line-height: 1.35;
  color: var(--text-primary);
}

.opt-price {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.breakdown-list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  overflow: hidden;
}

.breakdown-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.4375rem 0.625rem;
  border-bottom: 1px solid var(--border);
}

.breakdown-row:last-child {
  border-bottom: none;
}

.breakdown-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.breakdown-qty {
  max-width: 84px;
  flex-shrink: 0;
}

.file-note {
  display: flex;
  align-items: flex-start;
  gap: 0.375rem;
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-sm);
  background: var(--bg-subtle);
  font-size: 0.75rem;
  line-height: 1.5;
  color: var(--text-secondary);
}

.file-note svg {
  flex-shrink: 0;
  margin-top: 0.125rem;
  color: var(--accent);
}

.price-note {
  font-size: 0.75rem;
  line-height: 1.5;
  color: var(--text-muted);
  padding-top: 0.625rem;
  border-top: 1px dashed var(--border);
}
</style>
