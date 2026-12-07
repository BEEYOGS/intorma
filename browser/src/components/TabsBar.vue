<script setup>
import { computed, ref } from 'vue';
import { shell, settings, persist } from '../lib/store.js';
import { hostOf, initialOf } from '../lib/util.js';
import BitsIcon from './BitsIcon.vue';
import logoUrl from '../assets/logo.png';
import Favicon from './Favicon.vue';
import Magnet from './vuebits/Magnet.vue';

const emit = defineEmits(['new-tab', 'home']);
const strip = ref(null);
const calm = computed(() => settings.motion === 'calm');

function titleOf(tab) {
  if (tab.showStart && !tab.url) return 'Tab baru';
  return tab.title || hostOf(tab.url) || 'Tab baru';
}

function pick(id) {
  if (shell.activeId === id) return;
  shell.activeId = id;
  shell.panel = null;
  persist('tabs');
  setTimeout(() => {
    const element = strip.value?.querySelector('[data-tab="' + id + '"]');
    element?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, 0);
}
</script>

<template>
  <div class="tabbar">
    <button class="brand" title="Beranda INT.BROWSER" aria-label="Beranda" @click="emit('home')">
      <img class="brand-mark" :src="logoUrl" alt="" aria-hidden="true">
      <span class="brand-word">int<span class="brand-dot">.</span>browser</span>
    </button>

    <div ref="strip" class="tabs" role="tablist" aria-label="Tab browser">
      <div
        v-for="tab in shell.tabs"
        :key="tab.id"
        class="tab"
        :class="{ 'is-active': tab.id === shell.activeId }"
        role="tab"
        :aria-selected="tab.id === shell.activeId"
        :title="titleOf(tab)"
        :data-tab="tab.id"
        @click="pick(tab.id)"
        @auxclick.middle.prevent="$emit('close-tab', tab.id)"
      >
        <span v-if="tab.loading" class="tab-spinner" aria-hidden="true"></span>
        <Favicon v-else :src="tab.favicon" :fallback="initialOf(tab.title || hostOf(tab.url))" :size="14" square />
        <span class="tab-title">{{ titleOf(tab) }}</span>
        <button class="tab-close" title="Tutup tab" aria-label="Tutup tab" @click.stop="$emit('close-tab', tab.id)">
          <BitsIcon name="x" :size="12" :stroke="1.8" />
        </button>
      </div>
    </div>

    <Magnet
      :magnet-strength="8"
      :max-offset="3"
      :padding="70"
      :scale="1.06"
      :tilt="0"
      :disabled="calm"
      style="display: inline-flex"
    >
      <button class="new-tab" title="Tab baru — Ctrl+T" aria-label="Tab baru" @click="emit('new-tab')">
        <BitsIcon name="plus" :size="15" />
      </button>
    </Magnet>
    <div class="tabbar-gap" aria-hidden="true"></div>
  </div>
</template>


<style scoped>
.tabbar {
  display: flex;
  align-items: center;
  gap: 10px;
  height: var(--tabbar-h);
  padding: 0 8px 0 12px;
  -webkit-app-region: drag;
}
.brand {
  -webkit-app-region: no-drag;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 8px 5px 5px;
  border-radius: 9px;
  color: var(--fg);
  transition: background 160ms ease;
  flex: none;
}
.brand:hover { background: var(--hover); }
.brand-mark {
  width: 19px;
  height: 19px;
  border-radius: 6px;
  display: block;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.1), 0 2px 5px rgba(0, 0, 0, 0.35);
  object-fit: cover;
}
.brand-word {
  font-family: var(--mono);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: var(--fg-dim);
  white-space: nowrap;
}
.brand-dot { color: var(--fg); }
.tabs {
  -webkit-app-region: no-drag;
  display: flex;
  align-items: center;
  gap: 4px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
  max-width: min(62vw, 780px);
  padding: 2px 0;
}
.tabs::-webkit-scrollbar { display: none; }
.tab {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 30px;
  min-width: 128px;
  max-width: 220px;
  padding: 0 6px 0 10px;
  border-radius: 8px;
  border: 1px solid transparent;
  color: var(--fg-dim);
  cursor: default;
  transition: background 140ms ease, color 140ms ease;
  flex: none;
}
.tab:hover { background: var(--hover); color: var(--fg); }
.tab.is-active {
  background: var(--surface-2);
  border-color: var(--line);
  color: var(--fg);
  box-shadow: 0 1px 0 rgba(255, 255, 255, 0.03) inset;
}
.tab-title {
  flex: 1;
  font-size: 12.5px;
  letter-spacing: -0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tab-close {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  display: grid;
  place-items: center;
  color: var(--fg-mute);
  opacity: 0;
  transition: opacity 120ms ease, background 120ms ease;
}
.tab:hover .tab-close, .tab.is-active .tab-close { opacity: 1; }
.tab-close:hover { background: var(--hover-strong); color: var(--fg); }
.tab-spinner {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1.5px solid var(--line-strong);
  border-top-color: var(--fg);
  animation: spin 720ms linear infinite;
  flex: none;
}
@keyframes spin { to { transform: rotate(360deg); } }
.new-tab {
  -webkit-app-region: no-drag;
  width: 26px;
  height: 26px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  color: var(--fg-dim);
  flex: none;
}
.new-tab:hover { background: var(--hover); color: var(--fg); }
.tabbar-gap { flex: 1; min-width: 20px; }
</style>
