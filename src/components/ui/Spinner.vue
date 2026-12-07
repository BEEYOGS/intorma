<script setup lang="ts">
/** Indikator memuat yang konsisten ukurannya dengan ikon lain. */
withDefaults(defineProps<{ size?: number; label?: string }>(), { size: 16, label: 'Memuat' });
</script>

<template>
  <span class="spinner" role="status" :aria-label="label || undefined">
    <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-opacity="0.22" stroke-width="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
    </svg>
  </span>
</template>

<style scoped>
.spinner {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 0;
}

.spinner svg {
  animation: spin 700ms linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
