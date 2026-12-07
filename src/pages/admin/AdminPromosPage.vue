<script setup lang="ts">
/**
 * Kode promo.
 *
 * Aturan yang ditegakkan server dan ditampilkan di sini:
 * - kode unik & huruf besar;
 * - promo persen bisa dibatasi maksimum potongan (max_discount);
 * - min_order mencegah kode dipakai di pesanan terlalu kecil.
 * Setiap baris memperlihatkan berapa kali kode sudah dipakai agar evaluasi
 * kampanye tidak perlu buka analitik.
 */
import { computed, ref } from 'vue';
import { CirclePlus, Pencil, Power, Trash2 } from '@lucide/vue';
import Badge from '../../components/ui/Badge.vue';
import Button from '../../components/ui/Button.vue';
import EmptyState from '../../components/ui/EmptyState.vue';
import Field from '../../components/ui/Field.vue';
import Input from '../../components/ui/Input.vue';
import Modal from '../../components/ui/Modal.vue';
import Skeleton from '../../components/ui/Skeleton.vue';
import Switch from '../../components/ui/Switch.vue';
import CopyButton from '../../components/ui/CopyButton.vue';
import { useAdminData } from '../../stores/admin-data';
import { notify, errorMessage } from '../../stores/toast';
import { api } from '../../lib/api';
import { rupiah } from '../../lib/format';
import type { PromoCode } from '../../lib/types';

const { data, loading, error, reload } = useAdminData();

const promos = computed(() => data.value?.promos ?? []);
const filter = ref<'semua' | 'aktif' | 'nonaktif'>('semua');

const filtered = computed(() =>
  promos.value.filter((promo) => {
    if (filter.value === 'aktif') return promo.active;
    if (filter.value === 'nonaktif') return !promo.active;
    return true;
  }),
);

const editor = ref<PromoCode | null>(null);
const creating = ref(false);
const draft = ref<Partial<PromoCode>>({});
const busyId = ref<string | null>(null);
const formError = ref<string | null>(null);

const template: Partial<PromoCode> = {
  code: '',
  description: '',
  type: 'percent',
  value: 10,
  min_order: 0,
  max_discount: null,
  active: true,
};

function openCreate() {
  editor.value = null;
  creating.value = true;
  draft.value = { ...template };
  formError.value = null;
}

function openEdit(promo: PromoCode) {
  creating.value = false;
  editor.value = promo;
  draft.value = { ...promo };
  formError.value = null;
}

function closeEditor() {
  creating.value = false;
  editor.value = null;
  formError.value = null;
}

function validate(): string | null {
  const code = (draft.value.code ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return 'Kode 3–20 karakter: huruf, angka, garis bawah, atau strip.';
  const duplicate = promos.value.find(
    (promo) => promo.code.toUpperCase() === code && promo.id !== draft.value.id,
  );
  if (duplicate) return 'Kode ' + code + ' sudah dipakai.';
  if (draft.value.type === 'percent' && (Number(draft.value.value) <= 0 || Number(draft.value.value) > 100)) {
    return 'Potongan persen harus antara 1 dan 100.';
  }
  if (draft.value.type === 'fixed' && Number(draft.value.value) <= 0) {
    return 'Potongan nominal harus lebih dari 0.';
  }
  return null;
}

async function save() {
  const problem = validate();
  if (problem) {
    formError.value = problem;
    return;
  }
  busyId.value = draft.value.id ?? 'new';
  try {
    const payload: Partial<PromoCode> = {
      code: (draft.value.code ?? '').trim().toUpperCase(),
      description: (draft.value.description ?? '').trim(),
      type: draft.value.type,
      value: Number(draft.value.value ?? 0),
      min_order: Number(draft.value.min_order ?? 0),
      max_discount: draft.value.max_discount == null || draft.value.max_discount === 0 ? null : Number(draft.value.max_discount),
      active: Boolean(draft.value.active),
    };
    if (creating.value) await api.adminCreatePromo(payload);
    else if (editor.value) await api.adminUpdatePromo(editor.value.id, payload);
    notify.success('Promo disimpan');
    closeEditor();
    await reload({ force: true });
  } catch (cause) {
    formError.value = errorMessage(cause);
  } finally {
    busyId.value = null;
  }
}

async function toggle(promo: PromoCode) {
  busyId.value = promo.id;
  try {
    await api.adminUpdatePromo(promo.id, { active: !promo.active });
    notify.success(promo.active ? 'Promo dinonaktifkan' : 'Promo diaktifkan');
    await reload({ force: true });
  } catch (cause) {
    notify.error('Gagal mengubah promo', errorMessage(cause));
  } finally {
    busyId.value = null;
  }
}

async function remove(promo: PromoCode) {
  if (!confirm('Hapus promo ' + promo.code + '? Riwayat pemakaian tidak terhapus dari pesanan lama.')) return;
  busyId.value = promo.id;
  try {
    await api.adminDeletePromo(promo.id);
    notify.success('Promo dihapus');
    await reload({ force: true });
  } catch (cause) {
    notify.error('Gagal menghapus promo', errorMessage(cause));
  } finally {
    busyId.value = null;
  }
}

function valueLabel(promo: PromoCode): string {
  return promo.type === 'percent' ? promo.value + '%' : rupiah(promo.value);
}
</script>

<template>
  <div class="promo">
    <header class="promo-head">
      <div>
        <h1 class="promo-title">Promo</h1>
        <p class="promo-copy">
          {{ promos.filter((p) => p.active).length }} aktif dari {{ promos.length }} kode · total
          {{ promos.reduce((sum, p) => sum + p.used_count, 0) }}× dipakai.
        </p>
      </div>
      <Button variant="primary" size="sm" :icon-left="CirclePlus" @click="openCreate">Buat kode</Button>
    </header>

    <p v-if="error" class="promo-error" role="alert">{{ error }}</p>

    <div class="promo-filter">
      <button v-for="option in ['semua', 'aktif', 'nonaktif']" :key="option" type="button" :class="{ active: filter === option }" @click="filter = option">
        {{ option === 'semua' ? 'Semua' : option === 'aktif' ? 'Aktif' : 'Nonaktif' }}
      </button>
    </div>

    <div v-if="loading && !promos.length" class="promo-loading">
      <Skeleton v-for="n in 3" :key="n" :height="64" />
    </div>

    <EmptyState
      v-else-if="!filtered.length"
      title="Belum ada kode promo"
      description="Buat kode pertama untuk kampanye musiman atau pelanggan setia."
    >
      <template #action>
        <Button variant="primary" size="sm" @click="openCreate">Buat kode promo</Button>
      </template>
    </EmptyState>

    <ul v-else class="promo-list">
      <li v-for="promo in filtered" :key="promo.id" class="promo-card">
        <div class="promo-card-main">
          <div class="promo-code-row">
            <span class="promo-code">{{ promo.code }}</span>
            <CopyButton :value="promo.code" label="Salin kode" />
            <Badge :tone="promo.active ? 'success' : 'neutral'" size="sm" dot>{{ promo.active ? 'Aktif' : 'Nonaktif' }}</Badge>
          </div>
          <p class="promo-desc">{{ promo.description || 'Tanpa deskripsi' }}</p>
          <div class="promo-facts">
            <span class="fact">Potongan <b>{{ valueLabel(promo) }}</b></span>
            <span class="fact">Min. order <b>{{ promo.min_order ? rupiah(promo.min_order) : 'tanpa minimum' }}</b></span>
            <span v-if="promo.max_discount" class="fact">Maks. potongan <b>{{ rupiah(promo.max_discount) }}</b></span>
            <span class="fact">Dipakai <b>{{ promo.used_count }}×</b></span>
          </div>
        </div>

        <div class="promo-card-actions">
          <Button variant="ghost" size="sm" :icon-left="Pencil" @click="openEdit(promo)">Sunting</Button>
          <Button variant="ghost" size="sm" :icon-left="Power" :loading="busyId === promo.id" @click="toggle(promo)">
            {{ promo.active ? 'Nonaktifkan' : 'Aktifkan' }}
          </Button>
          <button type="button" class="icon-btn" aria-label="Hapus promo" @click="remove(promo)"><Trash2 width="13" height="13" /></button>
        </div>
      </li>
    </ul>

    <Modal
      :open="creating || Boolean(editor)"
      :title="creating ? 'Buat kode promo' : 'Sunting ' + (editor?.code ?? '')"
      @close="closeEditor"
    >
      <div class="form">
        <Field label="Kode" hint="Dipakai pelanggan saat checkout, tanpa spasi.">
          <Input v-model="draft.code" placeholder="MERDEKA25" :maxlength="20" />
        </Field>
        <Field label="Deskripsi" hint="Tampil ke pelanggan bila diperlukan; kosongkan bila tidak perlu.">
          <Input v-model="draft.description" placeholder="Diskon kemerdekaan" />
        </Field>
        <div class="form-grid">
          <Field label="Tipe potongan">
            <select v-model="draft.type" class="native-select">
              <option value="percent">Persen (%)</option>
              <option value="fixed">Nominal (Rp)</option>
            </select>
          </Field>
          <Field label="Nilai">
            <Input v-model="draft.value" type="number" min="1" />
          </Field>
          <Field label="Minimum order (Rp)" hint="0 = tanpa minimum.">
            <Input v-model="draft.min_order" type="number" min="0" />
          </Field>
          <Field label="Maksimum potongan (Rp)" hint="Khusus persen. Kosongkan bila tanpa batas.">
            <Input v-model="draft.max_discount" type="number" min="0" />
          </Field>
        </div>
        <label class="form-switch">
          <Switch :model-value="Boolean(draft.active)" @update:model-value="draft.active = $event" />
          <span>Aktif dan bisa dipakai</span>
        </label>
        <p v-if="formError" class="promo-error" role="alert">{{ formError }}</p>
      </div>
      <template #footer>
        <Button variant="ghost" @click="closeEditor">Batal</Button>
        <Button variant="primary" :loading="busyId !== null" @click="save">{{ creating ? 'Buat promo' : 'Simpan' }}</Button>
      </template>
    </Modal>
  </div>
</template>

<style scoped>
.promo {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.promo-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
}

.promo-title {
  font-family: var(--font-display);
  font-size: 1.375rem;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--text-primary);
}

.promo-copy {
  margin-top: 0.1875rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.promo-error {
  font-size: 0.75rem;
  color: var(--danger);
}

.promo-filter {
  display: inline-flex;
  padding: 2px;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--bg-subtle);
}

.promo-filter button {
  height: 26px;
  padding-inline: 0.625rem;
  border: none;
  border-radius: 9999px;
  background: transparent;
  font-size: 0.6875rem;
  color: var(--text-muted);
  cursor: pointer;
}

.promo-filter button.active {
  background: var(--bg);
  color: var(--text-primary);
}

.promo-loading {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.promo-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.promo-card {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.625rem;
  padding: 0.75rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
}

.promo-card-main {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
}

.promo-code-row {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.promo-code {
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--text-primary);
}

.promo-desc {
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.promo-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.fact b {
  font-weight: 500;
  color: var(--text-primary);
}

.promo-card-actions {
  display: flex;
  align-items: center;
  gap: 0.125rem;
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
  color: var(--danger);
  border-color: color-mix(in oklab, var(--danger) 40%, transparent);
}

.form {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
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

.form-switch {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-secondary);
}
</style>
