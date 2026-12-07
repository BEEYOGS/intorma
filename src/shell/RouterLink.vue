<script lang="ts">
/**
 * Jembatan untuk komponen pihak ketiga (mis. PillNav) yang meneruskan `href`
 * ke komponen tautan kustom.
 *
 * Tipe publiknya sengaja longgar (`Component<any>` di PillNav) tetapi nilai
 * runtime-nya tetap AppLink, jadi navigasi internal, ctrl+klik, dan tombol
 * kembali browser berjalan seperti tautan biasa.
 */
import type { Component } from 'vue';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RouterLinkComponent = Component<any>;
</script>

<script setup lang="ts">
import AppLink from './AppLink.vue';

const props = defineProps<{ href?: string; class?: string }>();
void props;
</script>

<template>
  <AppLink :to="href || '/'" :class="class">
    <slot />
  </AppLink>
</template>
