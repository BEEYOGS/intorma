<script setup lang="ts">
/** Input teks/angka dengan gaya seragam; v-model tetap dua arah murni. */
withDefaults(
  defineProps<{
    id?: string;
    type?: 'text' | 'number' | 'tel' | 'email' | 'url' | 'password' | 'search' | 'date' | 'time';
    placeholder?: string;
    autocomplete?: string;
    disabled?: boolean;
    readonly?: boolean;
    min?: number | string;
    max?: number | string;
    step?: number | string;
    inputmode?: 'text' | 'numeric' | 'decimal' | 'tel' | 'search' | 'url';
    maxlength?: number;
    invalid?: boolean;
    size?: 'md' | 'sm';
  }>(),
  { type: 'text', size: 'md' },
);

const model = defineModel<string | number | null>();
</script>

<template>
  <input
    :id="id"
    v-model="model"
    :type="type"
    :placeholder="placeholder"
    :autocomplete="autocomplete"
    :disabled="disabled"
    :readonly="readonly"
    :min="min"
    :max="max"
    :step="step"
    :inputmode="inputmode"
    :maxlength="maxlength"
    :aria-invalid="invalid || undefined"
    class="input"
    :class="'input-' + size"
  />
</template>

<style scoped>
.input {
  width: 100%;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text-primary);
  font-family: var(--font-sans);
  font-size: 0.875rem;
  line-height: 1.4;
  transition:
    border-color 140ms ease,
    box-shadow 140ms ease,
    background-color 140ms ease;
}

.input-md {
  height: 44px;
  padding-inline: 0.75rem;
}

.input-sm {
  height: 36px;
  padding-inline: 0.625rem;
  font-size: 0.8125rem;
}

.input::placeholder {
  color: var(--text-muted);
}

.input:focus {
  outline: none;
  border-color: var(--text-primary);
  box-shadow: 0 0 0 3px color-mix(in oklab, var(--text-primary) 8%, transparent);
}

.input:disabled {
  background: var(--bg-subtle);
  color: var(--text-muted);
  cursor: not-allowed;
}

.input[aria-invalid='true'] {
  border-color: var(--danger);
}
</style>
