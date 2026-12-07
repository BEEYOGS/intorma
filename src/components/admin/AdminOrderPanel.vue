<script setup lang="ts">
/**
 * Panel penyuntingan satu pesanan.
 *
 * Susunannya meniru alur kerja nyata studio dari atas ke bawah:
 *   identitas & brief → uang → status produksi → tenggat → catatan internal.
 * Semua kolom yang bisa diubah dikirim lewat PATCH /api/admin/orders/:code.
 * Kolom internal (catatan, harga) tidak pernah dikirim ke pelanggan oleh server.
 */
import { computed, ref, watch } from 'vue';
import { X } from '@lucide/vue';
import Button from '../../components/ui/Button.vue';
import Field from '../../components/ui/Field.vue';
import Input from '../../components/ui/Input.vue';
import Textarea from '../../components/ui/Textarea.vue';
import Badge from '../../components/ui/Badge.vue';
import StatusBadge from '../../components/ui/StatusBadge.vue';
import CopyButton from '../../components/ui/CopyButton.vue';
import AdminProductionChecklist from '../../components/admin/AdminProductionChecklist.vue';
import { api, ApiError } from '../../lib/api';
import { notify, errorMessage } from '../../stores/toast';
import { adminData } from '../../stores/admin-data';
import { rupiah, tanggalJam, formatWaDisplay, waHref } from '../../lib/format';
import { STATUS_META, allowedStatuses } from '../../lib/status';
import type { DeepReadonly } from 'vue';
import type { Order, OrderStatus, PaymentReviewStatus } from '../../lib/types';

/**
 * `siblings` menerima daftar pesanan dengan urutan yang sama seperti yang
 * terlihat di papan, supaya tombol "Sebelumnya/Berikutnya" mengikuti urutan
 * layar — bukan urutan mentah dari server yang bisa berbeda.
 */
const props = defineProps<{
  order: Order;
  /* Terima bentuk readonly karena daftar dari store admin dibekukan (deep readonly),
     sedangkan Order biasa tidak bisa menerima objek readonly. */
  siblings?: Readonly<DeepReadonly<Order>[]>;
}>();

const emit = defineEmits<{
  close: [];
  changed: [];
  move: [code: string];
}>();

const data = adminData;

const draftStatus = ref<OrderStatus>(props.order.status);
const draftPaid = ref(props.order.paid);
const draftPaymentStatus = ref<PaymentReviewStatus>(props.order.payment_status);
const draftPrice = ref(props.order.price == null ? '' : String(props.order.price));
const draftDeadline = ref(toLocalInput(props.order.deadline_at));
const draftNote = ref(props.order.admin_note ?? '');
const saving = ref(false);
const errorText = ref<string | null>(null);

function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + 'T' + pad(date.getHours()) + ':' + pad(date.getMinutes());
}

watch(
  () => props.order,
  (next) => {
    draftStatus.value = next.status;
    draftPaid.value = next.paid;
    draftPaymentStatus.value = next.payment_status;
    draftPrice.value = next.price == null ? '' : String(next.price);
    draftDeadline.value = toLocalInput(next.deadline_at);
    draftNote.value = next.admin_note ?? '';
    errorText.value = null;
  },
);

const statusOptions = computed(() => allowedStatuses(props.order.status));
const dirty = computed(
  () =>
    draftStatus.value !== props.order.status ||
    draftPaid.value !== props.order.paid ||
    draftPaymentStatus.value !== props.order.payment_status ||
    (draftPrice.value === '' ? null : Number(draftPrice.value)) !== props.order.price ||
    draftDeadline.value !== toLocalInput(props.order.deadline_at) ||
    draftNote.value !== (props.order.admin_note ?? ''),
);

const siblings = computed<Readonly<DeepReadonly<Order>[]>>(() => props.siblings ?? data.value?.orders ?? []);
const currentIndex = computed(() => siblings.value.findIndex((order) => order.code === props.order.code));
const previous = computed(() => (currentIndex.value > 0 ? siblings.value[currentIndex.value - 1] : null));
const next = computed(() =>
  currentIndex.value >= 0 && currentIndex.value < siblings.value.length - 1 ? siblings.value[currentIndex.value + 1] : null,
);

async function save(overrides: Record<string, unknown> = {}) {
  saving.value = true;
  errorText.value = null;
  try {
    const payload: Record<string, unknown> = {
      status: draftStatus.value,
      paid: draftPaid.value,
      payment_status: draftPaymentStatus.value,
      price: draftPrice.value === '' ? null : Number(draftPrice.value),
      deadline_at: draftDeadline.value ? new Date(draftDeadline.value).toISOString() : null,
      admin_note: draftNote.value,
      ...overrides,
    };
    await api.adminUpdateOrder(props.order.code, payload);
    notify.success('Pesanan ' + props.order.code + ' diperbarui');
    emit('changed');
  } catch (cause) {
    errorText.value = cause instanceof ApiError ? cause.message : errorMessage(cause);
    notify.error('Perubahan tidak tersimpan', errorText.value);
  } finally {
    saving.value = false;
  }
}

async function quickStatus(status: OrderStatus) {
  draftStatus.value = status;
  await save({ status, forceStatus: true });
}

async function approvePayment() {
  draftPaid.value = true;
  draftPaymentStatus.value = 'approved';
  await save({ paid: true, payment_status: 'approved' });
}

const briefLines = computed(() => (props.order.brief ?? '').split('\n').filter((line) => line.trim().length > 0));
</script>

<template>
  <div class="panel-root" role="presentation">
    <div class="panel-scrim" @click="emit('close')" />
    <aside class="panel" role="dialog" aria-modal="true" :aria-label="'Pesanan ' + order.code">
      <header class="panel-head">
        <div class="panel-title-wrap">
          <div class="panel-title-row">
            <span class="panel-code">{{ order.code }}</span>
            <CopyButton :value="order.code" label="Salin kode" />
            <StatusBadge :status="order.status" />
          </div>
          <h2 class="panel-service">{{ order.service_label }}</h2>
          <p class="panel-sub">Dibuat {{ tanggalJam(order.created_at) }}</p>
        </div>
        <div class="panel-head-actions">
          <button type="button" class="icon-ghost" aria-label="Tutup panel" @click="emit('close')"><X width="16" height="16" /></button>
        </div>
      </header>

      <div class="panel-body">
        <!-- Pelanggan -->
        <section class="block">
          <h3 class="block-title">Pelanggan</h3>
          <div class="kv">
            <span class="kv-key">Nama</span>
            <span class="kv-val">{{ order.name }}</span>
          </div>
          <div class="kv">
            <span class="kv-key">WhatsApp</span>
            <span class="kv-val">
              <a :href="waHref(order.wa)" target="_blank" rel="noopener" class="link">{{ formatWaDisplay(order.wa) }}</a>
            </span>
          </div>
          <div v-if="order.deadline_at" class="kv">
            <span class="kv-key">Tenggat</span>
            <span class="kv-val mono">{{ tanggalJam(order.deadline_at) }}</span>
          </div>
        </section>

        <!-- Brief -->
        <section v-if="briefLines.length" class="block">
          <h3 class="block-title">Brief</h3>
          <ul class="brief">
            <li v-for="(line, index) in briefLines" :key="index">{{ line }}</li>
          </ul>
          <a v-if="order.file_link" :href="order.file_link" target="_blank" rel="noopener" class="link file-link">
            Berkas desain{{ order.file_name ? ' — ' + order.file_name : '' }}
          </a>
        </section>

        <!-- Uang -->
        <section class="block">
          <h3 class="block-title">Pembayaran</h3>
          <div class="money-row">
            <div>
              <span class="kv-key">Total</span>
              <p class="money">{{ rupiah(order.price) }}</p>
            </div>
            <div class="badges">
              <Badge :tone="order.paid ? 'success' : 'neutral'" dot>{{ order.paid ? 'Lunas' : 'Belum lunas' }}</Badge>
              <Badge v-if="order.payment_status === 'pending_review'" tone="warning">Perlu verifikasi</Badge>
              <Badge v-else-if="order.payment_status === 'rejected'" tone="danger">Bukti ditolak</Badge>
            </div>
          </div>

          <p v-if="order.payment_proof_note" class="proof">
            <span class="proof-label">Bukti transfer</span>
            {{ order.payment_proof_note }}
          </p>

          <div v-if="!order.paid || order.payment_status === 'pending_review'" class="quick-actions">
            <Button size="sm" variant="primary" :loading="saving" @click="approvePayment">Verifikasi &amp; tandai lunas</Button>
            <a :href="waHref(order.wa, 'Halo ' + order.name + ', kami belum menemukan pembayaran untuk pesanan ' + order.code + '. Mohon dicek ya.')" target="_blank" rel="noopener">
              <Button size="sm" variant="secondary">Ingatkan via WhatsApp</Button>
            </a>
          </div>
        </section>

        <!-- Status -->
        <section class="block">
          <h3 class="block-title">Status produksi</h3>
          <div class="status-grid">
            <button
              v-for="status in statusOptions"
              :key="status"
              type="button"
              class="status-chip"
              :class="{ active: draftStatus === status }"
              :aria-pressed="draftStatus === status"
              @click="quickStatus(status)"
            >
              {{ STATUS_META[status].short }}
            </button>
          </div>
          <p class="hint">
            Perpindahan status dicatat di server. Pesanan berstatus selesai wajib lolos QC terlebih dahulu.
          </p>

          <AdminProductionChecklist :order="order" @changed="emit('changed')" />
        </section>

        <!-- Formulir sunting -->
        <section class="block">
          <h3 class="block-title">Sunting pesanan</h3>

          <div class="form-grid">
            <Field label="Total (Rp)" hint="Kosongkan bila harga belum final.">
              <Input v-model="draftPrice" type="number" min="0" inputmode="numeric" />
            </Field>

            <Field label="Tenggat">
              <Input v-model="draftDeadline" type="date" />
            </Field>

            <Field label="Status pembayaran">
              <select v-model="draftPaymentStatus" class="native-select">
                <option value="none">Belum ada bukti</option>
                <option value="pending_review">Menunggu verifikasi</option>
                <option value="approved">Disetujui</option>
                <option value="rejected">Ditolak</option>
              </select>
            </Field>

            <Field label="Status pesanan">
              <select v-model="draftStatus" class="native-select">
                <option v-for="status in statusOptions" :key="status" :value="status">{{ STATUS_META[status].label }}</option>
              </select>
            </Field>
          </div>

          <Field label="Catatan internal" hint="Tidak pernah dikirim ke pelanggan.">
            <Textarea v-model="draftNote" :rows="4" placeholder="Mis. bahan habis, tunggu restock 2 hari…" />
          </Field>

          <p v-if="errorText" class="form-error" role="alert">{{ errorText }}</p>

          <div class="form-actions">
            <Button variant="primary" :loading="saving" :disabled="!dirty" @click="save()">Simpan perubahan</Button>
            <Button variant="ghost" :disabled="saving || !dirty" @click="emit('changed')">Batalkan</Button>
          </div>
        </section>
      </div>

      <footer class="panel-foot">
        <Button variant="ghost" size="sm" :disabled="!previous" @click="previous && emit('move', previous.code)">
          ← {{ previous ? previous.code : 'Sebelumnya' }}
        </Button>
        <Button variant="ghost" size="sm" :disabled="!next" @click="next && emit('move', next.code)">
          {{ next ? next.code : 'Berikutnya' }} →
        </Button>
      </footer>
    </aside>
  </div>
</template>

<style scoped>
.panel-root {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: flex;
  justify-content: flex-end;
}

.panel-scrim {
  position: absolute;
  inset: 0;
  background: color-mix(in oklab, var(--text-primary) 18%, transparent);
  backdrop-filter: blur(2px);
}

.panel {
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(100%, 480px);
  height: 100dvh;
  border-left: 1px solid var(--border);
  background: var(--bg);
  animation: slide-in 220ms var(--motion-ease);
}

@keyframes slide-in {
  from {
    transform: translateX(16px);
    opacity: 0.6;
  }
}

@media (max-width: 620px) {
  .panel {
    width: 100%;
    border-left: none;
  }
}

.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.875rem 4rem 0.875rem 1rem;
  border-bottom: 1px solid var(--border);
}

.panel-title-row {
  display: flex;
  align-items: center;
  gap: 0.4375rem;
}

.panel-code {
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--text-primary);
}

.panel-service {
  margin-top: 0.25rem;
  font-size: 0.9375rem;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--text-primary);
}

.panel-sub {
  margin-top: 0.125rem;
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.panel-head-actions {
  display: flex;
  gap: 0.25rem;
}

.icon-ghost {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-muted);
  cursor: pointer;
}

.icon-ghost:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.panel-body {
  flex: 1;
  overflow-y: auto;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.block {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.block-title {
  font-family: var(--font-mono);
  font-size: 0.625rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.kv {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.8125rem;
}

.kv-key {
  color: var(--text-muted);
  font-size: 0.75rem;
}

.kv-val {
  color: var(--text-primary);
  text-align: right;
}

.mono {
  font-family: var(--font-mono);
  font-size: 0.75rem;
}

.link {
  color: var(--accent);
  text-decoration: none;
}

.link:hover {
  text-decoration: underline;
}

.brief {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.1875rem;
  padding: 0.625rem;
  border-radius: var(--radius-sm);
  background: var(--bg-subtle);
  font-size: 0.75rem;
  line-height: 1.55;
  color: var(--text-secondary);
}

.file-link {
  font-size: 0.75rem;
  font-weight: 500;
}

.money-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.money {
  font-family: var(--font-mono);
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
}

.badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  justify-content: flex-end;
}

.proof {
  font-size: 0.75rem;
  line-height: 1.55;
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px dashed var(--border-strong);
  color: var(--text-secondary);
}

.proof-label {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.625rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
  margin-bottom: 0.1875rem;
}

.quick-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

.status-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3125rem;
}

.status-chip {
  height: 30px;
  padding-inline: 0.625rem;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-secondary);
  font-size: 0.75rem;
  cursor: pointer;
  transition:
    border-color 130ms ease,
    background-color 130ms ease,
    color 130ms ease;
}

.status-chip:hover {
  border-color: var(--border-strong);
  color: var(--text-primary);
}

.status-chip.active {
  background: var(--text-primary);
  border-color: var(--text-primary);
  color: var(--bg);
}

.hint {
  font-size: 0.6875rem;
  line-height: 1.5;
  color: var(--text-muted);
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 0.625rem;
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

.form-error {
  font-size: 0.75rem;
  color: var(--danger);
}

.form-actions {
  display: flex;
  gap: 0.375rem;
}

.panel-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.625rem 1rem;
  border-top: 1px solid var(--border);
  background: var(--bg-subtle);
}
</style>
