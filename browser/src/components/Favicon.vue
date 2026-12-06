<script setup>
import { computed, ref, watch } from 'vue';
import { safeIcon } from '../lib/util.js';

const props = defineProps({
  src: { type: String, default: '' },
  fallback: { type: String, default: '?' },
  size: { type: Number, default: 16 },
  square: { type: Boolean, default: false }
});

const broken = ref(false);
watch(() => props.src, () => { broken.value = false; });

const icon = computed(() => (broken.value ? '' : safeIcon(props.src)));
const letter = computed(() => String(props.fallback || '?').slice(0, 2).toUpperCase());
</script>

<template>
  <span
    class="favicon"
    :class="{ 'is-square': square }"
    :style="{ '--fav-size': size + 'px' }"
  >
    <img v-if="icon" :src="icon" alt="" @error="broken = true">
    <span v-else class="favicon-letter">{{ letter }}</span>
  </span>
</template>

<style scoped>
.favicon {
  width: var(--fav-size);
  height: var(--fav-size);
  border-radius: 5px;
  display: grid;
  place-items: center;
  overflow: hidden;
  flex: none;
  background: var(--tile-bg);
  color: var(--tile-fg);
}
.favicon.is-square { border-radius: 4px; }
.favicon img { width: 100%; height: 100%; object-fit: contain; }
.favicon-letter {
  font-family: var(--mono);
  font-size: calc(var(--fav-size) * 0.55);
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.02em;
}
img + .favicon-letter { display: none; }
</style>
