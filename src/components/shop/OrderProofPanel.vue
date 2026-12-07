<script setup lang="ts">
/**
 * Panel proof desain untuk pelanggan.
 *
 * Satu proof = satu versi berkas yang harus disetujui sebelum produksi jalan.
 * Komponen ini menampilkan versi terbaru, riwayat versi lama, dan dua tindakan
 * yang jelas: setujui, atau minta revisi dengan alasan tertulis.
 */
import { computed, onMounted, ref } from 'vue';
import { Check, ExternalLink, RotateCcw } from '@lucide/vue';
import Badge from '../ui/Badge.vue';
import Button from '../ui/Button.vue';
import EmptyState from '../ui/EmptyState.vue';
import Skeleton from '../ui/Skeleton.vue';
import Textarea from '../ui/Textarea.vue';
import { api } from '../../lib/api';
import { errorMessage } from '../../stores/toast';
import { PROOF_STATUS_META, proofFeedbackError, proofLinkError, proofTime } from '../../lib/proofs';
import type { OrderProof, ProofStatus } from '../../lib/types';

const props = defineProps<{ code: string; customerWa: string }>();

const proofs = ref<OrderProof[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const draft = ref('');
const submitting = ref(false);
const formError = ref<string | null>(null);

const latest = computed(() => proofs.value[0] ?? null);
const history = computed(() => proofs.value.slice(1));

function proofLabel(status: ProofStatus): string {
  return PROOF_STATUS_META[status].label;
}

function linkError(link: string): string | null {
  return proofLinkError(link);
}

async function load() {
  try {
    const result = await api.getOrderProofs(props.code, props.customerWa);
    proofs.value = [...result.proofs].sort((a, b) => Number(b.version) - Number(a.version));
    error.value = null;
  } catch (cause) {
    error.value = errorMessage(cause);
  } finally {
    loading.value = false;
  }
}

onMounted(load);

async function decide(decision: 'approve' | 'revisi') {
  if (!latest.value) return;
  formError.value = null;
  if (decision === 'revisi') {
    const problem = proofFeedbackError(draft.value);
    if (problem) {
      formError.value = problem;
      return;
    }
  }
  submitting.value = true;
  try {
    await api.decideOrderProof(
      props.code,
      latest.value.id,
      decision,
      decision === 'revisi' ? draft.value : '',
      props.customerWa,
    );
    draft.value = '';
    await load();
  } catch (cause) {
    formError.value = errorMessage(cause);
  } finally {
    submitting.value = false;
  }
}
</script>
<template>
  <section class="proof">
    <header class="proof-head">
      <h2 class="proof-title">Proof desain</h2>
      <Badge v-if="latest" :tone="latest.status === 'disetujui' ? 'success' : latest.status === 'revisi' ? 'warning' : 'accent'" size="sm">
        {{ proofLabel(latest.status) }}
      </Badge>
    </header>

    <div v-if="loading" class="proof-loading">
      <Skeleton :height="58" />
    </div>

    <p v-else-if="error" class="proof-error" role="alert">{{ error }}</p>

    <EmptyState
      v-else-if="!latest"
      title="Belum ada proof"
      description="Studio akan mengirim pratinjau desain di sini sebelum produksi dimulai."
    />

    <template v-else>
      <article class="proof-card">
        <div class="proof-card-head">
          <span class="proof-version">Versi {{ latest.version }}</span>
          <span class="proof-time">{{ proofTime(latest.created_at) }}</span>
        </div>

        <p v-if="latest.note" class="proof-note">{{ latest.note }}</p>

        <p v-if="linkError(latest.file_link)" class="proof-error">Berkas proof tidak dapat dibuka: {{ linkError(latest.file_link) }}</p>
        <a v-else :href="latest.file_link" target="_blank" rel="noopener noreferrer" class="proof-link">
          <ExternalLink width="13" height="13" />
          Buka berkas proof
        </a>

        <div v-if="latest.status !== 'menunggu'" class="proof-decision">
          <p class="proof-decision-label">Keputusan Anda</p>
          <p class="proof-decision-body">{{ latest.feedback || 'Tanpa catatan.' }}</p>
          <p class="proof-time">{{ proofTime(latest.decided_at) }}</p>
        </div>

        <div v-else class="proof-actions">
          <Textarea v-model="draft" :rows="3" placeholder="Bila minta revisi, tulis detail perubahannya agar tidak bolak-balik..." />
          <p v-if="formError" class="proof-error" role="alert">{{ formError }}</p>
          <div class="proof-buttons">
            <Button variant="primary" size="sm" :icon-left="Check" :loading="submitting" @click="decide('approve')">Setujui proof</Button>
            <Button variant="secondary" size="sm" :icon-left="RotateCcw" :loading="submitting" @click="decide('revisi')">Minta revisi</Button>
          </div>
          <p class="proof-hint">
            Persetujuan berarti desain ini dipakai untuk produksi. Pastikan ukuran, warna, dan teks sudah benar.
          </p>
        </div>
      </article>

      <details v-if="history.length" class="proof-history">
        <summary>Riwayat versi ({{ history.length }})</summary>
        <ul>
          <li v-for="proof in history" :key="proof.id">
            <span class="proof-version">Versi {{ proof.version }}</span>
            <Badge :tone="proof.status === 'disetujui' ? 'success' : 'warning'" size="sm">{{ proofLabel(proof.status) }}</Badge>
            <span class="proof-time">{{ proofTime(proof.decided_at ?? proof.created_at) }}</span>
          </li>
        </ul>
      </details>
    </template>
  </section>
</template>

<style scoped>
.proof {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  padding: 0.875rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
}

.proof-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.proof-title {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
}

.proof-error {
  font-size: 0.6875rem;
  color: var(--danger);
}

.proof-loading {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.proof-card {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-subtle);
}

.proof-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.proof-version {
  font-family: var(--font-mono);
  font-size: 0.625rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-secondary);
}

.proof-time {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  color: var(--text-muted);
}

.proof-note {
  font-size: 0.75rem;
  line-height: 1.55;
  color: var(--text-secondary);
  white-space: pre-wrap;
}

.proof-link {
  display: inline-flex;
  align-items: center;
  gap: 0.3125rem;
  height: 30px;
  padding-inline: 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--bg);
  font-size: 0.6875rem;
  color: var(--text-primary);
  text-decoration: none;
  align-self: flex-start;
}

.proof-decision {
  display: flex;
  flex-direction: column;
  gap: 0.0625rem;
}

.proof-decision-label {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.proof-decision-body {
  font-size: 0.75rem;
  line-height: 1.55;
  color: var(--text-primary);
  white-space: pre-wrap;
}

.proof-actions {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.proof-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3125rem;
}

.proof-hint {
  font-size: 0.625rem;
  line-height: 1.5;
  color: var(--text-muted);
}

.proof-history {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.proof-history summary {
  cursor: pointer;
}

.proof-history ul {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.1875rem;
  margin-top: 0.375rem;
}

.proof-history li {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}
</style>
