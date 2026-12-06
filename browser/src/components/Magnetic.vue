<script setup>
import { ref } from 'vue';

const props = defineProps({
  strength: { type: Number, default: 0.28 },
  max: { type: Number, default: 10 }
});

const host = ref(null);

function onMove(event) {
  const element = host.value;
  if (!element || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const rect = element.getBoundingClientRect();
  const dx = (event.clientX - (rect.left + rect.width / 2)) * props.strength;
  const dy = (event.clientY - (rect.top + rect.height / 2)) * props.strength;
  element.style.transform = 'translate3d(' + Math.max(-props.max, Math.min(props.max, dx)) + 'px,' + Math.max(-props.max, Math.min(props.max, dy)) + 'px,0)';
}

function reset() {
  if (host.value) host.value.style.transform = '';
}
</script>

<template>
  <div ref="host" class="magnetic" @pointermove="onMove" @pointerleave="reset">
    <slot />
  </div>
</template>


<style scoped>
.magnetic {
  display: inline-flex;
  transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}
</style>
