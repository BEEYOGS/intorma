<script setup>
import { ref } from 'vue';

const props = defineProps({
  as: { type: String, default: 'div' },
  radius: { type: Number, default: 220 },
  tone: { type: String, default: 'soft' }
});

const host = ref(null);

function onMove(event) {
  const element = host.value;
  if (!element) return;
  const rect = element.getBoundingClientRect();
  element.style.setProperty('--mx', (event.clientX - rect.left) + 'px');
  element.style.setProperty('--my', (event.clientY - rect.top) + 'px');
  element.classList.add('is-lit');
}

function onLeave() {
  host.value?.classList.remove('is-lit');
}

defineExpose({ el: host });
</script>

<template>
  <component
    :is="as"
    ref="host"
    class="spotlight-card"
    :class="'tone-' + tone"
    :style="{ '--spot-radius': radius + 'px' }"
    @pointermove="onMove"
    @pointerleave="onLeave"
  >
    <span class="spot" aria-hidden="true"></span>
    <div class="spot-content"><slot /></div>
  </component>
</template>


<style scoped>
.spotlight-card {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
}
.spot {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  transition: opacity 220ms ease;
  background: radial-gradient(
    var(--spot-radius) circle at var(--mx, 50%) var(--my, 50%),
    var(--spot-color),
    transparent 72%
  );
  z-index: 0;
}
.spotlight-card.is-lit .spot { opacity: 1; }
.tone-soft { --spot-color: rgba(255, 255, 255, 0.075); }
.tone-line { --spot-color: rgba(255, 255, 255, 0.04); }
.spot-content { position: relative; z-index: 1; }
</style>
