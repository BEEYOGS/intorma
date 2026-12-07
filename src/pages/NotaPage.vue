<script setup lang="ts">
/**
 * Nota / invoice yang bisa dicetak pelanggan.
 *
 * Halaman ini tidak memerlukan login bila tautannya dibuka dengan parameter wa,
 * tetapi selalu memakai data server: jumlah, promo, dan status bayar apa adanya.
 */
import { computed, onMounted, ref } from 'vue';
import { ArrowLeft, Printer } from '@lucide/vue';
import AppLink from '../shell/AppLink.vue';
import Button from '../components/ui/Button.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import Skeleton from '../components/ui/Skeleton.vue';
import { api, ApiError } from '../lib/api';
import { queryParam } from '../lib/router';
import { errorMessage } from '../stores/toast';
import { customerSession } from '../stores/session';
import { formatWaDisplay, rupiah, tanggal, tanggalJam } from '../lib/format';
import type { Order, PaymentSettings } from '../lib/types';

const props = defineProps<{ code: string }>();

const order = ref<Order | null>(null);
const settings = ref<PaymentSettings | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);

onMounted(async () => {
  const wa = customerSession.value?.wa ?? queryParam('wa') ?? '';
  try {
    const result = await api.getOrder(props.code, wa);
    order.value = result.order;
    settings.value = result.settings ?? null;
  } catch (cause) {
    error.value = cause instanceof ApiError && cause.status >= 400 && cause.status < 500
      ? 'Nota ini tidak dapat dibuka. Minta tautan baru ke studio bila pesananmu tidak muncul.'
      : errorMessage(cause);
  } finally {
    loading.value = false;
  }
});

// `snapshot.lines` sudah mencakup opsi berbayar; tidak perlu digabung lagi.
const lines = computed(() => order.value?.snapshot?.lines ?? []);
const paidLabel = computed(() => (order.value?.paid ? 'LUNAS' : 'BELUM LUNAS'));

function print() {
  window.print();
}
</script>
<template>
  <div class="nota-page">
    <div class="toolbar">
      <AppLink to="/" class="back"><ArrowLeft width="13" height="13" /> Beranda</AppLink>
      <Button v-if="order" variant="secondary" size="sm" :icon-left="Printer" @click="print">Cetak / simpan PDF</Button>
    </div>

    <div v-if="loading" class="nota-loading">
      <Skeleton :height="280" />
    </div>

    <EmptyState v-else-if="error || !order" title="Nota tidak tersedia" :description="error ?? 'Pesanan tidak ditemukan.'" />

    <article v-else class="nota">
      <header class="nota-head">
        <div>
          <p class="brand">in.torma</p>
          <p class="brand-sub">Studio desain & percetakan</p>
        </div>
        <div class="nota-id">
          <p class="nota-code">{{ order.code }}</p>
          <p class="nota-date">{{ tanggal(order.created_at) }}</p>
        </div>
      </header>

      <section class="parties">
        <div>
          <p class="label">Ditagihkan kepada</p>
          <p class="value strong">{{ order.name }}</p>
          <p class="value">{{ formatWaDisplay(order.wa) }}</p>
        </div>
        <div>
          <p class="label">Layanan</p>
          <p class="value strong">{{ order.service_label }}</p>
          <p class="value">{{ order.unit_label }}</p>
        </div>
        <div>
          <p class="label">Status</p>
          <p class="value strong" :class="order.paid ? 'ok' : 'warn'">{{ paidLabel }}</p>
          <p class="value">{{ order.paid ? 'Diverifikasi studio' : 'Menunggu pembayaran' }}</p>
        </div>
      </section>

      <table class="lines">
        <thead>
          <tr>
            <th>Deskripsi</th>
            <th class="num">Nominal</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(line, index) in lines" :key="'l' + index">
            <td>
              {{ line.label }}
              <span v-if="line.detail" class="detail">{{ line.detail }}</span>
            </td>
            <td class="num">{{ rupiah(line.amount) }}</td>
          </tr>
          <tr v-if="!lines.length">
            <td>{{ order.service_label }}</td>
            <td class="num">{{ order.subtotal != null ? rupiah(order.subtotal) : '-' }}</td>
          </tr>
        </tbody>
      </table>

      <section class="totals">
        <div class="total-row">
          <span>Subtotal</span>
          <span>{{ order.subtotal != null ? rupiah(order.subtotal) : '-' }}</span>
        </div>
        <div v-if="order.discount_amount" class="total-row discount">
          <span>Diskon {{ order.promo_code }}</span>
          <span>-{{ rupiah(order.discount_amount) }}</span>
        </div>
        <div class="total-row grand">
          <span>Total</span>
          <span>{{ order.price != null ? rupiah(order.price) : 'Menunggu penawaran' }}</span>
        </div>
      </section>

      <section v-if="settings?.enabled && !order.paid" class="transfer">
        <p class="label">Transfer ke</p>
        <p class="value strong">{{ settings.bankName }} · {{ settings.bankAccount }}</p>
        <p class="value">a.n. {{ settings.bankHolder }}</p>
        <p v-if="settings.note" class="note">{{ settings.note }}</p>
      </section>

      <section v-if="order.brief" class="brief">
        <p class="label">Brief</p>
        <p class="value pre">{{ order.brief }}</p>
      </section>

      <footer class="nota-foot">
        <p>Dibuat {{ tanggalJam(order.updated_at) }} · Nota ini sah tanpa tanda tangan.</p>
        <p v-if="settings?.waNumber">Pertanyaan? WhatsApp {{ formatWaDisplay(settings.waNumber) }}</p>
      </footer>
    </article>
  </div>
</template>

<style scoped>
.nota-page {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  max-width: 760px;
  margin-inline: auto;
  padding: 1rem;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.back {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.6875rem;
  color: var(--text-muted);
  text-decoration: none;
}

.nota-loading {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.nota {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.25rem;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--bg);
}

.nota-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--border);
}

.brand {
  font-family: var(--font-display);
  font-size: 1.125rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--text-primary);
}

.brand-sub {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.nota-id {
  text-align: right;
}

.nota-code {
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--text-primary);
}

.nota-date {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.parties {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 0.75rem;
}

.label {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.value {
  font-size: 0.75rem;
  line-height: 1.55;
  color: var(--text-secondary);
}

.value.strong {
  font-weight: 500;
  color: var(--text-primary);
}

.value.pre {
  white-space: pre-wrap;
}

.ok {
  color: var(--success);
}

.warn {
  color: var(--warning);
}

.lines {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.75rem;
}

.lines th {
  padding: 0.375rem 0;
  border-bottom: 1px solid var(--border);
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  text-align: left;
}

.lines td {
  padding: 0.4375rem 0;
  border-bottom: 1px solid var(--border);
  color: var(--text-secondary);
}

.lines .num {
  text-align: right;
  font-family: var(--font-mono);
  color: var(--text-primary);
}

.detail {
  display: block;
  font-size: 0.625rem;
  color: var(--text-muted);
}

.totals {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  align-self: flex-end;
  min-width: 220px;
}

.total-row {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.total-row.discount {
  color: var(--success);
}

.total-row.grand {
  padding-top: 0.375rem;
  border-top: 1px solid var(--border);
  font-size: 1rem;
  font-weight: 600;
  font-family: var(--font-display);
  color: var(--text-primary);
}

.transfer {
  padding: 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px dashed var(--border-strong);
}

.note {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.brief {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.nota-foot {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  padding-top: 0.625rem;
  border-top: 1px solid var(--border);
  font-size: 0.625rem;
  color: var(--text-muted);
}

@media print {
  .toolbar {
    display: none;
  }

  .nota-page {
    padding: 0;
  }

  .nota {
    border: none;
    border-radius: 0;
  }
}
</style>
