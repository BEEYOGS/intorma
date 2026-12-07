<script setup lang="ts">
import { computed } from 'vue';
import { usePreferences } from '../../lib/preferences';

const props = withDefaults(
  defineProps<{ size?: number; variant?: 'auto' | 'on-dark' }>(),
  { size: 20, variant: 'auto' },
);

const { isDark } = usePreferences();
const src = computed(() =>
  props.variant === 'on-dark' || isDark.value ? '/int.svg' : '/int-dark.svg',
);
</script>

<template>
  <img
    :src="src"
    alt="in.torma"
    :style="{ height: `${size}px` }"
    class="brand"
    draggable="false"
  />
</template>

<style scoped>
.brand {
  display: block;
  width: auto;
  max-width: 100%;
  object-fit: contain;
  user-select: none;
}
</style>
