<script setup lang="ts">
/**
 * Moderasi ulasan.
 *
 * Ulasan baru tidak tampil di situs sebelum disetujui. Halaman ini dibuat untuk
 * dua pekerjaan saja: menyetujui yang layak, dan membalas dengan nada studio.
 * Ulasan yang datang dari pesanan asli diberi penanda agar bisa dibedakan
 * dari masukan anonim.
 */
import { computed, ref } from 'vue';
import { Check, MessageSquareReply, Search, ShieldOff, Trash2 } from '@lucide/vue';
import Badge from '../../components/ui/Badge.vue';
import Button from '../../components/ui/Button.vue';
import EmptyState from '../../components/ui/EmptyState.vue';
import Input from '../../components/ui/Input.vue';
import Modal from '../../components/ui/Modal.vue';
import Skeleton from '../../components/ui/Skeleton.vue';
import Stars from '../../components/ui/Stars.vue';
import Textarea from '../../components/ui/Textarea.vue';
import { useAdminData } from '../../stores/admin-data';
import { notify, errorMessage } from '../../stores/toast';
import { api } from '../../lib/api';
import { tanggal } from '../../lib/format';
import type { Review } from '../../lib/types';

const { data, loading, error, reload } = useAdminData();

const reviews = computed(() => data.value?.reviews ?? []);
const tab = ref<'tertunda' | 'tampil' | 'semua'>('tertunda');
const search = ref('');
const busyId = ref<string | null>(null);
const replying = ref<Review | null>(null);
const replyText = ref('');
const replyingBusy = ref(false);

const counts = computed(() => ({
  pending: reviews.value.filter((review) => !review.approved).length,
  approved: reviews.value.filter((review) => review.approved).length,
}));

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase();
  return reviews.value.filter((review) => {
    if (tab.value === 'tertunda' && review.approved) return false;
    if (tab.value === 'tampil' && !review.approved) return false;
    if (!q) return true;
    return (review.name + ' ' + review.comment + ' ' + (review.order_code ?? '')).toLowerCase().includes(q);
  });
});

const average = computed(() => {
  const approved = reviews.value.filter((review) => review.approved);
  if (!approved.length) return null;
  return Math.round((approved.reduce((sum, review) => sum + review.rating, 0) / approved.length) * 10) / 10;
});

async function moderate(review: Review, approved: boolean) {
  busyId.value = review.id;
  try {
    await api.adminModerateReview(String(review.id), approved);
    notify.success(approved ? 'Ulasan ditampilkan di situs' : 'Ulasan disembunyikan');
    await reload({ force: true });
  } catch (cause) {
    notify.error('Gagal mengubah ulasan', errorMessage(cause));
  } finally {
    busyId.value = null;
  }
}

function openReply(review: Review) {
  replying.value = review;
  replyText.value = review.reply ?? '';
}

async function sendReply() {
  if (!replying.value) return;
  const reply = replyText.value.trim();
  if (!reply) {
    notify.error('Balasan masih kosong');
    return;
  }
  replyingBusy.value = true;
  try {
    await api.adminReplyReview(String(replying.value.id), reply);
    notify.success('Balasan terkirim');
    replying.value = null;
    await reload({ force: true });
  } catch (cause) {
    notify.error('Balasan gagal disimpan', errorMessage(cause));
  } finally {
    replyingBusy.value = false;
  }
}

const emptyCopy = computed(() => {
  if (tab.value === 'tertunda') return { title: 'Tidak ada ulasan menunggu', description: 'Semua ulasan yang masuk sudah ditinjau.' };
  if (tab.value === 'tampil') return { title: 'Belum ada ulasan tampil', description: 'Setujui ulasan agar muncul di halaman publik.' };
  return { title: 'Belum ada ulasan', description: 'Bagikan tautan ulasan ke pelanggan yang sudah selesai dipesan.' };
});
</script>

<template>
  <div class="rev">
    <header class="rev-head">
      <div>
        <h1 class="rev-title">Ulasan</h1>
        <p class="rev-copy">
          {{ counts.pending }} menunggu · {{ counts.approved }} tampil<span v-if="average !== null"> · rata-rata {{ average }}/5</span>
        </p>
      </div>
      <Button variant="secondary" size="sm" :loading="loading" @click="reload({ force: true })">Segarkan</Button>
    </header>

    <p v-if="error" class="rev-error" role="alert">{{ error }}</p>

    <div class="rev-toolbar">
      <div class="rev-tabs">
        <button type="button" :class="{ active: tab === 'tertunda' }" @click="tab = 'tertunda'">
          Menunggu<span v-if="counts.pending"> · {{ counts.pending }}</span>
        </button>
        <button type="button" :class="{ active: tab === 'tampil' }" @click="tab = 'tampil'">Tampil</button>
        <button type="button" :class="{ active: tab === 'semua' }" @click="tab = 'semua'">Semua</button>
      </div>
      <label class="rev-search">
        <Search width="14" height="14" aria-hidden="true" />
        <Input v-model="search" type="search" size="sm" placeholder="Cari nama, isi, atau kode…" />
      </label>
    </div>

    <div v-if="loading && !reviews.length" class="rev-loading">
      <Skeleton v-for="n in 3" :key="n" :height="96" />
    </div>

    <EmptyState v-else-if="!filtered.length" :title="emptyCopy.title" :description="emptyCopy.description" />

    <ul v-else class="rev-list">
      <li v-for="review in filtered" :key="review.id" class="rev-card">
        <div class="rev-top">
          <div class="rev-ident">
            <span class="rev-name">{{ review.name }}</span>
            <Badge v-if="review.order_code" tone="neutral" size="sm">
              <span class="mono">{{ review.order_code }}</span>
            </Badge>
            <Badge v-else tone="warning" size="sm">Tanpa pesanan</Badge>
          </div>
          <div class="rev-meta">
            <Stars :value="review.rating" />
            <span class="rev-date">{{ tanggal(review.created_at) }}</span>
          </div>
        </div>

        <p class="rev-comment">{{ review.comment }}</p>

        <div v-if="review.reply" class="rev-reply">
          <span class="rev-reply-label">Balasan studio</span>
          <p>{{ review.reply }}</p>
        </div>

        <div class="rev-actions">
          <template v-if="!review.approved">
            <Button variant="primary" size="sm" :icon-left="Check" :loading="busyId === String(review.id)" @click="moderate(review, true)">
              Setujui
            </Button>
            <Button variant="ghost" size="sm" :icon-left="Trash2" @click="moderate(review, false)">Tolak</Button>
          </template>
          <template v-else>
            <Button variant="secondary" size="sm" :icon-left="ShieldOff" :loading="busyId === String(review.id)" @click="moderate(review, false)">
              Sembunyikan
            </Button>
          </template>
          <Button variant="ghost" size="sm" :icon-left="MessageSquareReply" @click="openReply(review)">
            {{ review.reply ? 'Ubah balasan' : 'Balas' }}
          </Button>
        </div>
      </li>
    </ul>

    <Modal :open="Boolean(replying)" title="Balas ulasan" description="Balasan tampil publik di bawah ulasan." @close="replying = null">
      <div class="reply-form">
        <p class="reply-quote">"{{ replying?.comment }}"</p>
        <Textarea v-model="replyText" :rows="4" placeholder="Terima kasih atas ulasannya…" />
        <p class="reply-hint">
          Nada yang baik: sebutkan hal spesifik yang diulas, jangan berjanji berlebihan, dan tawarkan jalan keluar bila ada keluhan.
        </p>
      </div>
      <template #footer>
        <Button variant="ghost" @click="replying = null">Batal</Button>
        <Button variant="primary" :loading="replyingBusy" @click="sendReply">Kirim balasan</Button>
      </template>
    </Modal>
  </div>
</template>

<style scoped>
.rev {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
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
  font-size: 1.375rem;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--text-primary);
}

.rev-copy {
  margin-top: 0.1875rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.rev-error {
  font-size: 0.75rem;
  color: var(--danger);
}

.rev-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.rev-tabs {
  display: inline-flex;
  padding: 2px;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--bg-subtle);
}

.rev-tabs button {
  height: 26px;
  padding-inline: 0.625rem;
  border: none;
  border-radius: 9999px;
  background: transparent;
  font-size: 0.6875rem;
  color: var(--text-muted);
  cursor: pointer;
}

.rev-tabs button.active {
  background: var(--bg);
  color: var(--text-primary);
}

.rev-search {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  flex: 1 1 200px;
  max-width: 260px;
  padding-inline: 0.5rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--bg);
  color: var(--text-muted);
}

.rev-search :deep(input) {
  border: none;
  box-shadow: none;
  background: transparent;
  padding-inline: 0;
}

.rev-loading {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.rev-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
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

.rev-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.rev-ident {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.rev-name {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
}

.rev-meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.rev-date {
  font-family: var(--font-mono);
  font-size: 0.625rem;
  color: var(--text-muted);
}

.rev-comment {
  font-size: 0.8125rem;
  line-height: 1.6;
  color: var(--text-secondary);
}

.rev-reply {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-sm);
  border-left: 2px solid var(--border-strong);
  background: var(--bg-subtle);
  font-size: 0.75rem;
  line-height: 1.55;
  color: var(--text-secondary);
}

.rev-reply-label {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.rev-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}

.mono {
  font-family: var(--font-mono);
  font-size: 0.625rem;
}

.reply-form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.reply-quote {
  font-size: 0.75rem;
  line-height: 1.55;
  color: var(--text-secondary);
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-sm);
  background: var(--bg-subtle);
}

.reply-hint {
  font-size: 0.6875rem;
  line-height: 1.5;
  color: var(--text-muted);
}
</style>
