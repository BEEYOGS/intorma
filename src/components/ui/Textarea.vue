<script setup lang="ts">
/** Area teks serbaguna; tinggi menyesuaikan prop `rows`. */
withDefaults(
  defineProps<{
    id?: string;
    rows?: number;
    placeholder?: string;
    maxlength?: number;
    disabled?: boolean;
    invalid?: boolean;
  }>(),
  { rows: 4 },
);
const model = defineModel<string>();
</script>

<template>
  <textarea
    :id="id"
    v-model="model"
    :rows="rows"
    :placeholder="placeholder"
    :maxlength="maxlength"
    :disabled="disabled"
    :aria-invalid="invalid || undefined"
    class="textarea"
  />
</template>

<style scoped>
.textarea {
  width: 100%;
  resize: vertical;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text-primary);
  font-family: var(--font-sans);
  font-size: 0.875rem;
  line-height: 1.55;
  padding: 0.625rem 0.75rem;
  transition:
    border-color 140ms ease,
    box-shadow 140ms ease;
}

.textarea::placeholder {
  color: var(--text-muted);
}

.textarea:focus {
  outline: none;
  border-color: var(--text-primary);
  box-shadow: 0 0 0 3px color-mix(in oklab, var(--text-primary) 8%, transparent);
}

.textarea:disabled {
  background: var(--bg-subtle);
  color: var(--text-muted);
}

.textarea[aria-invalid='true'] {
  border-color: var(--danger);
}
</style>
