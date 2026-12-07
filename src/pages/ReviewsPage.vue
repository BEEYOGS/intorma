<script setup lang="ts">
/**
 * Ulasan pelanggan dan formulir menulis ulasan.
 *
 * Ulasan baru masuk sebagai draf (belum disetujui) sesuai kebijakan server;
 * daftar di halaman ini hanya memuat ulasan yang sudah disetujui studio.
 */
import { computed, ref } from 'vue';
import { MessageSquareQuote, Send } from '@lucide/vue';
import Button from '../components/ui/Button.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import Field from '../components/ui/Field.vue';
import Input from '../components/ui/Input.vue';
import Modal from '../components/ui/Modal.vue';
import Skeleton from '../components/ui/Skeleton.vue';
import Stars from '../components/ui/Stars.vue';
import Textarea from '../components/ui/Textarea.vue';
import { api } from '../lib/api';
import { notify, errorMessage } from '../stores/toast';
import { bootstrapData } from '../stores/bootstrap';
import { customerSession } from '../stores/session';
import { normalizeWA, tanggal } from '../lib/format';
import type { Review } from '../lib/types';

const data = bootstrapData();
const reviews = computed(() => data.value.reviews.filter((review) => review.approved));

const average = computed(() => {
  if (!reviews.value.length) return 0;
  const total = reviews.value.reduce((sum, review) => sum + review.rating, 0);
  return Math.round((total / reviews.value.length) * 10) / 10;
});

const distribution = computed(() => {
  const buckets = [5, 4, 3, 2, 1].map((rating) => ({
    rating,
    count: reviews.value.filter((review) => review.rating === rating).length,
  }));
  const max = Math.max(1, ...buckets.map((bucket) => bucket.count));
  return buckets.map((bucket) => ({ ...bucket, share: Math.round((bucket.count / max) * 100) }));
});

const open = ref(false);
const busy = ref(false);
const formError = ref<string | null>(null);
const form = ref({
  name: customerSession.value?.name ?? '',
  role: '',
  rating: 5,
  comment: '',
  orderCode: '',
});

const loading = computed(() => !data.value.reviews.length && data.value.services.length === 0);

async function submit() {
  if (form.value.name.trim().length < 2) {
    formError.value = 'Tulis nama kamu.';
    return;
  }
  if (form.value.comment.trim().length < 12) {
    formError.value = 'Ceritakan pengalamanmu minimal 12 karakter.';
    return;
  }
  busy.value = true;
  formError.value = null;
  try {
    await api.submitReview({
      name: form.value.name.trim(),
      role: form.value.role.trim(),
      rating: form.value.rating,
      comment: form.value.comment.trim(),
      orderCode: form.value.orderCode.trim(),
      customerWa: customerSession.value?.wa ? normalizeWA(customerSession.value.wa) : undefined,
    });
    open.value = false;
    form.value.comment = '';
    notify.success('Terima kasih!', 'Ulasanmu ditinjau studio sebelum tampil di halaman ini.');
  } catch (cause) {
    formError.value = errorMessage(cause);
  } finally {
    busy.value = false;
  }
}

function initialOf(review: Review): string {
  return (review.name || '?').trim().charAt(0).toUpperCase();
}
</script>
<template>
  <div class="rev-page">
    <header class="rev-head">
      <div>
        <h1 class="rev-title">Ulasan pelanggan</h1>
        <p class="rev-sub">Cerita nyata dari studio, tanpa filter selektif.</p>
      </div>
      <Button variant="primary" size="sm" :icon-left="Send" @click="open = true">Tulis ulasan</Button>
    </header>

    <div v-if="loading" class="rev-loading">
      <Skeleton :height="120" />
      <Skeleton :height="120" />
    </div>

    <template v-else>
      <section v-if="reviews.length" class="summary">
        <div class="summary-score">
          <span class="score">{{ average.toFixed(1) }}</span>
          <Stars :value="average" :size="14" />
          <span class="score-count">{{ reviews.length }} ulasan</span>
        </div>
        <div class="summary-bars">
          <div v-for="bucket in distribution" :key="bucket.rating" class="bar-row">
            <span class="bar-label">{{ bucket.rating }}</span>
            <span class="bar"><span :style="{ width: bucket.share + '%' }" /></span>
            <span class="bar-count">{{ bucket.count }}</span>
          </div>
        </div>
      </section>

      <EmptyState
        v-if="!reviews.length"
        title="Belum ada ulasan"
        description="Jadi yang pertama berbagi pengalaman setelah pesananmu selesai."
      />

      <ul v-else class="rev-list">
        <li v-for="review in reviews" :key="review.id" class="rev-card">
          <header class="rev-card-head">
            <span class="avatar" aria-hidden="true">{{ initialOf(review) }}</span>
            <div class="who">
              <span class="who-name">{{ review.name }}</span>
              <span v-if="review.role" class="who-role">{{ review.role }}</span>
            </div>
            <div class="rev-meta">
              <Stars :value="review.rating" :size="12" />
              <span class="rev-date">{{ tanggal(review.created_at) }}</span>
            </div>
          </header>
          <p class="rev-body">{{ review.comment }}</p>
          <div v-if="review.reply" class="rev-reply">
            <span class="reply-label"><MessageSquareQuote width="11" height="11" /> Balasan studio</span>
            <p class="reply-body">{{ review.reply }}</p>
          </div>
        </li>
      </ul>
    </template>

    <Modal :open="open" title="Tulis ulasan" description="Ulasan tampil setelah ditinjau studio. Ceritakan jujur ya." size="md" @close="open = false">
      <div class="form">
        <div class="row">
          <Field label="Nama" required>
            <Input v-model="form.name" placeholder="Nama atau nama brand" />
          </Field>
          <Field label="Peran / jenis pesanan" hint="Opsional, mis. pemilik kedai kopi.">
            <Input v-model="form.role" placeholder="Pemilik kedai" />
          </Field>
        </div>
        <Field label="Kode pesanan" hint="Opsional. Membantu kami menautkan ulasan ke riwayat pesanan.">
          <Input v-model="form.orderCode" placeholder="INT-A1B2" />
        </Field>
        <Field label="Penilaian">
          <Stars :value="form.rating" interactive :size="22" show-value @change="form.rating = $event" />
        </Field>
        <Field label="Ulasan" hint="Minimal 12 karakter." required>
          <Textarea v-model="form.comment" :rows="4" placeholder="Ceritakan proses brief, hasil akhir, dan pelayanan yang kamu rasakan." />
        </Field>
        <p v-if="formError" class="rev-error" role="alert">{{ formError }}</p>
      </div>
      <template #footer>
        <Button variant="ghost" @click="open = false">Batal</Button>
        <Button variant="primary" :loading="busy" @click="submit">Kirim ulasan</Button>
      </template>
    </Modal>
  </div>
</template>

<style scoped>
.rev-page {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  max-width: 820px;
  margin-inline: auto;
  padding: 1rem;
}

.rev-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
}

.rev-title {
  font-family: var(--font-display);
  font-size: 1.75rem;
  font-weight: 600;
  letter-spacing: -0.025em;
  color: var(--text-primary);
}

.rev-sub {
  font-size: 0.8125rem;
  color: var(--text-muted);
}

.rev-loading {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.summary {
  display: grid;
  grid-template-columns: 160px minmax(0, 1fr);
  gap: 1rem;
  padding: 0.875rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg-subtle);
}

.summary-score {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.score {
  font-family: var(--font-display);
  font-size: 2.25rem;
  font-weight: 600;
  line-height: 1;
  letter-spacing: -0.03em;
  color: var(--text-primary);
}

.score-count {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.summary-bars {
  display: flex;
  flex-direction: column;
  gap: 0.1875rem;
}

.bar-row {
  display: grid;
  grid-template-columns: 12px minmax(0, 1fr) 24px;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.625rem;
  color: var(--text-muted);
}

.bar {
  height: 6px;
  border-radius: 9999px;
  background: var(--surface);
  overflow: hidden;
}

.bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--accent);
}

.bar-count {
  font-family: var(--font-mono);
  text-align: right;
}

.rev-list {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 0.625rem;
}

.rev-card {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
}

.rev-card-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 9999px;
  background: var(--surface);
  font-size: 0.6875rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.who {
  display: flex;
  flex-direction: column;
  gap: 0.0625rem;
  flex: 1;
  min-width: 0;
}

.who-name {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--text-primary);
}

.who-role {
  font-size: 0.625rem;
  color: var(--text-muted);
}

.rev-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.0625rem;
}

.rev-date {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  color: var(--text-muted);
}

.rev-body {
  font-size: 0.75rem;
  line-height: 1.65;
  color: var(--text-secondary);
}

.rev-reply {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  padding: 0.4375rem 0.5rem;
  border-left: 2px solid var(--border-strong);
  background: var(--bg-subtle);
}

.reply-label {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.reply-body {
  font-size: 0.6875rem;
  line-height: 1.6;
  color: var(--text-secondary);
}

.form {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

.row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 0.5rem;
}

.rev-error {
  font-size: 0.6875rem;
  color: var(--danger);
}

@media (max-width: 620px) {
  .summary {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
