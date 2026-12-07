<script setup lang="ts">
/**
 * Inventaris bahan.
 *
 * Dua pekerjaan di layar ini: melihat stok yang menipis, dan mencatat
 * pergerakan stok (masuk/keluar/opname) dengan catatan yang jelas. Semua
 * pergerakan meninggalkan jejak audit di server; UI hanya menampilkan hasilnya.
 */
import { computed, onMounted, ref } from 'vue';
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, Plus, RefreshCw } from '@lucide/vue';
import Badge from '../../components/ui/Badge.vue';
import Button from '../../components/ui/Button.vue';
import EmptyState from '../../components/ui/EmptyState.vue';
import Field from '../../components/ui/Field.vue';
import Input from '../../components/ui/Input.vue';
import Modal from '../../components/ui/Modal.vue';
import Skeleton from '../../components/ui/Skeleton.vue';
import Textarea from '../../components/ui/Textarea.vue';
import { api } from '../../lib/api';
import { notify, errorMessage } from '../../stores/toast';
import { formatQty, tanggalJam } from '../../lib/format';
import type { InventoryItem, InventoryMovement, InventoryMovementType } from '../../lib/types';

const CATEGORY_LABEL: Record<InventoryItem['category'], string> = {
  media: 'Media cetak',
  ink: 'Tinta',
  paper: 'Kertas',
  finishing: 'Finishing',
  other: 'Lainnya',
};

const items = ref<InventoryItem[]>([]);
const movements = ref<InventoryMovement[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const busy = ref(false);
const filter = ref<'semua' | 'menipis'>('semua');

const moveTarget = ref<InventoryItem | null>(null);
const moveType = ref<InventoryMovementType>('in');
const moveQty = ref('1');
const moveNote = ref('');
const moveError = ref<string | null>(null);

const createOpen = ref(false);
const newItem = ref({ name: '', category: 'media' as InventoryItem['category'], unit: 'lembar', minimum_quantity: 0 });

async function load() {
  loading.value = true;
  try {
    const result = await api.adminGetInventory();
    items.value = result.items;
    movements.value = result.movements;
    error.value = null;
  } catch (cause) {
    error.value = errorMessage(cause);
  } finally {
    loading.value = false;
  }
}

onMounted(load);

const lowStock = computed(() => items.value.filter((item) => item.quantity <= item.minimum_quantity));

const visibleItems = computed(() =>
  filter.value === 'menipis' ? lowStock.value : items.value,
);

function openMove(item: InventoryItem, type: InventoryMovementType) {
  moveTarget.value = item;
  moveType.value = type;
  moveQty.value = '1';
  moveNote.value = '';
  moveError.value = null;
}

async function submitMove() {
  if (!moveTarget.value) return;
  const quantity = Number(moveQty.value);
  if (!Number.isFinite(quantity) || quantity <= 0) {
    moveError.value = 'Jumlah harus lebih dari 0.';
    return;
  }
  if (!moveNote.value.trim()) {
    moveError.value = 'Catatan wajib diisi agar perubahan stok bisa ditelusuri.';
    return;
  }
  busy.value = true;
  try {
    await api.adminRecordInventoryMovement(moveTarget.value.id, {
      type: moveType.value,
      quantity,
      note: moveNote.value.trim(),
    });
    notify.success('Stok diperbarui');
    moveTarget.value = null;
    await load();
  } catch (cause) {
    moveError.value = errorMessage(cause);
  } finally {
    busy.value = false;
  }
}

async function stocktake(item: InventoryItem) {
  const raw = prompt('Jumlah fisik ' + item.name + ' (' + item.unit + '):', String(item.quantity));
  if (raw === null) return;
  const quantity = Number(raw);
  if (!Number.isFinite(quantity) || quantity < 0) {
    notify.error('Jumlah tidak valid');
    return;
  }
  try {
    const result = await api.adminRecordInventoryStocktake(item.id, {
      quantity,
      note: 'Opname fisik oleh admin',
    });
    notify.success(result.unchanged ? 'Stok sesuai catatan' : 'Stok disesuaikan ke ' + formatQty(quantity) + ' ' + item.unit);
    await load();
  } catch (cause) {
    notify.error('Opname gagal', errorMessage(cause));
  }
}

async function createItem() {
  if (!newItem.value.name.trim()) {
    notify.error('Nama bahan wajib diisi');
    return;
  }
  busy.value = true;
  try {
    await api.adminCreateInventoryItem({ ...newItem.value, name: newItem.value.name.trim() });
    notify.success('Bahan ditambahkan');
    createOpen.value = false;
    newItem.value = { name: '', category: 'media', unit: 'lembar', minimum_quantity: 0 };
    await load();
  } catch (cause) {
    notify.error('Gagal menambah bahan', errorMessage(cause));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="inv">
    <header class="inv-head">
      <div>
        <h1 class="inv-title">Inventaris</h1>
        <p class="inv-copy">
          {{ items.length }} bahan tercatat · {{ lowStock.length }} di bawah minimum.
        </p>
      </div>
      <div class="inv-head-actions">
        <Button variant="secondary" size="sm" :icon-left="RefreshCw" :loading="loading" @click="load">Segarkan</Button>
        <Button variant="primary" size="sm" :icon-left="Plus" @click="createOpen = true">Tambah bahan</Button>
      </div>
    </header>

    <p v-if="error" class="inv-error" role="alert">{{ error }}</p>

    <div class="inv-filter">
      <button type="button" :class="{ active: filter === 'semua' }" @click="filter = 'semua'">Semua</button>
      <button type="button" :class="{ active: filter === 'menipis' }" @click="filter = 'menipis'">
        Menipis<span v-if="lowStock.length"> · {{ lowStock.length }}</span>
      </button>
    </div>

    <div v-if="loading" class="inv-loading">
      <Skeleton v-for="n in 5" :key="n" :height="48" />
    </div>

    <EmptyState
      v-else-if="!visibleItems.length"
      title="Belum ada bahan tercatat"
      description="Tambahkan bahan baku agar sisa stok dan rencana restok bisa dilacak."
    />

    <div v-else class="inv-table">
      <div class="inv-row inv-row--head">
        <span>Bahan</span>
        <span>Kategori</span>
        <span>Stok</span>
        <span>Minimum</span>
        <span />
      </div>

      <div v-for="item in visibleItems" :key="item.id" class="inv-row">
        <div class="inv-name-cell">
          <span class="inv-name">{{ item.name }}</span>
          <Badge v-if="item.quantity <= item.minimum_quantity" tone="warning" size="sm">
            <AlertTriangle width="10" height="10" /> Menipis
          </Badge>
        </div>
        <span class="inv-cat">{{ CATEGORY_LABEL[item.category] }}</span>
        <span class="mono">{{ formatQty(item.quantity) }} {{ item.unit }}</span>
        <span class="mono muted">{{ formatQty(item.minimum_quantity) }} {{ item.unit }}</span>
        <div class="inv-actions">
          <button type="button" class="icon-btn" title="Stok masuk" @click="openMove(item, 'in')"><ArrowDownToLine width="13" height="13" /></button>
          <button type="button" class="icon-btn" title="Stok keluar" @click="openMove(item, 'out')"><ArrowUpFromLine width="13" height="13" /></button>
          <button type="button" class="icon-btn" title="Opname fisik" @click="stocktake(item)"><ClipboardCheck width="13" height="13" /></button>
        </div>
      </div>
    </div>

    <section class="inv-history">
      <h2 class="inv-sub">Pergerakan terakhir</h2>
      <EmptyState v-if="!movements.length" title="Belum ada pergerakan stok" description="Catatan muncul setiap kali stok masuk, keluar, atau diopname." />
      <ul v-else class="hist-list">
        <li v-for="movement in movements.slice(0, 20)" :key="movement.id" class="hist-row">
          <span class="hist-type" :class="movement.type">{{ movement.type === 'in' ? 'Masuk' : 'Keluar' }}</span>
          <span class="hist-name">{{ movement.item_name }}</span>
          <span class="mono">{{ formatQty(movement.previous_quantity) }} → {{ formatQty(movement.new_quantity) }}</span>
          <span class="hist-note">{{ movement.note }}</span>
          <span class="hist-date">{{ tanggalJam(movement.created_at) }}</span>
        </li>
      </ul>
    </section>

    <Modal :open="Boolean(moveTarget)" :title="(moveType === 'in' ? 'Stok masuk — ' : 'Stok keluar — ') + (moveTarget?.name ?? '')" @close="moveTarget = null">
      <div class="form">
        <Field label="Jumlah" :hint="moveTarget ? 'Satuan: ' + moveTarget.unit : ''">
          <Input v-model="moveQty" type="number" min="0.01" step="0.01" />
        </Field>
        <Field label="Catatan" hint="Mis. 'beli di Supplier A', 'sisa produksi INT-AB12'. Wajib agar bisa ditelusuri.">
          <Textarea v-model="moveNote" :rows="2" />
        </Field>
        <p v-if="moveError" class="inv-error" role="alert">{{ moveError }}</p>
      </div>
      <template #footer>
        <Button variant="ghost" @click="moveTarget = null">Batal</Button>
        <Button variant="primary" :loading="busy" @click="submitMove">Simpan</Button>
      </template>
    </Modal>

    <Modal :open="createOpen" title="Tambah bahan" @close="createOpen = false">
      <div class="form">
        <Field label="Nama bahan">
          <Input v-model="newItem.name" placeholder="Mis. Flexi China 280gr" />
        </Field>
        <div class="form-grid">
          <Field label="Kategori">
            <select v-model="newItem.category" class="native-select">
              <option value="media">Media cetak</option>
              <option value="ink">Tinta</option>
              <option value="paper">Kertas</option>
              <option value="finishing">Finishing</option>
              <option value="other">Lainnya</option>
            </select>
          </Field>
          <Field label="Satuan">
            <Input v-model="newItem.unit" placeholder="lembar / roll / ml" />
          </Field>
          <Field label="Stok minimum">
            <Input v-model="newItem.minimum_quantity" type="number" min="0" />
          </Field>
        </div>
      </div>
      <template #footer>
        <Button variant="ghost" @click="createOpen = false">Batal</Button>
        <Button variant="primary" :loading="busy" @click="createItem">Tambah</Button>
      </template>
    </Modal>
  </div>
</template>

<style scoped>
.inv {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.inv-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
}

.inv-head-actions {
  display: flex;
  gap: 0.375rem;
}

.inv-title {
  font-family: var(--font-display);
  font-size: 1.375rem;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--text-primary);
}

.inv-copy {
  margin-top: 0.1875rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.inv-error {
  font-size: 0.75rem;
  color: var(--danger);
}

.inv-filter {
  display: inline-flex;
  padding: 2px;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--bg-subtle);
}

.inv-filter button {
  height: 26px;
  padding-inline: 0.625rem;
  border: none;
  border-radius: 9999px;
  background: transparent;
  font-size: 0.6875rem;
  color: var(--text-muted);
  cursor: pointer;
}

.inv-filter button.active {
  background: var(--bg);
  color: var(--text-primary);
}

.inv-loading {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.inv-table {
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
  overflow: hidden;
}

.inv-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 120px 120px 120px 110px;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.625rem;
  border-bottom: 1px solid var(--border);
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.inv-row:last-child {
  border-bottom: none;
}

.inv-row--head {
  background: var(--bg-subtle);
  font-family: var(--font-mono);
  font-size: 0.625rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

@media (max-width: 760px) {
  .inv-row,
  .inv-row--head {
    grid-template-columns: minmax(0, 1fr) 90px;
  }

  .inv-row--head span:nth-child(2),
  .inv-row--head span:nth-child(4),
  .inv-row > :nth-child(2),
  .inv-row > :nth-child(4) {
    display: none;
  }
}

.inv-name-cell {
  display: flex;
  align-items: center;
  gap: 0.3125rem;
  min-width: 0;
}

.inv-name {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
}

.inv-cat {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.mono {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  color: var(--text-primary);
}

.muted {
  color: var(--text-muted);
}

.inv-actions {
  display: flex;
  gap: 0.125rem;
  justify-content: flex-end;
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}

.icon-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.inv-history {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.inv-sub {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
}

.hist-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  overflow: hidden;
}

.hist-row {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr) 140px minmax(0, 1.2fr) 110px;
  align-items: center;
  gap: 0.5rem;
  padding: 0.375rem 0.625rem;
  border-bottom: 1px solid var(--border);
  font-size: 0.6875rem;
  color: var(--text-secondary);
}

.hist-row:last-child {
  border-bottom: none;
}

.hist-type {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 0.0625rem 0.3125rem;
  border-radius: 9999px;
  text-align: center;
}

.hist-type.in {
  background: color-mix(in oklab, var(--success) 12%, transparent);
  color: color-mix(in oklab, var(--success) 80%, var(--text-primary));
}

.hist-type.out {
  background: color-mix(in oklab, var(--danger) 10%, transparent);
  color: var(--danger);
}

.hist-name {
  color: var(--text-primary);
}

.hist-note {
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hist-date {
  font-family: var(--font-mono);
  font-size: 0.625rem;
  color: var(--text-muted);
}

.form {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 0.5rem;
}

.native-select {
  width: 100%;
  height: 40px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text-primary);
  font-size: 0.8125rem;
  padding-inline: 0.5rem;
}
</style>
