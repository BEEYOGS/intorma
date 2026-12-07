<script setup lang="ts">
/**
 * Layanan & Harga: satu tabel katalog plus penyunting harga.
 *
 * Aturan penting yang ditampilkan langsung di UI:
 * - kolom "Mulai Rp" dan "Min" berasal dari data, tidak ada angka hardcoded;
 * - harga dihitung server saat pelanggan memesan, jadi menonaktifkan layanan
 *   langsung menyembunyikannya dari katalog publik;
 * - audit harga (harga kosong / tidak wajar) ditampilkan sebagai saran, bukan
 *   blokir, karena keputusan akhir tetap di tangan pemilik.
 */
import { computed, ref } from 'vue';
import { AlertTriangle, CirclePlus, Pencil, Search, Trash2 } from '@lucide/vue';
import AppLink from '../../shell/AppLink.vue';
import Badge from '../../components/ui/Badge.vue';
import Button from '../../components/ui/Button.vue';
import EmptyState from '../../components/ui/EmptyState.vue';
import Input from '../../components/ui/Input.vue';
import Modal from '../../components/ui/Modal.vue';
import Skeleton from '../../components/ui/Skeleton.vue';
import Tabs from '../../components/ui/Tabs.vue';
import Field from '../../components/ui/Field.vue';
import Switch from '../../components/ui/Switch.vue';
import Textarea from '../../components/ui/Textarea.vue';
import PillFilter from '../../components/shop/PillFilter.vue';
import { useAdminData } from '../../stores/admin-data';
import { notify, errorMessage } from '../../stores/toast';
import { api } from '../../lib/api';
import { priceLabel, auditServicePricing } from '../../lib/pricing';
import { rupiah } from '../../lib/format';
import type { PricingMode, Service, ServiceCategory } from '../../lib/types';

const { data, loading, error, reload } = useAdminData();

const services = computed(() => data.value?.services ?? []);
const search = ref('');
const category = ref<ServiceCategory | 'semua'>('semua');
const onlyIssues = ref(false);
const editing = ref<Service | null>(null);
const savingId = ref<string | null>(null);
const creating = ref(false);
const createError = ref<string | null>(null);

const CATEGORY_LABEL: Record<ServiceCategory, string> = { design: 'Desain', print: 'Cetak', other: 'Lainnya' };

const allWarnings = computed(() => auditServicePricing(services.value));
const issuesFor = (id: string) => allWarnings.value.filter((warning) => warning.service_id === id);
const issueCount = computed(() => new Set(allWarnings.value.map((warning) => warning.service_id)).size);

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase();
  return services.value
    .filter((service) => {
      if (category.value !== 'semua' && service.category !== category.value) return false;
      if (onlyIssues.value && issuesFor(service.id).length === 0) return false;
      if (!q) return true;
      return (service.name + ' ' + service.id + ' ' + service.blurb).toLowerCase().includes(q);
    })
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
});

const categoryTabs = computed(() => {
  const counts = new Map<string, number>();
  for (const service of services.value) counts.set(service.category, (counts.get(service.category) ?? 0) + 1);
  return [
    { value: 'semua', label: 'Semua', badge: services.value.length },
    { value: 'design', label: 'Desain', badge: counts.get('design') ?? 0 },
    { value: 'print', label: 'Cetak', badge: counts.get('print') ?? 0 },
    { value: 'other', label: 'Lainnya', badge: counts.get('other') ?? 0 },
  ];
});

const draft = ref<Partial<Service>>({});

function openEditor(service: Service) {
  editing.value = service;
  draft.value = { ...service };
}

async function toggleActive(service: Service) {
  savingId.value = service.id;
  try {
    await api.adminUpdateService(service.id, { active: !service.active });
    notify.success(service.active ? service.name + ' disembunyikan dari katalog' : service.name + ' tampil di katalog');
    await reload({ force: true });
  } catch (cause) {
    notify.error('Gagal mengubah status layanan', errorMessage(cause));
  } finally {
    savingId.value = null;
  }
}

async function saveService() {
  if (!editing.value) return;
  savingId.value = editing.value.id;
  try {
    await api.adminUpdateService(editing.value.id, {
      name: draft.value.name,
      blurb: draft.value.blurb,
      price_from: Number(draft.value.price_from ?? 0),
      min_price: Number(draft.value.min_price ?? 0),
      min_qty: Number(draft.value.min_qty ?? 0),
      max_qty: Number(draft.value.max_qty ?? 0),
      days: Number(draft.value.days ?? 0),
      price_note: draft.value.price_note,
      active: draft.value.active,
    });
    notify.success('Layanan diperbarui');
    editing.value = null;
    await reload({ force: true });
  } catch (cause) {
    notify.error('Gagal menyimpan layanan', errorMessage(cause));
  } finally {
    savingId.value = null;
  }
}

async function removeService(service: Service) {
  if (!confirm(service.name + ' akan dihapus dari katalog. Lanjutkan?')) return;
  savingId.value = service.id;
  try {
    await api.adminDeleteService(service.id);
    notify.success('Layanan dihapus');
    await reload({ force: true });
  } catch (cause) {
    notify.error('Gagal menghapus layanan', errorMessage(cause));
  } finally {
    savingId.value = null;
  }
}

const newService = ref({ name: '', category: 'design' as ServiceCategory, pricing_model: 'flat' as PricingMode, unit_label: 'pcs' });

async function createService() {
  if (!newService.value.name.trim()) {
    createError.value = 'Nama layanan wajib diisi.';
    return;
  }
  creating.value = true;
  createError.value = null;
  try {
    await api.adminCreateService({ ...newService.value, active: false });
    notify.success('Layanan dibuat sebagai draf');
    newService.value = { name: '', category: 'design', pricing_model: 'flat', unit_label: 'pcs' };
    await reload({ force: true });
  } catch (cause) {
    createError.value = errorMessage(cause);
  } finally {
    creating.value = false;
  }
}
</script>

<template>
  <div class="svc">
    <header class="svc-head">
      <div>
        <h1 class="svc-title">Layanan &amp; Harga</h1>
        <p class="svc-copy">
          {{ services.length }} layanan · {{ services.filter((s) => s.active).length }} tampil di katalog ·
          {{ issueCount }} perlu dicek.
        </p>
      </div>
      <Button variant="secondary" size="sm" @click="reload({ force: true })" :loading="loading">Segarkan</Button>
    </header>

    <p v-if="error" class="svc-error" role="alert">{{ error }}</p>

    <div class="svc-toolbar">
      <label class="svc-search">
        <Search width="14" height="14" aria-hidden="true" />
        <Input v-model="search" type="search" size="sm" placeholder="Cari layanan…" />
      </label>
      <button type="button" class="issues-toggle" :class="{ on: onlyIssues }" :aria-pressed="onlyIssues" @click="onlyIssues = !onlyIssues">
        <AlertTriangle width="12" height="12" />
        Perlu dicek ({{ issueCount }})
      </button>
    </div>

    <Tabs v-model="category" :tabs="categoryTabs" />

    <div v-if="loading && !services.length" class="svc-loading">
      <Skeleton v-for="n in 6" :key="n" :height="46" />
    </div>

    <EmptyState
      v-else-if="!filtered.length"
      title="Tidak ada layanan pada filter ini"
      description="Ubah kategori atau kata kunci untuk melihat layanan lain."
    />

    <div v-else class="svc-table">
      <div class="svc-row svc-row--head">
        <span>Layanan</span>
        <span>Kategori</span>
        <span>Harga</span>
        <span>Estimasi</span>
        <span>Status</span>
        <span />
      </div>

      <div v-for="service in filtered" :key="service.id" class="svc-row">
        <div class="svc-name-cell">
          <AppLink :to="'/layanan/' + service.id" class="svc-name">{{ service.name }}</AppLink>
          <span class="svc-id mono">{{ service.id }}</span>
          <p v-if="issuesFor(service.id).length" class="svc-issue">
            <AlertTriangle width="11" height="11" />
            <span>{{ issuesFor(service.id)[0].message }}</span>
          </p>
        </div>
        <div><Badge tone="neutral" size="sm">{{ CATEGORY_LABEL[service.category] }}</Badge></div>
        <div class="svc-price mono">{{ priceLabel(service) }}</div>
        <div class="svc-days">{{ service.days }} hari</div>
        <div>
          <button
            type="button"
            class="svc-toggle"
            :class="{ on: service.active }"
            :aria-pressed="service.active"
            :disabled="savingId === service.id"
            @click="toggleActive(service)"
          >
            {{ service.active ? 'Aktif' : 'Draf' }}
          </button>
        </div>
        <div class="svc-actions">
          <button type="button" class="icon-btn" aria-label="Sunting layanan" @click="openEditor(service)"><Pencil width="13" height="13" /></button>
          <button type="button" class="icon-btn" aria-label="Hapus layanan" @click="removeService(service)"><Trash2 width="13" height="13" /></button>
        </div>
      </div>
    </div>

    <section class="svc-create">
      <h2 class="svc-sub">Tambah layanan baru</h2>
      <p class="svc-hint">
        Layanan baru dibuat sebagai draf supaya bisa disiapkan dulu (opsi, harga, estimasi hari) sebelum muncul di katalog.
      </p>
      <div class="svc-create-grid">
        <Field label="Nama layanan">
          <Input v-model="newService.name" placeholder="Mis. Stiker Vinyl Cutting" />
        </Field>
        <Field label="Kategori">
          <select v-model="newService.category" class="native-select">
            <option value="design">Desain</option>
            <option value="print">Cetak</option>
            <option value="other">Lainnya</option>
          </select>
        </Field>
        <Field label="Model harga">
          <select v-model="newService.pricing_model" class="native-select">
            <option value="fixed">Per item</option>
            <option value="area">Per m²</option>
            <option value="tier">Bertingkat (qty)</option>
            <option value="custom">Sesuai brief</option>
          </select>
        </Field>
        <Field label="Satuan">
          <Input v-model="newService.unit_label" placeholder="pcs / m² / lembar" />
        </Field>
      </div>
      <p v-if="createError" class="svc-error" role="alert">{{ createError }}</p>
      <Button variant="primary" size="sm" :icon-left="CirclePlus" :loading="creating" @click="createService">Buat layanan</Button>
    </section>

    <Modal :open="Boolean(editing)" :title="editing ? 'Sunting ' + editing.name : 'Sunting layanan'" @close="editing = null">
      <div v-if="editing" class="edit-form">
        <Field label="Nama">
          <Input v-model="draft.name" />
        </Field>
        <Field label="Deskripsi singkat">
          <Textarea v-model="draft.blurb" :rows="2" />
        </Field>
        <div class="edit-grid">
          <Field label="Harga dasar (Rp)" hint="Nilai acuan pada katalog.">
            <Input v-model="draft.price_from" type="number" min="0" />
          </Field>
          <Field label="Harga minimum (Rp)" hint="Batas bawah setelah opsi.">
            <Input v-model="draft.min_price" type="number" min="0" />
          </Field>
          <Field label="Qty minimum">
            <Input v-model="draft.min_qty" type="number" min="0" />
          </Field>
          <Field label="Qty maksimum">
            <Input v-model="draft.max_qty" type="number" min="0" />
          </Field>
          <Field label="Estimasi hari">
            <Input v-model="draft.days" type="number" min="1" />
          </Field>
        </div>
        <Field label="Catatan harga" hint="Tampil di katalog, mis. 'minimal 0,5 m²'.">
          <Input v-model="draft.price_note" />
        </Field>
        <label class="edit-switch">
          <Switch :model-value="Boolean(draft.active)" @update:model-value="draft.active = $event" />
          <span>Tampilkan di katalog publik</span>
        </label>
      </div>
      <template #footer>
        <Button variant="ghost" @click="editing = null">Batal</Button>
        <Button variant="primary" :loading="savingId === editing?.id" @click="saveService">Simpan</Button>
      </template>
    </Modal>
  </div>
</template>

<style scoped>
.svc {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.svc-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
}

.svc-title {
  font-family: var(--font-display);
  font-size: 1.375rem;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--text-primary);
}

.svc-copy {
  margin-top: 0.1875rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.svc-error {
  font-size: 0.75rem;
  color: var(--danger);
}

.svc-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.svc-search {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  flex: 1 1 200px;
  max-width: 280px;
  padding-inline: 0.5rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--bg);
  color: var(--text-muted);
}

.issues-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.3125rem;
  height: 30px;
  padding-inline: 0.625rem;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: transparent;
  font-size: 0.6875rem;
  color: var(--text-muted);
  cursor: pointer;
}

.issues-toggle.on {
  border-color: color-mix(in oklab, var(--warning) 45%, transparent);
  background: color-mix(in oklab, var(--warning) 10%, transparent);
  color: color-mix(in oklab, var(--warning) 78%, var(--text-primary));
}

.svc-search :deep(input) {
  border: none;
  box-shadow: none;
  background: transparent;
  padding-inline: 0;
}

.svc-loading {
  display: flex;
  flex-direction: column;
  gap: 0.3125rem;
}

.svc-table {
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
  overflow: hidden;
}

.svc-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 100px 140px 90px 80px 64px;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.625rem;
  border-bottom: 1px solid var(--border);
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.svc-row:last-child {
  border-bottom: none;
}

.svc-row--head {
  background: var(--bg-subtle);
  font-family: var(--font-mono);
  font-size: 0.625rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

@media (max-width: 760px) {
  .svc-row,
  .svc-row--head {
    grid-template-columns: minmax(0, 1fr) 84px;
    row-gap: 0.25rem;
  }

  .svc-row--head span:nth-child(n + 3) {
    display: none;
  }

  .svc-row > :nth-child(n + 3):not(.svc-actions) {
    display: none;
  }
}

.svc-name-cell {
  display: flex;
  flex-direction: column;
  gap: 0.0625rem;
  min-width: 0;
}

.svc-name {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
  text-decoration: none;
}

.svc-name:hover {
  color: var(--accent);
}

.svc-id,
.mono {
  font-family: var(--font-mono);
  font-size: 0.625rem;
  color: var(--text-muted);
}

.svc-issue {
  display: inline-flex;
  align-items: center;
  gap: 0.1875rem;
  font-size: 0.625rem;
  color: var(--warning);
}

.svc-price {
  color: var(--text-primary);
}

.svc-toggle {
  height: 24px;
  padding-inline: 0.5rem;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: transparent;
  font-size: 0.6875rem;
  color: var(--text-muted);
  cursor: pointer;
}

.svc-toggle.on {
  border-color: color-mix(in oklab, var(--success) 45%, transparent);
  background: color-mix(in oklab, var(--success) 10%, transparent);
  color: color-mix(in oklab, var(--success) 80%, var(--text-primary));
}

.svc-actions {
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

.svc-create {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.875rem;
  border-radius: var(--radius-md);
  border: 1px dashed var(--border-strong);
  background: var(--bg-subtle);
}

.svc-sub {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
}

.svc-hint {
  font-size: 0.6875rem;
  line-height: 1.5;
  color: var(--text-muted);
}

.svc-create-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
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

.edit-form {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

.edit-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 0.5rem;
}

.edit-switch {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-secondary);
}
</style>