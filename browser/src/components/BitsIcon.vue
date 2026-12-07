<script setup>
import { computed } from 'vue';
import { ICONS } from '../lib/icons.js';

const props = defineProps({
  name: { type: String, required: true },
  size: { type: Number, default: 18 },
  stroke: { type: Number, default: 1.6 }
});

const path = computed(() => ICONS[props.name] || '');
</script>

<template>
  <svg
    class="bits-icon"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    :stroke-width="stroke"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="path" />
  </svg>
</template>

<style scoped>
.bits-icon { display: block; flex: none; }
</style>
