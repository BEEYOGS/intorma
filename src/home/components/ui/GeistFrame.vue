<script setup lang="ts">
withDefaults(defineProps<{ subtle?: boolean }>(), { subtle: false });
</script>

<template>
  <div :class="['geist-frame', { 'is-subtle': subtle }]">
    <span class="cross cross-tl" aria-hidden="true"></span>
    <span class="cross cross-tr" aria-hidden="true"></span>
    <span class="cross cross-bl" aria-hidden="true"></span>
    <span class="cross cross-br" aria-hidden="true"></span>
    <slot />
  </div>
</template>

<style scoped>
.geist-frame {
  position: relative;
  margin: 0 auto;
  width: 100%;
  max-width: 1180px;
  border-left: 1px solid var(--border);
  border-right: 1px solid var(--border);
  background: var(--bg);
}
.geist-frame.is-subtle { background: var(--bg-subtle); }
.cross {
  position: absolute;
  z-index: 10;
  display: none;
  width: 9px;
  height: 9px;
  color: var(--border-strong);
  pointer-events: none;
}
.cross::before, .cross::after { content: ''; position: absolute; background: currentColor; }
.cross::before { inset: 4px 0 auto; height: 1px; }
.cross::after { inset: 0 auto 0 4px; width: 1px; }
.cross-tl { top: -5px; left: -5px; }
.cross-tr { top: -5px; right: -5px; }
.cross-bl { bottom: -5px; left: -5px; }
.cross-br { bottom: -5px; right: -5px; }
@media (min-width: 640px) { .cross { display: block; } }
</style>
