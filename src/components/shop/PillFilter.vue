<script setup lang="ts">
/**
 * Deretan pil filter (kategori katalog, status pesanan). Dipakai berulang di
 * toko dan konsol supaya bentuk kontrol penyaring selalu sama.
 */
import { computed } from 'vue';

export interface PillFilterOption {
  value: string;
  label: string;
  count?: number;
}

const props = defineProps<{ options: PillFilterOption[]; ariaLabel?: string }>();
const model = defineModel<string>({ required: true });

const pills = computed(() => props.options);
</script>

<template>
  <div class="pills" role="group" :aria-label="ariaLabel">
    <button
      v-for="option in pills"
      :key="option.value"
      type="button"
      class="pill"
      :class="{ active: model === option.value }"
      :aria-pressed="model === option.value"
      @click="model = option.value"
    >
      <span>{{ option.label }}</span>
      <span v-if="option.count !== undefined" class="pill-count">{{ option.count }}</span>
    </button>
  </div>
</template>

<style scoped>
.pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.375rem;
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  height: 32px;
  padding-inline: 0.75rem;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-secondary);
  font-family: var(--font-sans);
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color 150ms ease,
    border-color 150ms ease,
    color 150ms ease;
}

.pill:hover {
  border-color: var(--border-strong);
  color: var(--text-primary);
}

.pill.active {
  background: var(--text-primary);
  border-color: var(--text-primary);
  color: var(--bg);
}

.pill-count {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  opacity: 0.75;
}
</style>
