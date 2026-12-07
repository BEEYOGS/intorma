<script setup lang="ts">
/**
 * Lencana status. Keadaan pesanan/inventaris dipetakan ke sedikit nada agar
 * warna tetap bermakna: netral (menunggu), aktif (dikerjakan), bahaya
 * (revisi/batal), sukses (selesai/lunas), peringatan, dan aksen (info sistem).
 */
export type BadgeTone = 'neutral' | 'active' | 'danger' | 'success' | 'accent' | 'warning';

withDefaults(
  defineProps<{
    tone?: BadgeTone;
    /** Tampilkan titik warna di depan label untuk status. */
    dot?: boolean;
    size?: 'sm' | 'md';
  }>(),
  { tone: 'neutral', size: 'md' },
);
</script>

<template>
  <span class="badge" :class="[`tone-${tone}`, `size-${size}`]">
    <span v-if="dot" class="badge-dot" aria-hidden="true" />
    <slot />
  </span>
</template>

<style scoped>
.badge {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  border-radius: 9999px;
  border: 1px solid transparent;
  font-family: var(--font-sans);
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1;
  letter-spacing: -0.005em;
  white-space: nowrap;
}

.size-md {
  height: 24px;
  padding-inline: 0.55rem;
}

.size-sm {
  height: 20px;
  padding-inline: 0.45rem;
  font-size: 0.6875rem;
}

.badge-dot {
  width: 5px;
  height: 5px;
  border-radius: 9999px;
  background: currentColor;
}

.tone-neutral {
  background: var(--bg-subtle);
  border-color: var(--border);
  color: var(--text-secondary);
}

.tone-active {
  background: color-mix(in oklab, var(--accent) 10%, transparent);
  border-color: color-mix(in oklab, var(--accent) 30%, transparent);
  color: var(--accent);
}

.tone-accent {
  background: var(--accent-soft);
  border-color: color-mix(in oklab, var(--accent) 26%, transparent);
  color: var(--accent);
}

.tone-success {
  background: color-mix(in oklab, var(--success) 12%, transparent);
  border-color: color-mix(in oklab, var(--success) 30%, transparent);
  color: color-mix(in oklab, var(--success) 82%, var(--text-primary));
}

.tone-danger {
  background: color-mix(in oklab, var(--danger) 10%, transparent);
  border-color: color-mix(in oklab, var(--danger) 28%, transparent);
  color: var(--danger);
}

.tone-warning {
  background: color-mix(in oklab, var(--warning) 14%, transparent);
  border-color: color-mix(in oklab, var(--warning) 32%, transparent);
  color: color-mix(in oklab, var(--warning) 70%, var(--text-primary));
}
</style>
