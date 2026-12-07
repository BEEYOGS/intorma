<script setup lang="ts">
/**
 * Tautan internal yang sadar-router.
 *
 * Perilaku:
 * - klik kiri tanpa modifier di navigasi SPA (tanpa memuat ulang halaman);
 * - Ctrl/Cmd/Shift-klik, klik tengah, dan target eksternal tetap memakai
 *   perilaku peramban demi aksesibilitas dan "buka di tab baru";
 * - tombol Back/Forward tetap menyinkronkan state rute.
 */
import { computed } from 'vue';
import { push } from '../lib/router';

const props = withDefaults(
  defineProps<{
    to: string;
    /** Ganti riwayat alih-alih menambah (mis. setelah login). */
    replace?: boolean;
    /** Nonaktifkan prefetch/tingkah router, pakai <a> biasa. */
    external?: boolean;
    class?: string;
    ariaLabel?: string;
    title?: string;
  }>(),
  { replace: false, external: false },
);

const isExternal = computed(() => props.external || /^(https?:|mailto:|tel:)/i.test(props.to));
const href = computed(() => props.to);

function onClick(event: MouseEvent) {
  if (isExternal.value) return;
  if (event.defaultPrevented) return;
  if (event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  push(props.to, { replace: props.replace });
}
</script>

<template>
  <a
    :href="href"
    :class="class"
    :aria-label="ariaLabel"
    :title="title"
    :aria-current="undefined"
    :target="isExternal ? '_blank' : undefined"
    :rel="isExternal ? 'noopener noreferrer' : undefined"
    @click="onClick"
  >
    <slot />
  </a>
</template>
