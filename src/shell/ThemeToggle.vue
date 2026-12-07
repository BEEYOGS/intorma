<script setup lang="ts">
/**
 * Sakelar tema gelap/terang. Ikon memperlihatkan tujuan (bulan = pergi ke
 * gelap), bukan keadaan sekarang, supaya klik pertama terasa jelas.
 */
import { computed } from 'vue';
import { Moon, Sun } from '@lucide/vue';
import { currentTheme, toggleTheme } from '../stores/preferences';

const isDark = computed(() => currentTheme.value === 'dark');
const label = computed(() => (isDark.value ? 'Gunakan tema terang' : 'Gunakan tema gelap'));
</script>

<template>
  <button type="button" class="icon-btn" :aria-label="label" :title="label" @click="toggleTheme()">
    <Sun v-if="isDark" />
    <Moon v-else />
  </button>
</template>

<style scoped>
.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-secondary);
  cursor: pointer;
  transition:
    color 150ms ease,
    border-color 150ms ease,
    background-color 150ms ease;
}

.icon-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
  background: var(--surface-hover);
}

.icon-btn :deep(svg) {
  width: 15px;
  height: 15px;
}
</style>
