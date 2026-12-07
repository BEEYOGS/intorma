<script setup lang="ts">
/**
 * Peta status pesanan untuk pelanggan.
 *
 * Menampilkan lima langkah baku (menunggu → dikerjakan → revisi → selesai,
 * atau batal) dengan dua penanda: langkah sekarang dan tenggat. Tahap produksi
 * ditampilkan terpisah agar pelanggan tahu bagian mana yang sedang berjalan
 * tanpa membuka percakapan.
 */
import { computed } from 'vue';
import { Ban, Check, Clock, Hammer, RotateCcw } from '@lucide/vue';
import { productionProgress } from '../../lib/production';
import { deadlineBadgeInfo, tanggal, tanggalJam } from '../../lib/format';
import type { Order, OrderStatus } from '../../lib/types';

const props = defineProps<{
  order: Order;
  /** Tampilkan checklist produksi bila server membagikannya. */
  showTasks?: boolean;
}>();

const STEPS: Array<{ status: OrderStatus; label: string; hint: string }> = [
  { status: 'menunggu', label: 'Diterima', hint: 'Brief sedang kami tinjau dan jadwal disiapkan.' },
  { status: 'dikerjakan', label: 'Dikerjakan', hint: 'Desain atau produksi sedang berjalan.' },
  { status: 'revisi', label: 'Revisi', hint: 'Ada masukan yang sedang kami kerjakan.' },
  { status: 'selesai', label: 'Selesai', hint: 'Pesanan siap diserahkan.' },
];

const cancelled = computed(() => props.order.status === 'batal');

const activeIndex = computed(() => {
  if (cancelled.value) return -1;
  const index = STEPS.findIndex((step) => step.status === props.order.status);
  return index === -1 ? 0 : index;
});

const progress = computed(() => productionProgress(props.order.production_tasks));
const tasks = computed(() => props.order.production_tasks ?? []);

const deadline = computed(() => deadlineBadgeInfo(props.order.deadline_at, props.order.status));

function iconFor(status: OrderStatus) {
  if (status === 'menunggu') return Clock;
  if (status === 'dikerjakan') return Hammer;
  if (status === 'revisi') return RotateCcw;
  return Check;
}
</script>

<template>
  <section class="track" aria-label="Peta status pesanan">
    <ol v-if="!cancelled" class="steps">
      <li
        v-for="(step, index) in STEPS"
        :key="step.status"
        class="step"
        :class="{ done: index < activeIndex, current: index === activeIndex }"
      >
        <span class="step-dot">
          <component :is="iconFor(step.status)" width="12" height="12" />
        </span>
        <span class="step-label">{{ step.label }}</span>
        <span v-if="index === activeIndex" class="step-hint">{{ step.hint }}</span>
      </li>
    </ol>

    <div v-else class="cancelled">
      <Ban width="14" height="14" />
      <div>
        <p class="cancelled-label">Pesanan dibatalkan</p>
        <p class="cancelled-hint">
          {{ order.cancel_reason ? 'Alasan: ' + order.cancel_reason : 'Hubungi studio bila pembatalan ini tidak Anda harapkan.' }}
        </p>
      </div>
    </div>

    <div v-if="!cancelled" class="meta">
      <span v-if="order.deadline_at" class="meta-item">
        Tenggat <b>{{ tanggal(order.deadline_at) }}</b>
        <span v-if="deadline" class="meta-badge" :class="deadline.tone">{{ deadline.label }}</span>
      </span>
      <span v-else class="meta-item">Tenggat dikonfirmasi setelah brief ditinjau.</span>
      <span class="meta-item">Terakhir diperbarui {{ tanggalJam(order.updated_at) }}</span>
    </div>

    <div v-if="showTasks && tasks.length" class="tasks">
      <div class="tasks-head">
        <span class="tasks-title">Progres produksi</span>
        <span class="tasks-count">{{ progress.done }}/{{ progress.total }}</span>
      </div>
      <div class="tasks-bar"><span :style="{ width: progress.percent + '%' }" /></div>
      <ul class="tasks-list">
        <li v-for="task in tasks" :key="task.id" class="task" :class="{ done: task.done }">
          <span class="task-mark">
            <Check v-if="task.done" width="10" height="10" />
          </span>
          <span class="task-label">{{ task.label }}</span>
          <span v-if="task.done && task.done_at" class="task-date">{{ tanggalJam(task.done_at) }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.track {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.875rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
}

.steps {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.375rem;
}

.step {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  padding: 0.5rem 0.25rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-subtle);
  text-align: center;
}

.step.done {
  border-color: color-mix(in oklab, var(--success) 30%, var(--border));
  background: color-mix(in oklab, var(--success) 6%, var(--bg));
}

.step.current {
  border-color: color-mix(in oklab, var(--accent) 45%, var(--border));
  background: color-mix(in oklab, var(--accent) 7%, var(--bg));
}

.step-dot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 9999px;
  background: var(--surface);
  color: var(--text-muted);
}

.step.done .step-dot {
  background: color-mix(in oklab, var(--success) 14%, transparent);
  color: color-mix(in oklab, var(--success) 82%, var(--text-primary));
}

.step.current .step-dot {
  background: var(--accent);
  color: #fff;
}

.step-label {
  font-size: 0.6875rem;
  font-weight: 500;
  color: var(--text-secondary);
}

.step.current .step-label {
  color: var(--text-primary);
}

.step-hint {
  font-size: 0.5625rem;
  line-height: 1.4;
  color: var(--text-muted);
}

.cancelled {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px solid color-mix(in oklab, var(--danger) 32%, transparent);
  background: color-mix(in oklab, var(--danger) 7%, transparent);
  color: var(--danger);
}

.cancelled-label {
  font-size: 0.75rem;
  font-weight: 500;
}

.cancelled-hint {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.meta-item b {
  color: var(--text-primary);
  font-weight: 500;
}

.meta-badge {
  margin-left: 0.25rem;
  padding: 0.0625rem 0.3125rem;
  border-radius: 9999px;
  font-size: 0.5625rem;
}

.meta-badge.overdue {
  background: color-mix(in oklab, var(--danger) 12%, transparent);
  color: var(--danger);
}

.meta-badge.soon {
  background: color-mix(in oklab, var(--warning) 14%, transparent);
  color: color-mix(in oklab, var(--warning) 78%, var(--text-primary));
}

.meta-badge.ok {
  background: var(--surface);
  color: var(--text-muted);
}

.tasks {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.tasks-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.tasks-title {
  font-weight: 500;
  color: var(--text-secondary);
}

.tasks-count {
  font-family: var(--font-mono);
}

.tasks-bar {
  height: 4px;
  border-radius: 9999px;
  background: var(--surface);
  overflow: hidden;
}

.tasks-bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--accent);
  transition: width 300ms var(--motion-ease);
}

.tasks-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.task {
  display: grid;
  grid-template-columns: 14px minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.task-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 13px;
  height: 13px;
  border-radius: 9999px;
  border: 1px solid var(--border-strong);
}

.task.done .task-mark {
  border-color: transparent;
  background: color-mix(in oklab, var(--success) 80%, transparent);
  color: #fff;
}

.task.done .task-label {
  color: var(--text-secondary);
}

.task-date {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
}

@media (max-width: 620px) {
  .steps {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .step-hint {
    display: none;
  }
}
</style>