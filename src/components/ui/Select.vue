<script setup lang="ts">
/**
 * Select tunggal dengan panah kustom.
 * Opsi berupa { value, label } supaya pemetaan label bisa ikut berubah.
 */
export interface SelectOption {
  value: string;
  label: string;
}

withDefaults(defineProps<{ id?: string; options: SelectOption[]; placeholder?: string; disabled?: boolean; size?: 'md' | 'sm' }>(), {
  size: 'md',
});
const model = defineModel<string>();
</script>

<template>
  <div class="select-wrap">
    <select :id="id" v-model="model" :disabled="disabled" class="select" :class="'select-' + size">
      <option v-if="placeholder" value="">{{ placeholder }}</option>
      <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
    </select>
    <svg class="select-caret" width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </div>
</template>

<style scoped>
.select-wrap {
  position: relative;
  display: flex;
  width: 100%;
}

.select {
  width: 100%;
  appearance: none;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text-primary);
  font-family: var(--font-sans);
  font-size: 0.875rem;
  padding-inline: 0.75rem 2rem;
  cursor: pointer;
  transition: border-color 140ms ease, box-shadow 140ms ease;
}

.select-md {
  height: 44px;
}

.select-sm {
  height: 36px;
  font-size: 0.8125rem;
}

.select:focus {
  outline: none;
  border-color: var(--text-primary);
  box-shadow: 0 0 0 3px color-mix(in oklab, var(--text-primary) 8%, transparent);
}

.select:disabled {
  background: var(--bg-subtle);
  color: var(--text-muted);
  cursor: not-allowed;
}

.select-caret {
  position: absolute;
  right: 0.75rem;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-muted);
  pointer-events: none;
}
</style>
