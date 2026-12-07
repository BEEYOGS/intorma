<script setup lang="ts">
/**
 * Halaman lacak pesanan.
 *
 * Pelanggan membuka tautan berisi kode pesanan. Identitas (nama & WhatsApp)
 * dari sesi sebelumnya dipakai untuk membuka detail; bila perangkat belum
 * mengenal pesanan itu, pelanggan diminta memasukkan nomor WhatsApp pemesan.
 */
import { computed, ref, watch } from 'vue';
import { ArrowLeft, ExternalLink, MessageCircle, RefreshCw, Search, Upload } from '@lucide/vue';
import AppLink from '../shell/AppLink.vue';
import Badge from '../components/ui/Badge.vue';
import Button from '../components/ui/Button.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import Field from '../components/ui/Field.vue';
import Input from '../components/ui/Input.vue';
import Modal from '../components/ui/Modal.vue';
import Skeleton from '../components/ui/Skeleton.vue';
import StatusBadge from '../components/ui/StatusBadge.vue';
import Textarea from '../components/ui/Textarea.vue';
import OrderStatusTrack from '../components/shop/OrderStatusTrack.vue';
import OrderConversation from '../components/shop/OrderConversation.vue';
import OrderProofPanel from '../components/shop/OrderProofPanel.vue';
import { api, ApiError } from '../lib/api';
import { push, queryParam } from '../lib/router';
import { notify, errorMessage } from '../stores/toast';
import { customerSession } from '../stores/session';
import { cancelReasonError, cancelRequestBlocker, normalizeCancelReason } from '../lib/cancellation';
import { deadlineBadgeInfo, formatWaDisplay, isValidCode, normalizeCode, rupiah, tanggalJam, waHref } from '../lib/format';
import type { Order, PaymentSettings } from '../lib/types';

const props = defineProps<{ code?: string }>();

const inputCode = ref(props.code ?? queryParam('kode') ?? '');
const wa = ref(customerSession.value?.wa ?? '');
const order = ref<Order | null>(null);
const settings = ref<PaymentSettings | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);

const cancelOpen = ref(false);
const cancelReason = ref('');
const cancelError = ref<string | null>(null);
const cancelling = ref(false);

const proofOpen = ref(false);
const paymentNote = ref('');
const paymentError = ref<string | null>(null);
const paymentBusy = ref(false);

async function submitLookup() {
  const code = normalizeCode(inputCode.value);
  if (!isValidCode(code)) {
    error.value = 'Kode pesanan tidak valid. Contoh: INT-A1B2.';
    return;
  }
  if (!wa.value.trim()) {
    error.value = 'Masukkan nomor WhatsApp yang dipakai saat memesan.';
    return;
  }
  error.value = null;
  loading.value = true;
  try {
    const result = await api.getOrder(code, wa.value.trim());
    order.value = result.order;
    settings.value = result.settings ?? null;
    inputCode.value = result.order.code;
    push('/lacak/' + result.order.code, { replace: true });
  } catch (cause) {
    order.value = null;
    if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403 || cause.status === 404)) {
      error.value = 'Pesanan tidak ditemukan untuk nomor ini. Periksa kode dan nomor WhatsApp Anda.';
    } else {
      error.value = errorMessage(cause);
    }
  } finally {
    loading.value = false;
  }
}

watch(
  () => props.code,
  (next) => {
    if (!next) return;
    inputCode.value = next;
    if (wa.value.trim()) void submitLookup();
  },
  { immediate: true },
);

async function refresh() {
  if (!order.value) return;
  try {
    const result = await api.getOrder(order.value.code, wa.value.trim());
    order.value = result.order;
    notify.info('Status diperbarui');
  } catch (cause) {
    notify.error('Gagal menyegarkan pesanan', errorMessage(cause));
  }
}

const cancelBlocker = computed(() => (order.value ? cancelRequestBlocker(order.value) : 'Belum ada pesanan'));
const deadline = computed(() => (order.value ? deadlineBadgeInfo(order.value.deadline_at, order.value.status) : null));
const paymentLabel = computed(() => {
  const current = order.value;
  if (!current) return '—';
  if (current.paid) return 'Lunas';
  if (current.payment_status === 'pending_review') return 'Menunggu verifikasi';
  if (current.payment_status === 'rejected') return 'Bukti ditolak';
  return 'Belum lunas';
});

function openWhatsApp() {
  const number = settings.value?.waNumber;
  if (!order.value || !number) return;
  const text = 'Halo studio, saya ingin menanyakan pesanan ' + order.value.code + '.';
  window.open(waHref(number, text), '_blank', 'noopener');
}

async function requestCancel() {
  if (!order.value) return;
  const problem = cancelReasonError(normalizeCancelReason(cancelReason.value));
  if (problem) {
    cancelError.value = problem;
    return;
  }
  cancelling.value = true;
  try {
    const result = await api.requestOrderCancellation(order.value.code, normalizeCancelReason(cancelReason.value), wa.value.trim());
    order.value = result.order;
    cancelOpen.value = false;
    cancelReason.value = '';
    notify.success('Permintaan pembatalan dikirim', 'Studio meninjau permintaanmu dalam 1x24 jam.');
  } catch (cause) {
    cancelError.value = errorMessage(cause);
  } finally {
    cancelling.value = false;
  }
}

async function sendPaymentProof() {
  if (!order.value) return;
  const note = paymentNote.value.trim();
  if (note.length < 4) {
    paymentError.value = 'Tulis keterangan pembayaran, mis. nama pengirim dan bank.';
    return;
  }
  paymentBusy.value = true;
  try {
    const result = await api.submitPaymentProof(order.value.code, note, wa.value.trim());
    order.value = result.order;
    paymentNote.value = '';
    proofOpen.value = false;
    notify.success('Bukti pembayaran terkirim', 'Studio memverifikasi maksimal 1x24 jam.');
  } catch (cause) {
    paymentError.value = errorMessage(cause);
  } finally {
    paymentBusy.value = false;
  }
}
</script>
<template>
  <div class="track-page">
    <header class="page-head">
      <h1 class="page-title">Lacak pesanan</h1>
      <p class="page-sub">
        Masukkan kode pesanan dan nomor WhatsApp yang kamu pakai saat memesan. Kode dikirim ke WhatsApp
        setelah pesanan dibuat.
      </p>
    </header>

    <form class="lookup" @submit.prevent="submitLookup">
      <div class="lookup-field">
        <Search width="15" height="15" aria-hidden="true" />
        <Input v-model="inputCode" placeholder="Kode pesanan, mis. INT-A1B2" aria-label="Kode pesanan" />
      </div>
      <Input v-model="wa" type="tel" placeholder="Nomor WhatsApp pemesan" aria-label="Nomor WhatsApp" />
      <Button variant="primary" type="submit" :loading="loading">Lacak</Button>
    </form>

    <p v-if="error" class="track-error" role="alert">{{ error }}</p>

    <div v-if="loading && !order" class="track-loading">
      <Skeleton :height="120" />
      <Skeleton :height="180" />
    </div>

    <EmptyState
      v-else-if="!order"
      title="Belum ada pesanan yang dibuka"
      description="Masukkan kode pesanan dan nomor WhatsApp yang kamu pakai saat memesan untuk melihat progres produksi."
    />

    <template v-else>
      <header class="head">
        <div class="head-main">
          <AppLink to="/katalog" class="back-link"><ArrowLeft width="13" height="13" /> Katalog</AppLink>
          <h1 class="head-code">{{ order.code }}</h1>
          <p class="head-service">{{ order.service_label }} · {{ order.name }}</p>
        </div>
        <div class="head-actions">
          <StatusBadge :status="order.status" />
          <Button variant="ghost" size="sm" :icon-left="RefreshCw" @click="refresh">Segarkan</Button>
        </div>
      </header>

      <div class="grid">
        <div class="col">
          <OrderStatusTrack :order="order" show-tasks />

          <section class="card">
            <h2 class="card-title">Rincian pesanan</h2>
            <dl class="facts">
              <div class="fact">
                <dt>Total</dt>
                <dd class="strong">{{ order.price != null ? rupiah(order.price) : 'Menunggu penawaran' }}</dd>
              </div>
              <div class="fact">
                <dt>Pembayaran</dt>
                <dd>
                  <Badge :tone="order.paid ? 'success' : order.payment_status === 'rejected' ? 'danger' : 'warning'" size="sm">
                    {{ paymentLabel }}
                  </Badge>
                </dd>
              </div>
              <div v-if="order.deadline_at" class="fact">
                <dt>Tenggat</dt>
                <dd>
                  {{ tanggalJam(order.deadline_at) }}
                  <span v-if="deadline" class="deadline" :class="deadline.tone">{{ deadline.label }}</span>
                </dd>
              </div>
              <div class="fact">
                <dt>Jumlah</dt>
                <dd>{{ order.qty ?? '-' }} {{ order.unit_label }}</dd>
              </div>
              <div v-if="order.width_cm && order.height_cm" class="fact">
                <dt>Ukuran</dt>
                <dd>{{ order.width_cm }} x {{ order.height_cm }} cm</dd>
              </div>
              <div v-if="order.promo_code" class="fact">
                <dt>Promo</dt>
                <dd>{{ order.promo_code }} (-{{ rupiah(order.discount_amount) }})</dd>
              </div>
            </dl>

            <div v-if="order.brief" class="brief">
              <span class="brief-label">Brief</span>
              <p class="brief-body">{{ order.brief }}</p>
            </div>

            <a v-if="order.file_link" :href="order.file_link" target="_blank" rel="noopener noreferrer" class="file-link">
              <ExternalLink width="12" height="12" />
              {{ order.file_name || 'Berkas lampiran' }}
            </a>
          </section>

          <section v-if="!order.paid" class="card">
            <h2 class="card-title">Pembayaran</h2>
            <template v-if="settings && settings.enabled">
              <div class="bank">
                <div class="bank-row">
                  <span class="bank-label">Bank</span>
                  <span class="bank-value">{{ settings.bankName }} · a.n. {{ settings.bankHolder }}</span>
                </div>
                <div class="bank-row">
                  <span class="bank-label">No. rekening</span>
                  <span class="bank-value mono">{{ settings.bankAccount }}</span>
                </div>
                <div class="bank-row">
                  <span class="bank-label">Jumlah</span>
                  <span class="bank-value mono strong">{{ order.price != null ? rupiah(order.price) : '-' }}</span>
                </div>
              </div>
              <p v-if="settings.note" class="bank-note">{{ settings.note }}</p>

              <div v-if="order.payment_status === 'pending_review'" class="pending">
                <p class="pending-label">Bukti pembayaran sudah dikirim</p>
                <p class="pending-note">{{ order.payment_proof_note }}</p>
                <p class="pending-time">{{ order.payment_proof_at ? tanggalJam(order.payment_proof_at) : '' }}</p>
              </div>

              <div class="pay-actions">
                <Button variant="primary" size="sm" :icon-left="Upload" @click="proofOpen = true">Kirim bukti bayar</Button>
                <Button variant="secondary" size="sm" :icon-left="MessageCircle" @click="openWhatsApp">Konfirmasi via WhatsApp</Button>
              </div>
            </template>
            <p v-else class="bank-note">
              Studio belum mengaktifkan instruksi transfer otomatis. Hubungi kami lewat WhatsApp untuk detail pembayaran.
            </p>
          </section>

          <OrderProofPanel :code="order.code" :customer-wa="wa.trim()" />

          <section v-if="!order.cancel_requested_at" class="card card-quiet">
            <h2 class="card-title">Perlu membatalkan?</h2>
            <p class="card-copy">
              {{ cancelBlocker || 'Permintaan akan ditinjau studio sebelum dana dikembalikan.' }}
            </p>
            <Button v-if="!cancelBlocker" variant="ghost" size="sm" @click="cancelOpen = true">Ajukan pembatalan</Button>
          </section>

          <div v-else class="pending">
            <p class="pending-label">Permintaan pembatalan sedang ditinjau</p>
            <p class="pending-note">{{ order.cancel_reason }}</p>
          </div>
        </div>

        <div class="col">
          <OrderConversation :code="order.code" viewer="customer" :customer-wa="wa.trim()" />

          <section class="card card-quiet">
            <h2 class="card-title">Studio</h2>
            <p class="card-copy">{{ formatWaDisplay(settings?.waNumber) || 'Hubungi kami lewat WhatsApp.' }}</p>
            <Button variant="secondary" size="sm" :icon-left="MessageCircle" @click="openWhatsApp">Chat studio</Button>
          </section>
        </div>
      </div>
    </template>

    <Modal :open="proofOpen" title="Kirim bukti pembayaran" description="Studio memverifikasi bukti ini maksimal 1x24 jam." @close="proofOpen = false">
      <div class="form">
        <Field label="Keterangan" hint="Nama pengirim, bank, dan tanggal transfer membantu kami menemukan mutasinya.">
          <Textarea v-model="paymentNote" :rows="3" placeholder="Contoh: Transfer dari Budi, BCA, 12 Mei 14.30" />
        </Field>
        <p v-if="paymentError" class="track-error" role="alert">{{ paymentError }}</p>
      </div>
      <template #footer>
        <Button variant="ghost" @click="proofOpen = false">Batal</Button>
        <Button variant="primary" :loading="paymentBusy" @click="sendPaymentProof">Kirim bukti</Button>
      </template>
    </Modal>

    <Modal :open="cancelOpen" title="Ajukan pembatalan" description="Sampaikan alasan yang jelas agar studio bisa menindaklanjuti." @close="cancelOpen = false">
      <div class="form">
        <Field label="Alasan pembatalan" hint="Minimal 8 karakter. Bila sudah membayar, dana dikembalikan sesuai kebijakan studio.">
          <Textarea v-model="cancelReason" :rows="3" />
        </Field>
        <p v-if="cancelError" class="track-error" role="alert">{{ cancelError }}</p>
      </div>
      <template #footer>
        <Button variant="ghost" @click="cancelOpen = false">Batal</Button>
        <Button variant="primary" :loading="cancelling" @click="requestCancel">Kirim permintaan</Button>
      </template>
    </Modal>
  </div>
</template>
<style scoped>
.track-page {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 980px;
  margin-inline: auto;
  padding: 1rem;
}

.page-head {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.page-title {
  font-family: var(--font-display);
  font-size: 1.75rem;
  font-weight: 600;
  letter-spacing: -0.025em;
  color: var(--text-primary);
}

.page-sub {
  font-size: 0.8125rem;
  line-height: 1.6;
  color: var(--text-muted);
  max-width: 60ch;
}

.lookup {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 0.625rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg-subtle);
}

.lookup-field {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  flex: 1 1 200px;
  padding-inline: 0.5rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--bg);
  color: var(--text-muted);
}

.track-error {
  font-size: 0.75rem;
  color: var(--danger);
}

.track-loading {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
}

.head-main {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.back-link {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.6875rem;
  color: var(--text-muted);
  text-decoration: none;
}

.back-link:hover {
  color: var(--text-primary);
}

.head-code {
  font-family: var(--font-display);
  font-size: 1.5rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--text-primary);
}

.head-service {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 0.75rem;
  align-items: start;
}

.col {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
}

.card {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.875rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
}

.card-quiet {
  background: var(--bg-subtle);
}

.card-title {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
}

.card-copy {
  font-size: 0.75rem;
  line-height: 1.55;
  color: var(--text-muted);
}

.facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 0.5rem;
}

.fact {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.fact dt {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.fact dd {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--text-primary);
}

.fact dd.strong {
  font-weight: 600;
}

.deadline {
  margin-left: 0.25rem;
  padding: 0.0625rem 0.3125rem;
  border-radius: 9999px;
  font-size: 0.5625rem;
}

.deadline.overdue {
  background: color-mix(in oklab, var(--danger) 12%, transparent);
  color: var(--danger);
}

.deadline.soon {
  background: color-mix(in oklab, var(--warning) 14%, transparent);
  color: color-mix(in oklab, var(--warning) 78%, var(--text-primary));
}

.deadline.ok {
  background: var(--surface);
  color: var(--text-muted);
}

.brief {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-sm);
  background: var(--bg-subtle);
}

.brief-label {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.brief-body {
  font-size: 0.75rem;
  line-height: 1.6;
  color: var(--text-secondary);
  white-space: pre-wrap;
}

.file-link {
  display: inline-flex;
  align-items: center;
  gap: 0.3125rem;
  font-size: 0.6875rem;
  color: var(--accent);
  text-decoration: none;
}

.bank {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px dashed var(--border-strong);
}

.bank-row {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.75rem;
}

.bank-label {
  color: var(--text-muted);
}

.bank-value {
  color: var(--text-primary);
}

.bank-value.strong {
  font-weight: 600;
}

.mono {
  font-family: var(--font-mono);
}

.bank-note {
  font-size: 0.6875rem;
  line-height: 1.55;
  color: var(--text-muted);
}

.pending {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px solid color-mix(in oklab, var(--warning) 32%, transparent);
  background: color-mix(in oklab, var(--warning) 8%, transparent);
}

.pending-label {
  font-size: 0.75rem;
  font-weight: 500;
  color: color-mix(in oklab, var(--warning) 78%, var(--text-primary));
}

.pending-note {
  font-size: 0.6875rem;
  color: var(--text-secondary);
}

.pending-time {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  color: var(--text-muted);
}

.pay-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

.form {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

@media (max-width: 900px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
