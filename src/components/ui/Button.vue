<script setup lang="ts">
/**
 * Tombol tunggal untuk seluruh aplikasi.
 *
 * Varian: primary (aksi utama), secondary (aksi pendukung), ghost (navigasi),
 * danger (tindakan merusak). Ukuran hanya dua: md (default) dan sm (toolbar).
 */
import { computed } from 'vue';
import Spinner from './Spinner.vue';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link';
type Size = 'md' | 'sm' | 'lg';

const props = withDefaults(
  defineProps<{
    variant?: Variant;
    size?: Size;
    loading?: boolean;
    disabled?: boolean;
    type?: 'button' | 'submit' | 'reset';
    block?: boolean;
    /** Ikon di kiri label; komponen ikon Vue (bukan nama string). */
    iconLeft?: unknown;
    iconRight?: unknown;
    as?: 'button' | 'a';
    href?: string;
    target?: string;
    title?: string;
  }>(),
  { variant: 'secondary', size: 'md', type: 'button', block: false, as: 'button' },
);

const busy = computed(() => Boolean(props.loading));
const inert = computed(() => busy.value || Boolean(props.disabled));
</script>

<template>
  <a
    v-if="as === 'a'"
    :href="href"
    :target="target"
    rel="noopener"
    class="btn"
    :class="[`btn-${variant}`, `btn-${size}`, { 'btn-block': block, 'is-inert': inert }]"
    :title="title"
    @click="inert && $event.preventDefault()"
  >
    <component :is="iconLeft" v-if="iconLeft" class="btn-icon" aria-hidden="true" />
    <slot />
    <component :is="iconRight" v-if="iconRight && !busy" class="btn-icon" aria-hidden="true" />
  </a>
  <button
    v-else
    :type="type"
    class="btn"
    :class="[`btn-${variant}`, `btn-${size}`, { 'btn-block': block, 'is-inert': inert }]"
    :disabled="inert"
    :aria-busy="busy || undefined"
    :title="title"
  >
    <Spinner v-if="busy" class="btn-icon" label="" />
    <component :is="iconLeft" v-else-if="iconLeft" class="btn-icon" aria-hidden="true" />
    <slot />
    <component :is="iconRight" v-if="iconRight && !busy" class="btn-icon" aria-hidden="true" />
  </button>
</template>

<style scoped>
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  border-radius: 9999px;
  border: 1px solid transparent;
  font-family: var(--font-sans);
  font-weight: 500;
  font-size: 0.875rem;
  line-height: 1;
  letter-spacing: -0.01em;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  transition:
    background-color 160ms ease,
    border-color 160ms ease,
    color 160ms ease,
    transform 160ms ease,
    box-shadow 160ms ease;
}

.btn:active:not(.is-inert) {
  transform: scale(0.985);
}

.btn-md {
  height: 42px;
  padding-inline: 1.1rem;
}

.btn-sm {
  height: 32px;
  padding-inline: 0.75rem;
  font-size: 0.8125rem;
  gap: 0.375rem;
}

.btn-lg {
  height: 50px;
  padding-inline: 1.5rem;
  font-size: 0.9375rem;
}

.btn-block {
  width: 100%;
}

.btn-icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}

.btn-primary {
  background: var(--text-primary);
  border-color: var(--text-primary);
  color: var(--bg);
}

.btn-primary:hover:not(.is-inert) {
  background: color-mix(in oklab, var(--text-primary) 88%, var(--bg));
}

.btn-secondary {
  background: var(--surface);
  border-color: var(--border-strong);
  color: var(--text-primary);
}

.btn-secondary:hover:not(.is-inert) {
  background: var(--surface-hover);
  border-color: var(--text-secondary);
}

.btn-ghost {
  background: transparent;
  border-color: transparent;
  color: var(--text-secondary);
}

.btn-ghost:hover:not(.is-inert) {
  color: var(--text-primary);
  background: var(--surface-hover);
}

.btn-danger {
  background: transparent;
  border-color: color-mix(in oklab, var(--danger) 40%, transparent);
  color: var(--danger);
}

.btn-danger:hover:not(.is-inert) {
  background: color-mix(in oklab, var(--danger) 10%, transparent);
  border-color: var(--danger);
}

.btn-link {
  background: transparent;
  border-color: transparent;
  color: var(--text-primary);
  text-decoration: underline;
  text-underline-offset: 3px;
  text-decoration-color: var(--border-strong);
  padding-inline: 0;
  height: auto;
}

.btn-link:hover:not(.is-inert) {
  text-decoration-color: var(--text-primary);
}

.is-inert {
  opacity: 0.55;
  cursor: not-allowed;
  pointer-events: none;
}
</style>
