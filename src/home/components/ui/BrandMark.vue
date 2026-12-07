<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 18 });
</script>

<template>
  <span class="brand" :style="{ fontSize: `${size}px` }">
    <span class="brand-dot" aria-hidden="true"></span>
    <span>in<span class="brand-accent">.</span>torma</span>
  </span>
</template>

<style scoped>
.brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-family: var(--font-mono);
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--text-primary);
}
.brand-dot {
  width: 7px;
  height: 7px;
  border-radius: 2px;
  background: var(--accent);
}
.brand-accent { color: var(--accent); }
</style>
