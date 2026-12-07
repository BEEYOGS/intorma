<script setup lang="ts">
/** Bintang penilaian 1-5, bisa dibaca atau diklik (mode input). */
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{ value: number; interactive?: boolean; size?: number; showValue?: boolean }>(),
  { interactive: false, size: 14, showValue: false },
);
const emit = defineEmits<{ change: [value: number] }>();

const filled = computed(() => Array.from({ length: 5 }, (_, index) => index < Math.round(props.value)));
</script>

<template>
  <div class="stars" :aria-label="`${value} dari 5 bintang`" role="img">
    <button
      v-for="(isFilled, index) in filled"
      :key="index"
      type="button"
      class="star"
      :class="{ filled: isFilled, interactive }"
      :disabled="!interactive"
      :aria-label="interactive ? `Beri ${index + 1} bintang` : undefined"
      @click="interactive && emit('change', index + 1)"
    >
      <svg :width="size" :height="size" viewBox="0 0 24 24" :fill="isFilled ? 'currentColor' : 'none'" aria-hidden="true">
        <path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.4-5.8-3-5.8 3 1.1-6.4-4.7-4.6 6.5-.9z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" />
      </svg>
    </button>
    <span v-if="showValue" class="star-value">{{ value.toFixed(1) }}</span>
  </div>
</template>

<style scoped>
.stars {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  color: var(--warning);
}

.star {
  display: inline-flex;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--border-strong);
  cursor: default;
  line-height: 0;
}

.star.filled {
  color: var(--warning);
}

.star.interactive {
  cursor: pointer;
  transition: transform 120ms ease;
}

.star.interactive:hover {
  transform: scale(1.15);
}

.star:disabled {
  opacity: 1;
}

.star-value {
  margin-left: 0.375rem;
  font-family: var(--font-mono);
  font-size: 0.75rem;
  color: var(--text-secondary);
}
</style>
