<script setup lang="ts">
/**
 * Tab horizontal (mis. filter status pesanan). Navigasi keyboard memakai
 * panah kiri/kanan sesuai pola tab WAI-ARIA.
 */
import { nextTick, ref, watch } from 'vue';

export interface TabItem {
  value: string;
  label: string;
  /** Angka/tanda kecil di kanan label. */
  badge?: string | number;
}

const props = defineProps<{ tabs: TabItem[]; stretch?: boolean }>();
const model = defineModel<string>({ required: true });
const buttons = ref<HTMLButtonElement[]>([]);

function onKeydown(event: KeyboardEvent, index: number) {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
  event.preventDefault();
  const delta = event.key === 'ArrowRight' ? 1 : -1;
  const next = (index + delta + props.tabs.length) % props.tabs.length;
  model.value = props.tabs[next].value;
  void nextTick(() => buttons.value[next]?.focus());
}
</script>

<template>
  <div class="tabs" :class="{ stretch }" role="tablist">
    <button
      v-for="(tab, index) in tabs"
      :key="tab.value"
      ref="buttons"
      type="button"
      role="tab"
      :aria-selected="model === tab.value"
      class="tab"
      :class="{ active: model === tab.value }"
      @click="model = tab.value"
      @keydown="onKeydown($event, index)"
    >
      <span>{{ tab.label }}</span>
      <span v-if="tab.badge !== undefined && tab.badge !== ''" class="tab-badge">{{ tab.badge }}</span>
    </button>
  </div>
</template>

<style scoped>
.tabs {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  overflow-x: auto;
  padding-bottom: 1px;
}

.stretch .tab {
  flex: 1;
}

.tab {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  height: 34px;
  padding-inline: 0.7rem;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background-color 140ms ease,
    color 140ms ease,
    border-color 140ms ease;
}

.tab:hover {
  color: var(--text-primary);
  background: var(--surface-hover);
}

.tab.active {
  color: var(--text-primary);
  background: var(--bg);
  border-color: var(--border-strong);
}

.tab-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding-inline: 4px;
  border-radius: 9999px;
  background: var(--surface-hover);
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 0.6875rem;
}

.tab.active .tab-badge {
  background: color-mix(in oklab, var(--text-primary) 10%, transparent);
  color: var(--text-primary);
}
</style>
