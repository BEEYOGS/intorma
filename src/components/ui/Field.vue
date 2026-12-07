<script setup lang="ts">
/**
 * Bungkus satu kontrol formulir: label, petunjuk, dan galat.
 *
 * Semua input memakai komponen ini supaya jarak, tipografi, dan perilaku galat
 * seragam. Slot menerima `id` untuk dihubungkan ke kontrol di dalamnya.
 */
import { computed, useId } from 'vue';

withDefaults(
  defineProps<{
    label?: string;
    hint?: string;
    error?: string;
    required?: boolean;
    /** Teks kecil di kanan label, mis. "opsional". */
    aside?: string;
  }>(),
  {},
);

const uid = useId();
const controlId = computed(() => 'field-' + uid);
</script>

<template>
  <div class="field" :class="{ 'has-error': Boolean(error) }">
    <div v-if="label || aside" class="field-head">
      <label class="field-label" :for="controlId">
        {{ label }}
        <span v-if="required" class="field-required" aria-hidden="true">*</span>
      </label>
      <span v-if="aside" class="field-aside">{{ aside }}</span>
    </div>
    <slot :id="controlId" />
    <p v-if="error" class="field-error" role="alert">{{ error }}</p>
    <p v-else-if="hint" class="field-hint">{{ hint }}</p>
  </div>
</template>

<style scoped>
.field {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.field-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
}

.field-label {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
  letter-spacing: -0.005em;
}

.field-required {
  color: var(--danger);
  margin-left: 0.125rem;
}

.field-aside {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.field-hint {
  font-size: 0.75rem;
  line-height: 1.45;
  color: var(--text-muted);
}

.field-error {
  font-size: 0.75rem;
  line-height: 1.45;
  color: var(--danger);
}

.has-error :deep(input),
.has-error :deep(textarea),
.has-error :deep(select) {
  border-color: var(--danger) !important;
}
</style>
