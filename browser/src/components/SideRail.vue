<script setup>
import { shell, settings, activeTab } from '../lib/store.js';
import BitsIcon from './BitsIcon.vue';

const emit = defineEmits(['panel', 'home']);

const items = [
  { id: 'home', icon: 'home', label: 'Beranda' },
  { id: 'bookmarks', icon: 'star', label: 'Bookmark' },
  { id: 'history', icon: 'clock', label: 'Riwayat' },
  { id: 'downloads', icon: 'download', label: 'Unduhan' }
];

function act(id) {
  if (id === 'home') emit('home');
  else if (shell.panel === id) shell.panel = null;
  else emit('panel', id);
}
</script>

<template>
  <nav class="rail" aria-label="Navigasi browser">
    <button
      v-for="item in items"
      :key="item.id"
      class="rail-btn"
      :class="{ 'is-active': item.id === 'home' ? (!shell.panel && !!activeTab?.showStart) : shell.panel === item.id }"
      :title="item.label"
      :aria-label="item.label"
      @click="act(item.id)"
    >
      <BitsIcon :name="item.icon" :size="17" />
      <span
        v-if="item.id === 'downloads' && settings.downloads.some((d) => d.state === 'progressing')"
        class="rail-dot"
        aria-hidden="true"
      ></span>
    </button>
    <div class="rail-gap"></div>
    <button
      class="rail-btn"
      :class="{ 'is-active': shell.panel === 'settings' }"
      title="Pengaturan"
      aria-label="Pengaturan"
      @click="act('settings')"
    >
      <BitsIcon name="settings" :size="17" />
    </button>
    <span class="rail-avatar" title="Profil lokal">IN</span>
  </nav>
</template>


<style scoped>
.rail {
  width: var(--rail-w);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 12px 0 14px;
  border-right: 1px solid var(--line);
}
.rail-btn {
  position: relative;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  color: var(--fg-mute);
  transition: background 150ms ease, color 150ms ease, transform 150ms ease;
}
.rail-btn:hover { background: var(--hover); color: var(--fg); transform: translateY(-1px); }
.rail-btn.is-active { background: var(--surface-2); color: var(--fg); box-shadow: inset 0 0 0 1px var(--line); }
.rail-btn.is-active::before {
  content: '';
  position: absolute;
  left: -9px;
  top: 9px;
  bottom: 9px;
  width: 2px;
  border-radius: 2px;
  background: var(--fg);
}
.rail-dot {
  position: absolute;
  top: 7px;
  right: 8px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--fg);
}
.rail-gap { flex: 1; }
.rail-avatar {
  margin-top: 8px;
  width: 28px;
  height: 28px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  font-family: var(--mono);
  font-size: 10px;
  letter-spacing: 0.04em;
  color: var(--fg-dim);
  background: var(--surface-2);
  border: 1px solid var(--line);
}
</style>
