<script setup lang="ts">
/**
 * Lencana status pesanan. Satu-satunya tempat pemetaan status -> nada warna,
 * supaya daftar, kanban, nota, dan halaman lacak selalu sepakat.
 */
import { computed } from 'vue';
import { asStatus, STATUS_META } from '../../lib/status';
import type { OrderStatus } from '../../lib/types';
import Badge, { type BadgeTone } from './Badge.vue';

const props = withDefaults(defineProps<{ status: OrderStatus | string; size?: 'sm' | 'md' }>(), { size: 'md' });

const meta = computed(() => STATUS_META[asStatus(props.status)]);
const tone = computed<BadgeTone>(() => {
  switch (meta.value.icon) {
    case 'check':
      return 'success';
    case 'ban':
      return 'danger';
    case 'hammer':
      return 'accent';
    case 'rotate':
      return 'warning';
    default:
      return 'neutral';
  }
});
</script>

<template>
  <Badge :tone="tone" :size="size" dot>{{ meta.label }}</Badge>
</template>
