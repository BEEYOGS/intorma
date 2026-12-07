<script setup lang="ts">
/**
 * Tautan di dalam navigasi utama.
 *
 * PillNav meneruskan `href` dan kelasnya sendiri; komponen ini hanya
 * menjamin navigasi tetap lewat router sehingga halaman tidak dimuat ulang,
 * sementara ctrl/cmd+klik tetap membuka tab baru lewat AppLink.
 */
import AppLink from './AppLink.vue';

withDefaults(defineProps<{ href?: string; class?: string; ariaLabel?: string }>(), { href: '/' });
</script>

<template>
  <AppLink :to="href" :class="class" :aria-label="ariaLabel">
    <slot />
  </AppLink>
</template>
