<script setup lang="ts">
/** Blok abu-abu untuk keadaan memuat; lebar/tinggi diatur pemanggil. */
withDefaults(defineProps<{ height?: number | string; width?: number | string; radius?: string; lines?: number }>(), {
  height: 14,
  width: '100%',
  radius: 'var(--radius-sm)',
  lines: 1,
});
</script>

<template>
  <div class="skeleton-stack" aria-hidden="true">
    <span
      v-for="line in lines"
      :key="line"
      class="skeleton"
      :style="{
        height: typeof height === 'number' ? height + 'px' : height,
        width: lines > 1 && line === lines ? '62%' : typeof width === 'number' ? width + 'px' : width,
        borderRadius: radius,
      }"
    />
  </div>
</template>

<style scoped>
.skeleton-stack {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  width: 100%;
}

.skeleton {
  display: block;
  background: linear-gradient(90deg, var(--surface-hover) 25%, var(--border) 37%, var(--surface-hover) 63%);
  background-size: 400% 100%;
  animation: shimmer 1.4s ease infinite;
}

@keyframes shimmer {
  0% {
    background-position: 100% 50%;
  }
  100% {
    background-position: 0 50%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .skeleton {
    animation: none;
  }
}
</style>
