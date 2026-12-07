<script setup lang="ts">
/**
 * Pengadaan (PO) & pemasok.
 *
 * Alurnya sengaja satu arah: draf → dipesan → diterima. Stok hanya bertambah
 * saat server menerima barang, jadi halaman ini tidak pernah menyesuaikan stok
 * sendiri. Angka saran restok berasal dari buildRestockPlan yang juga
 * memperhitungkan PO yang masih berjalan (tidak dobel beli).
 */
import { computed, onMounted, ref } from 'vue';
import { CirclePlus, PackageCheck, Send, Truck, X } from '@lucide/vue';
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
import { formatQty, rupiah, tanggal } from '../../lib/format';
import {
  buildRestockPlan,
  collectIncomingPurchaseOrderLines,
  purchaseOrderOverdueDays,
  purchaseOrderProgress,
  purchaseOrderStatusLabel,
  remainingPurchaseOrderQuantity,
  supplierInitials,
  validateSupplierInput,
} from '../../lib/procurement';
import type { InventoryItem, PurchaseOrder, Supplier } from '../../lib/types';

type Tab = 'rencana' | 'pesanan' | 'pemasok';

const tab = ref<Tab>('rencana');
const loading = ref(true);
const error = ref<string | null>(null);
const busy = ref(false);

const suppliers = ref<Supplier[]>([]);
const purchaseOrders = ref<PurchaseOrder[]>([]);
const inventory = ref<InventoryItem[]>([]);

const plan = computed(() =>
  buildRestockPlan(inventory.value, collectIncomingPurchaseOrderLines(purchaseOrders.value)),
);

const openOrders = computed(() => purchaseOrders.value.filter((order) => order.status !== 'diterima' && order.status !== 'dibatalkan'));
const doneOrders = computed(() => purchaseOrders.value.filter((order) => order.status === 'diterima' || order.status === 'dibatalkan'));
const activeSuppliers = computed(() => suppliers.value.filter((supplier) => supplier.active));

async function load() {
  loading.value = true;
  try {
    const [procurement, stock] = await Promise.all([api.adminGetProcurement(), api.adminGetInventory()]);
    suppliers.value = procurement.suppliers;
    purchaseOrders.value = procurement.purchaseOrders;
    inventory.value = stock.items;
    error.value = null;
  } catch (cause) {
    error.value = errorMessage(cause);
  } finally {
    loading.value = false;
  }
}

onMounted(load);

/** ---- PO baru ---- */
const poOpen = ref(false);
const poSupplier = ref('');
const poExpected = ref('');
const poNote = ref('');
const poLines = ref<Array<{ item_id: string; quantity: number; unit_cost: number }>>([]);
const poError = ref<string | null>(null);

function openPo(prefill?: { item_id: string; quantity: number }) {
  poSupplier.value = activeSuppliers.value[0]?.id ?? '';
  poExpected.value = '';
  poNote.value = '';
  poLines.value = prefill
    ? [{ item_id: prefill.item_id, quantity: prefill.quantity, unit_cost: 0 }]
    : [];
  poError.value = null;
  poOpen.value = true;
}

function addLine() {
  const candidate = inventory.value.find((item) => !poLines.value.some((line) => line.item_id === item.id));
  if (!candidate) return;
  poLines.value = [...poLines.value, { item_id: candidate.id, quantity: 1, unit_cost: 0 }];
}

function removeLine(index: number) {
  poLines.value = poLines.value.filter((_, i) => i !== index);
}

const poTotal = computed(() =>
  poLines.value.reduce((sum, line) => sum + Math.max(0, Number(line.quantity) || 0) * Math.max(0, Number(line.unit_cost) || 0), 0),
);

async function submitPo() {
  if (!poSupplier.value) {
    poError.value = 'Pilih pemasok terlebih dahulu.';
    return;
  }
  const lines = poLines.value.filter((line) => line.item_id && Number(line.quantity) > 0);
  if (!lines.length) {
    poError.value = 'Tambahkan minimal satu bahan dengan jumlah lebih dari nol.';
    return;
  }
  busy.value = true;
  poError.value = null;
  try {
    await api.adminCreatePurchaseOrder({
      supplier_id: poSupplier.value,
      expected_at: poExpected.value || null,
      note: poNote.value.trim(),
      lines: lines.map((line) => ({
        item_id: line.item_id,
        quantity: Number(line.quantity),
        unit_cost: Number(line.unit_cost) || 0,
      })),
    });
    notify.success('PO dibuat sebagai draf');
    poOpen.value = false;
    await load();
    tab.value = 'pesanan';
  } catch (cause) {
    poError.value = errorMessage(cause);
  } finally {
    busy.value = false;
  }
}

/** ---- Aksi PO ---- */
async function orderPo(order: PurchaseOrder) {
  busy.value = true;
  try {
    await api.adminMarkPurchaseOrderOrdered(order.id);
    notify.success('PO ' + order.code + ' ditandai dipesan');
    await load();
  } catch (cause) {
    notify.error('Gagal memesan', errorMessage(cause));
  } finally {
    busy.value = false;
  }
}

async function receivePo(order: PurchaseOrder) {
  const progress = purchaseOrderProgress(order);
  const ok = confirm('Terima seluruh sisa ' + formatQty(progress.remaining) + ' unit untuk ' + order.code + '? Stok akan bertambah.');
  if (!ok) return;
  busy.value = true;
  try {
    await api.adminReceivePurchaseOrder(order.id);
    notify.success('Barang diterima, stok diperbarui');
    await load();
  } catch (cause) {
    notify.error('Gagal menerima barang', errorMessage(cause));
  } finally {
    busy.value = false;
  }
}

async function cancelPo(order: PurchaseOrder) {
  if (!confirm('Batalkan ' + order.code + '? Tindakan ini tidak menghapus riwayat.')) return;
  busy.value = true;
  try {
    await api.adminCancelPurchaseOrder(order.id);
    notify.warning('PO dibatalkan');
    await load();
  } catch (cause) {
    notify.error('Gagal membatalkan PO', errorMessage(cause));
  } finally {
    busy.value = false;
  }
}

/** ---- Pemasok ---- */
const supplierOpen = ref(false);
const supplierForm = ref({
  name: '',
  contact_name: '',
  wa: '',
  email: '',
  address: '',
  lead_days: 3,
  materials: '',
  shop_url: '',
  notes: '',
});
const supplierError = ref<string | null>(null);

function openSupplier() {
  supplierForm.value = { name: '', contact_name: '', wa: '', email: '', address: '', lead_days: 3, materials: '', shop_url: '', notes: '' };
  supplierError.value = null;
  supplierOpen.value = true;
}

async function saveSupplier() {
  const problem = validateSupplierInput(supplierForm.value);
  if (problem) {
    supplierError.value = problem;
    return;
  }
  busy.value = true;
  try {
    await api.adminCreateSupplier(supplierForm.value);
    notify.success('Pemasok ditambahkan');
    supplierOpen.value = false;
    await load();
  } catch (cause) {
    supplierError.value = errorMessage(cause);
  } finally {
    busy.value = false;
  }
}

function itemName(id: string): string {
  return inventory.value.find((item) => item.id === id)?.name ?? id;
}

function itemUnit(id: string): string {
  return inventory.value.find((item) => item.id === id)?.unit ?? 'unit';
}

const statusTone: Record<PurchaseOrder['status'], 'neutral' | 'accent' | 'success' | 'danger'> = {
  draft: 'neutral',
  dipesan: 'accent',
  diterima: 'success',
  dibatalkan: 'danger',
};
</script>

<template>
  <div class="proc">
    <header class="proc-head">
      <div>
        <h1 class="proc-title">Pengadaan</h1>
        <p class="proc-copy">
          {{ plan.length }} bahan perlu dibeli · {{ openOrders.length }} PO berjalan · {{ activeSuppliers.length }} pemasok aktif.
        </p>
      </div>
      <div class="proc-actions">
        <Button variant="secondary" size="sm" :icon-left="Truck" @click="openSupplier">Pemasok baru</Button>
        <Button variant="primary" size="sm" :icon-left="CirclePlus" @click="openPo()">Buat PO</Button>
      </div>
    </header>

    <p v-if="error" class="proc-error" role="alert">{{ error }}</p>

    <div class="proc-tabs">
      <button type="button" :class="{ active: tab === 'rencana' }" @click="tab = 'rencana'">
        Rencana restok<span v-if="plan.length"> · {{ plan.length }}</span>
      </button>
      <button type="button" :class="{ active: tab === 'pesanan' }" @click="tab = 'pesanan'">Pesanan pembelian</button>
      <button type="button" :class="{ active: tab === 'pemasok' }" @click="tab = 'pemasok'">Pemasok</button>
    </div>

    <div v-if="loading" class="proc-loading">
      <Skeleton v-for="n in 4" :key="n" :height="54" />
    </div>

    <template v-else>
      <section v-if="tab === 'rencana'" class="proc-panel">
        <EmptyState
          v-if="!plan.length"
          title="Stok masih aman"
          description="Tidak ada bahan di bawah batas minimum atau yang belum ditutup PO berjalan."
        />
        <ul v-else class="plan-list">
          <li v-for="entry in plan" :key="entry.item.id" class="plan-row">
            <div class="plan-main">
              <span class="plan-name">{{ entry.item.name }}</span>
              <span class="plan-facts">
                sisa <b>{{ formatQty(entry.item.quantity) }} {{ entry.item.unit }}</b> · minimum
                <b>{{ formatQty(entry.item.minimum_quantity) }}</b>
                <template v-if="entry.incoming_quantity > 0"> · dalam PO <b>{{ formatQty(entry.incoming_quantity) }}</b></template>
              </span>
            </div>
            <Badge :tone="entry.urgency === 'kritis' ? 'danger' : 'warning'" size="sm">{{ entry.urgency }}</Badge>
            <span class="plan-suggest mono">+{{ formatQty(entry.suggested_quantity) }} {{ entry.item.unit }}</span>
            <Button variant="secondary" size="sm" @click="openPo({ item_id: entry.item.id, quantity: entry.suggested_quantity })">
              Buat PO
            </Button>
          </li>
        </ul>
      </section>

      <section v-else-if="tab === 'pesanan'" class="proc-panel">
        <EmptyState
          v-if="!purchaseOrders.length"
          title="Belum ada pesanan pembelian"
          description="Buat PO dari tab Rencana restok agar jumlah yang dibeli sudah dihitung."
        />
        <template v-else>
          <h2 class="proc-sub">Berjalan</h2>
          <EmptyState v-if="!openOrders.length" title="Tidak ada PO berjalan" description="Semua pesanan pembelian sudah diterima atau dibatalkan." />
          <ul v-else class="po-list">
            <li v-for="order in openOrders" :key="order.id" class="po-card">
              <div class="po-top">
                <div class="po-ident">
                  <span class="po-code mono">{{ order.code }}</span>
                  <span class="po-supplier">{{ order.supplier_name }}</span>
                </div>
                <div class="po-badges">
                  <Badge :tone="statusTone[order.status]" size="sm">{{ purchaseOrderStatusLabel(order.status) }}</Badge>
                  <Badge v-if="purchaseOrderOverdueDays(order)" tone="danger" size="sm">
                    Lewat {{ purchaseOrderOverdueDays(order) }} hari
                  </Badge>
                </div>
              </div>

              <div class="po-progress">
                <div class="po-bar"><span :style="{ width: purchaseOrderProgress(order).percent + '%' }" /></div>
                <span class="po-progress-label">
                  {{ formatQty(purchaseOrderProgress(order).received) }} / {{ formatQty(purchaseOrderProgress(order).ordered) }} diterima
                </span>
              </div>

              <ul class="po-lines">
                <li v-for="line in order.lines" :key="line.item_id">
                  <span class="po-line-name">{{ line.item_name }}</span>
                  <span class="mono">{{ formatQty(line.quantity) }} {{ line.unit }}</span>
                  <span class="mono muted">sisa {{ formatQty(remainingPurchaseOrderQuantity(line)) }}</span>
                  <span class="mono">{{ rupiah(line.quantity * line.unit_cost) }}</span>
                </li>
              </ul>

              <div class="po-foot">
                <span class="po-total mono">{{ rupiah(order.total) }}</span>
                <span v-if="order.expected_at" class="po-expected">Perkiraan tiba {{ tanggal(order.expected_at) }}</span>
                <div class="po-actions">
                  <Button v-if="order.status === 'draft'" variant="primary" size="sm" :icon-left="Send" :loading="busy" @click="orderPo(order)">
                    Tandai dipesan
                  </Button>
                  <Button v-if="order.status === 'dipesan'" variant="primary" size="sm" :icon-left="PackageCheck" :loading="busy" @click="receivePo(order)">
                    Terima barang
                  </Button>
                  <button type="button" class="icon-btn" title="Batalkan PO" @click="cancelPo(order)"><X width="13" height="13" /></button>
                </div>
              </div>
            </li>
          </ul>

          <h2 v-if="doneOrders.length" class="proc-sub">Selesai</h2>
          <ul v-if="doneOrders.length" class="po-list">
            <li v-for="order in doneOrders" :key="order.id" class="po-card po-card--closed">
              <div class="po-top">
                <div class="po-ident">
                  <span class="po-code mono">{{ order.code }}</span>
                  <span class="po-supplier">{{ order.supplier_name }}</span>
                </div>
                <Badge :tone="statusTone[order.status]" size="sm">{{ purchaseOrderStatusLabel(order.status) }}</Badge>
              </div>
              <div class="po-foot">
                <span class="po-total mono">{{ rupiah(order.total) }}</span>
                <span class="po-expected">
                  {{ order.status === 'diterima' ? 'Diterima ' + tanggal(order.received_at ?? order.updated_at) : 'Dibatalkan' }}
                </span>
              </div>
            </li>
          </ul>
        </template>
      </section>

      <section v-else class="proc-panel">
        <EmptyState
          v-if="!suppliers.length"
          title="Belum ada pemasok"
          description="Simpan kontak pemasok agar pembuatan PO berikutnya tinggal pilih."
        >
          <template #action>
            <Button variant="primary" size="sm" @click="openSupplier">Tambah pemasok</Button>
          </template>
        </EmptyState>
        <ul v-else class="sup-list">
          <li v-for="supplier in suppliers" :key="supplier.id" class="sup-card">
            <span class="sup-avatar">{{ supplierInitials(supplier.name) }}</span>
            <div class="sup-main">
              <div class="sup-name-row">
                <span class="sup-name">{{ supplier.name }}</span>
                <Badge :tone="supplier.active ? 'success' : 'neutral'" size="sm">{{ supplier.active ? 'Aktif' : 'Arsip' }}</Badge>
              </div>
              <p class="sup-facts">
                <template v-if="supplier.materials">{{ supplier.materials }} · </template>
                est. {{ supplier.lead_days }} hari
                <template v-if="supplier.contact_name"> · {{ supplier.contact_name }}</template>
              </p>
            </div>
            <div class="sup-links">
              <a v-if="supplier.shop_url" :href="supplier.shop_url" target="_blank" rel="noopener" class="sup-link">Toko</a>
              <a v-if="supplier.wa" :href="'https://wa.me/' + supplier.wa" target="_blank" rel="noopener" class="sup-link">WhatsApp</a>
              <a v-if="supplier.email" :href="'mailto:' + supplier.email" class="sup-link">Email</a>
            </div>
          </li>
        </ul>
      </section>
    </template>

    <Modal :open="poOpen" title="Pesanan pembelian baru" @close="poOpen = false">
      <div class="form">
        <div class="form-grid">
          <Field label="Pemasok">
            <select v-model="poSupplier" class="native-select">
              <option value="" disabled>Pilih pemasok</option>
              <option v-for="supplier in activeSuppliers" :key="supplier.id" :value="supplier.id">{{ supplier.name }}</option>
            </select>
          </Field>
          <Field label="Perkiraan tiba" hint="Opsional.">
            <Input v-model="poExpected" type="date" />
          </Field>
        </div>

        <div class="line-editor">
          <span class="line-editor-label">Rincian bahan</span>
          <p v-if="!poLines.length" class="line-editor-empty">Belum ada baris. Tambahkan bahan yang dibeli.</p>
          <div v-for="(line, index) in poLines" :key="index" class="line-row">
            <select v-model="line.item_id" class="native-select">
              <option v-for="item in inventory" :key="item.id" :value="item.id">{{ item.name }}</option>
            </select>
            <Input v-model.number="line.quantity" type="number" min="0.01" step="0.01" aria-label="Jumlah" />
            <Input v-model.number="line.unit_cost" type="number" min="0" aria-label="Harga satuan" />
            <button type="button" class="icon-btn" aria-label="Hapus baris" @click="removeLine(index)"><X width="13" height="13" /></button>
          </div>
          <Button variant="ghost" size="sm" :icon-left="CirclePlus" @click="addLine">Tambah baris</Button>
        </div>

        <div v-for="line in poLines" :key="'hint-' + line.item_id" class="line-hint">
          {{ itemName(line.item_id) }} — satuan {{ itemUnit(line.item_id) }}
        </div>

        <Field label="Catatan" hint="Tampil di PO dan riwayat penerimaan.">
          <Textarea v-model="poNote" :rows="2" />
        </Field>

        <p class="form-total">Total: <b>{{ rupiah(poTotal) }}</b></p>
        <p v-if="poError" class="proc-error" role="alert">{{ poError }}</p>
      </div>
      <template #footer>
        <Button variant="ghost" @click="poOpen = false">Batal</Button>
        <Button variant="primary" :loading="busy" @click="submitPo">Simpan draf PO</Button>
      </template>
    </Modal>

    <Modal :open="supplierOpen" title="Pemasok baru" @close="supplierOpen = false">
      <div class="form">
        <Field label="Nama pemasok">
          <Input v-model="supplierForm.name" placeholder="Mis. Percetakan Sinar Jaya" />
        </Field>
        <div class="form-grid">
          <Field label="Nama kontak">
            <Input v-model="supplierForm.contact_name" />
          </Field>
          <Field label="WhatsApp">
            <Input v-model="supplierForm.wa" placeholder="08xx" />
          </Field>
          <Field label="Email">
            <Input v-model="supplierForm.email" type="email" />
          </Field>
          <Field label="Estimasi hari kirim">
            <Input v-model="supplierForm.lead_days" type="number" min="0" max="90" />
          </Field>
        </div>
        <Field label="Bahan yang dipasok" hint="Bebas teks, mis. 'flexi, vinyl, tinta solvent'.">
          <Input v-model="supplierForm.materials" />
        </Field>
        <Field label="Link toko online">
          <Input v-model="supplierForm.shop_url" type="url" placeholder="https://" />
        </Field>
        <Field label="Alamat">
          <Input v-model="supplierForm.address" />
        </Field>
        <Field label="Catatan">
          <Textarea v-model="supplierForm.notes" :rows="2" />
        </Field>
        <p v-if="supplierError" class="proc-error" role="alert">{{ supplierError }}</p>
      </div>
      <template #footer>
        <Button variant="ghost" @click="supplierOpen = false">Batal</Button>
        <Button variant="primary" :loading="busy" @click="saveSupplier">Simpan pemasok</Button>
      </template>
    </Modal>
  </div>
</template>

<style scoped>
.proc {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.proc-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
}

.proc-actions {
  display: flex;
  gap: 0.375rem;
}

.proc-title {
  font-family: var(--font-display);
  font-size: 1.375rem;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--text-primary);
}

.proc-copy {
  margin-top: 0.1875rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.proc-error {
  font-size: 0.75rem;
  color: var(--danger);
}

.proc-tabs {
  display: inline-flex;
  padding: 2px;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--bg-subtle);
}

.proc-tabs button {
  height: 26px;
  padding-inline: 0.625rem;
  border: none;
  border-radius: 9999px;
  background: transparent;
  font-size: 0.6875rem;
  color: var(--text-muted);
  cursor: pointer;
}

.proc-tabs button.active {
  background: var(--bg);
  color: var(--text-primary);
}

.proc-loading {
  display: flex;
  flex-direction: column;
  gap: 0.3125rem;
}

.proc-panel {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

.proc-sub {
  font-size: 0.75rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.plan-list,
.po-list,
.sup-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.3125rem;
}

.plan-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 110px auto;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg);
}

.plan-main {
  display: flex;
  flex-direction: column;
  gap: 0.0625rem;
  min-width: 0;
}

.plan-name {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
}

.plan-facts {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.plan-facts b {
  color: var(--text-secondary);
  font-weight: 500;
}

.plan-suggest {
  font-size: 0.75rem;
  color: color-mix(in oklab, var(--accent) 70%, var(--text-primary));
  text-align: right;
}

.mono {
  font-family: var(--font-mono);
}

.muted {
  color: var(--text-muted);
}

.po-card {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
}

.po-card--closed {
  opacity: 0.85;
}

.po-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.po-ident {
  display: flex;
  align-items: baseline;
  gap: 0.375rem;
}

.po-code {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-primary);
}

.po-supplier {
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.po-badges {
  display: flex;
  gap: 0.1875rem;
}

.po-progress {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.po-bar {
  flex: 1;
  height: 4px;
  border-radius: 9999px;
  background: var(--surface);
  overflow: hidden;
}

.po-bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--accent);
  transition: width 240ms var(--motion-ease);
}

.po-progress-label {
  font-family: var(--font-mono);
  font-size: 0.625rem;
  color: var(--text-muted);
  white-space: nowrap;
}

.po-lines {
  list-style: none;
  display: flex;
  flex-direction: column;
}

.po-lines li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 90px 90px 100px;
  gap: 0.5rem;
  padding: 0.1875rem 0;
  border-top: 1px solid var(--border);
  font-size: 0.6875rem;
  color: var(--text-secondary);
}

.po-line-name {
  color: var(--text-primary);
}

.po-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.po-total {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-primary);
}

.po-actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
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

.sup-card {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg);
}

.sup-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 9999px;
  background: var(--surface);
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  letter-spacing: 0.04em;
  color: var(--text-secondary);
}

.sup-main {
  display: flex;
  flex-direction: column;
  gap: 0.0625rem;
  min-width: 0;
}

.sup-name-row {
  display: flex;
  align-items: center;
  gap: 0.3125rem;
}

.sup-name {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
}

.sup-facts {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.sup-links {
  display: flex;
  gap: 0.375rem;
}

.sup-link {
  font-size: 0.6875rem;
  color: var(--text-muted);
  text-decoration: none;
}

.sup-link:hover {
  color: var(--accent);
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

.line-editor {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.line-editor-label {
  font-size: 0.6875rem;
  font-weight: 500;
  color: var(--text-secondary);
}

.line-editor-empty {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.line-row {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) 90px 110px 30px;
  align-items: center;
  gap: 0.3125rem;
}

.line-hint {
  font-size: 0.625rem;
  color: var(--text-muted);
}

.form-total {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.form-total b {
  color: var(--text-primary);
}
</style>
