<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(defineProps<{ rating: number; size?: number }>(), { size: 14 });
const stars = [1, 2, 3, 4, 5];
const label = computed(() => `${props.rating} dari 5 bintang`);
</script>

<template>
  <span class="stars" role="img" :aria-label="label" :style="{ '--star-size': `${size}px` }">
    <svg
      v-for="star in stars"
      :key="star"
      viewBox="0 0 24 24"
      aria-hidden="true"
      :class="['star', { 'is-filled': star <= Math.round(rating) }]"
    >
      <path
        d="M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6-5.9-3.2-5.9 3.2 1.2-6.6L2.5 9.5l6.6-.9z"
        fill="currentColor"
        stroke="currentColor"
        stroke-width="1"
        stroke-linejoin="round"
      />
    </svg>
  </span>
</template>

<style scoped>
.stars { display: inline-flex; align-items: center; gap: 2px; color: var(--warning); }
.star { width: var(--star-size); height: var(--star-size); opacity: 0.28; }
.star.is-filled { opacity: 1; }
</style>
