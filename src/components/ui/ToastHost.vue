<script setup lang="ts">
/** Menampilkan satu notifikasi aktif di pojok atas-layar. */
import { computed } from 'vue';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from '@lucide/vue';
import { activeToast, dismissToast } from '../../stores/toast';

const icons = { success: CircleCheck, error: CircleAlert, warning: TriangleAlert, info: Info };
const tone = computed(() => activeToast.value?.tone ?? 'info');
</script>

<template>
  <div class="toast-host no-print" aria-live="polite">
    <Transition name="toast">
      <div v-if="activeToast" :key="activeToast.id" class="toast" :class="'tone-' + tone" role="status">
        <component :is="icons[tone]" class="toast-icon" />
        <div class="toast-copy">
          <p class="toast-title">{{ activeToast.title }}</p>
          <p v-if="activeToast.detail" class="toast-detail">{{ activeToast.detail }}</p>
        </div>
        <button type="button" class="toast-close" aria-label="Tutup notifikasi" @click="dismissToast()">
          <X width="13" height="13" />
        </button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.toast-host {
  position: fixed;
  top: 0.875rem;
  left: 50%;
  transform: translateX(-50%);
  z-index: 200;
  display: flex;
  justify-content: center;
  width: min(100% - 1.5rem, 420px);
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: flex-start;
  gap: 0.625rem;
  width: 100%;
  padding: 0.75rem 0.875rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-strong);
  background: var(--bg);
  box-shadow: var(--shadow-pop);
  pointer-events: auto;
}

.toast-icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  margin-top: 1px;
}

.tone-success .toast-icon {
  color: var(--success);
}

.tone-error .toast-icon {
  color: var(--danger);
}

.tone-warning .toast-icon {
  color: var(--warning);
}

.tone-info .toast-icon {
  color: var(--accent);
}

.toast-copy {
  flex: 1;
  min-width: 0;
}

.toast-title {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
  letter-spacing: -0.005em;
}

.toast-detail {
  margin-top: 0.125rem;
  font-size: 0.75rem;
  line-height: 1.45;
  color: var(--text-secondary);
  word-break: break-word;
}

.toast-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  border-radius: 9999px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}

.toast-close:hover {
  background: var(--surface-hover);
  color: var(--text-primary);
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 200ms ease, transform 260ms var(--motion-ease);
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.98);
}
</style>
