<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue';

const props = defineProps({
  value: { type: Number, default: 0 },
  duration: { type: Number, default: 900 },
  pad: { type: Number, default: 0 }
});

const shown = ref(props.value);
let raf = 0;
let started = false;

function run(from, to) {
  cancelAnimationFrame(raf);
  if (document.documentElement.dataset.motion === 'calm' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    shown.value = to;
    return;
  }
  const t0 = performance.now();
  const step = (now) => {
    const progress = Math.min(1, (now - t0) / props.duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    shown.value = Math.round(from + (to - from) * eased);
    if (progress < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}

watch(() => props.value, (next, prev) => {
  if (!started) return;
  run(prev, next);
});

onMounted(() => {
  const from = 0;
  shown.value = from;
  started = true;
  setTimeout(() => run(from, props.value), 120);
});

onBeforeUnmount(() => cancelAnimationFrame(raf));
</script>

<template>
  <span class="count-up">{{ String(shown).padStart(pad, '0') }}</span>
</template>


<style scoped>
.count-up { font-variant-numeric: tabular-nums; }
</style>
