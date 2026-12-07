<script setup lang="ts">
/**
 * Rincian harga resmi dari /api/quote (server = sumber kebenaran harga).
 *
 * Menampilkan baris biaya dasar, opsi berbayar, diskon promo, total yang harus
 * dibayar, serta estimasi hari kerja. Galat promo ditampilkan terpisah supaya
 * pengguna tahu diskon tidak dipakai tanpa mengira totalnya salah.
 */
import { computed } from 'vue';
import { rupiah } from '../../lib/format';
import type { QuoteResponse } from '../../lib/types';

const props = withDefaults(
  defineProps<{ quote: QuoteResponse | null; loading?: boolean; error?: string | null }>(),
  { loading: false, error: null },
);

/*
 * `lines` sudah memuat baris biaya dasar DAN setiap opsi berbayar (lihat
 * buildQuote), jadi daftar `options` hanya dipakai untuk agregasi — bukan
 * untuk ditampilkan lagi di sini. Menampilkannya dua kali membuat nota dan
 * kalkulator terlihat menagih opsi yang sama dua kali.
 */
const lines = computed(() => props.quote?.lines ?? []);
</script>

<template>
  <div class="breakdown" aria-live="polite">
    <p v-if="error" class="breakdown-error" role="alert">{{ error }}</p>
    <template v-else-if="quote">
      <dl class="breakdown-lines">
        <div v-for="(line, index) in lines" :key="'line-' + index" class="line">
          <dt>
            {{ line.label }}
            <span v-if="line.detail" class="line-detail">{{ line.detail }}</span>
          </dt>
          <dd>{{ line.amount === 0 ? 'Termasuk' : rupiah(line.amount) }}</dd>
        </div>

        <div v-if="quote.discount > 0" class="line discount">
          <dt>Diskon promo{{ quote.promoCode ? ' (' + quote.promoCode + ')' : '' }}</dt>
          <dd>−{{ rupiah(quote.discount) }}</dd>
        </div>
      </dl>

      <p v-if="quote.promoError" class="promo-error" role="alert">{{ quote.promoError }}</p>

      <div class="breakdown-total">
        <span>Total</span>
        <strong>{{ rupiah(quote.total) }}</strong>
      </div>

      <p class="breakdown-meta">
        Satuan: {{ quote.unit }}
        <span v-if="quote.qty"> · {{ quote.qty }} unit</span>
        <span v-if="quote.area"> · {{ quote.area.toFixed(2) }} m²</span>
      </p>
    </template>
    <p v-else-if="loading" class="breakdown-pending">Menghitung harga…</p>
  </div>
</template>

<style scoped>
.breakdown {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.breakdown-lines {
  display: flex;
  flex-direction: column;
  gap: 0.4375rem;
}

.line {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  font-size: 0.8125rem;
}

.line dt {
  color: var(--text-secondary);
  min-width: 0;
}

.line-detail {
  display: block;
  font-size: 0.6875rem;
  color: var(--text-muted);
  margin-top: 0.0625rem;
}

.line dd {
  font-family: var(--font-mono);
  color: var(--text-primary);
  white-space: nowrap;
}

.line.discount dt,
.line.discount dd {
  color: var(--success);
}

.breakdown-total {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--border);
  font-size: 0.8125rem;
  color: var(--text-secondary);
}

.breakdown-total strong {
  font-family: var(--font-mono);
  font-size: 1.125rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--text-primary);
}

.breakdown-meta {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.breakdown-error {
  font-size: 0.8125rem;
  color: var(--danger);
}

.promo-error {
  font-size: 0.75rem;
  line-height: 1.45;
  padding: 0.4375rem 0.625rem;
  border-radius: var(--radius-sm);
  background: color-mix(in oklab, var(--danger) 10%, transparent);
  color: var(--danger);
}

.breakdown-pending {
  font-size: 0.8125rem;
  color: var(--text-muted);
}
</style>
