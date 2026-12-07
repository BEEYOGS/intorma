<script setup lang="ts">
/**
 * Checklist tahap produksi satu pesanan.
 *
 * Checklist ini yang dilihat pelanggan di halaman lacak, jadi setiap centang
 * langsung dikirim ke server (bukan ditunda sampai "Simpan") — status yang
 * tampil di dua tempat tidak boleh berbeda.
 */
import { computed, ref } from 'vue';
import { Plus, Trash2 } from '@lucide/vue';
import Button from '../../components/ui/Button.vue';
import Input from '../../components/ui/Input.vue';
import Spinner from '../../components/ui/Spinner.vue';
import { api } from '../../lib/api';
import { errorMessage, notify } from '../../stores/toast';
import {
  appendProductionTask,
  productionLabelError,
  productionProgress,
  removeProductionTask,
  toggleProductionTask,
} from '../../lib/production';
import type { Order } from '../../lib/types';

const props = defineProps<{ order: Order }>();
const emit = defineEmits<{ changed: [] }>();

const tasks = computed(() => props.order.production_tasks ?? []);
const progress = computed(() => productionProgress(tasks.value));
const busyId = ref<string | null>(null);
const adding = ref(false);
const newLabel = ref('');
const addError = ref<string | null>(null);

async function persist(next: ReturnType<typeof appendProductionTask>) {
  await api.adminUpdateOrder(props.order.code, { production_tasks: next });
  emit('changed');
}

async function toggle(id: string) {
  busyId.value = id;
  try {
    await persist(toggleProductionTask(tasks.value, id));
  } catch (cause) {
    notify.error('Checklist tidak tersimpan', errorMessage(cause));
  } finally {
    busyId.value = null;
  }
}

async function remove(id: string) {
  busyId.value = id;
  try {
    await persist(removeProductionTask(tasks.value, id));
  } catch (cause) {
    notify.error('Tahap gagal dihapus', errorMessage(cause));
  } finally {
    busyId.value = null;
  }
}

async function add() {
  const problem = productionLabelError(tasks.value, newLabel.value);
  if (problem) {
    addError.value = problem;
    return;
  }
  adding.value = true;
  try {
    await persist(appendProductionTask(tasks.value, newLabel.value));
    newLabel.value = '';
    addError.value = null;
  } catch (cause) {
    addError.value = errorMessage(cause);
  } finally {
    adding.value = false;
  }
}
</script>

<template>
  <div class="checklist">
    <div class="checklist-head">
      <span class="checklist-title">Tahap produksi</span>
      <span class="checklist-progress">{{ progress.done }}/{{ progress.total }}</span>
    </div>

    <div class="progress-track" role="progressbar" :aria-valuenow="progress.percent" aria-valuemin="0" aria-valuemax="100">
      <span class="progress-fill" :style="{ width: progress.percent + '%' }" />
    </div>

    <p v-if="!tasks.length" class="checklist-empty">
      Belum ada tahap. Tambahkan manual, atau buat otomatis dari template layanan.
    </p>

    <ul v-else class="checklist-list">
      <li v-for="task in tasks" :key="task.id" class="task" :class="{ done: task.done }">
        <button
          type="button"
          class="task-toggle"
          :aria-pressed="task.done"
          :disabled="busyId === task.id"
          @click="toggle(task.id)"
        >
          <span class="task-box" aria-hidden="true">{{ task.done ? '✓' : '' }}</span>
          <span class="task-label">{{ task.label }}</span>
        </button>
        <Spinner v-if="busyId === task.id" :size="12" />
        <button
          v-else
          type="button"
          class="task-remove"
          :aria-label="'Hapus tahap ' + task.label"
          @click="remove(task.id)"
        >
          <Trash2 width="12" height="12" />
        </button>
      </li>
    </ul>

    <form class="checklist-add" @submit.prevent="add">
      <Input v-model="newLabel" size="sm" placeholder="Tambah tahap baru…" :invalid="Boolean(addError)" />
      <Button type="submit" size="sm" variant="secondary" :icon-left="Plus" :loading="adding">Tambah</Button>
    </form>
    <p v-if="addError" class="checklist-error" role="alert">{{ addError }}</p>
  </div>
</template>

<style scoped>
.checklist {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-subtle);
}

.checklist-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.75rem;
}

.checklist-title {
  font-weight: 500;
  color: var(--text-primary);
}

.checklist-progress {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.progress-track {
  height: 3px;
  border-radius: 9999px;
  background: var(--border);
  overflow: hidden;
}

.progress-fill {
  display: block;
  height: 100%;
  background: var(--text-primary);
  transition: width 220ms var(--motion-ease);
}

.checklist-empty {
  font-size: 0.75rem;
  color: var(--text-muted);
  line-height: 1.5;
}

.checklist-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.task {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.task-toggle {
  display: flex;
  align-items: center;
  gap: 0.4375rem;
  flex: 1;
  min-width: 0;
  padding: 0.25rem;
  border: none;
  background: transparent;
  text-align: left;
  font-size: 0.75rem;
  color: var(--text-secondary);
  cursor: pointer;
}

.task-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  border-radius: 3px;
  border: 1px solid var(--border-strong);
  font-size: 0.5625rem;
  line-height: 1;
  color: var(--bg);
}

.task.done .task-box {
  background: var(--text-primary);
  border-color: var(--text-primary);
}

.task.done .task-label {
  color: var(--text-muted);
  text-decoration: line-through;
}

.task-remove {
  display: inline-flex;
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  opacity: 0;
  transition: opacity 130ms ease;
}

.task:hover .task-remove {
  opacity: 1;
}

.task-remove:hover {
  color: var(--danger);
}

.checklist-add {
  display: flex;
  gap: 0.25rem;
}

.checklist-error {
  font-size: 0.6875rem;
  color: var(--danger);
}
</style>
