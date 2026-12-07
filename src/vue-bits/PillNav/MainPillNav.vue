<script lang="ts">
/**
 * Header navigasi pulau (Vue Bits PillNav).
 *
 * PillNav hanya mengurus gerak dan tampilan; pemilihan rute tetap milik router
 * kita lewat `linkComponent` (RouterLink), sehingga tautan tetap bisa dibuka di
 * tab baru, dan tombol kembali browser tetap bekerja.
 */
import type { PillNavItem } from './types';
import type { Component } from 'vue';
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import PillNav from './PillNav.vue';
import MainNavLink from '../../shell/MainNavLink.vue';
import NavBrand from '../../shell/NavBrand.vue';

const props = withDefaults(
  defineProps<{
    /** Subset rute yang tampil; item lain tetap bisa dicapai lewat footer & palet. */
    items: { label: string; href: string }[];
    activeHref: string;
    theme?: 'light' | 'dark';
  }>(),
  { theme: 'light' },
);

/**
 * PillNav mengetik `linkComponent` sebagai string|Component; `<script setup>`
 * diekspor sebagai komponen bertipe longgar, jadi cast ini menjembatani keduanya.
 */
const linkComponent = MainNavLink as unknown as string;

const navItems = computed<PillNavItem[]>(() => props.items.map((item) => ({ label: item.label, href: item.href })));

/** PillNav menutup dirinya sendiri di lebar sempit; simpan statusnya untuk gaya header. */
const compact = ref(false);

function readViewport(): void {
  compact.value = window.innerWidth < 760;
}

onMounted(() => {
  readViewport();
  window.addEventListener('resize', readViewport);
});

onBeforeUnmount(() => window.removeEventListener('resize', readViewport));
</script>

<template>
  <PillNav
    :items="navItems"
    :active-href="activeHref"
    :logo="NavBrand"
    logo-href="/"
    logo-alt="in.torma — beranda"
    :theme="theme"
    layout="split"
    size="md"
    surface="none"
    item-style="pill"
    hover-effect="glide"
    indicator="pill"
    :bounce="0.18"
    :stretch="compact ? 0.12 : 0.26"
    :link-component="linkComponent"
    :aria-label="'Navigasi utama'"
    class="main-pill-nav"
  />
</template>