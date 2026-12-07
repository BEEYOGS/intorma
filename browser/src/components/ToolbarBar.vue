<script setup>
import { ref, computed, watch } from 'vue';
import { shell, activeTab, settings, isBookmarked, toggleBookmark, toast } from '../lib/store.js';
import { toURL } from '../lib/util.js';
import BitsIcon from './BitsIcon.vue';

const props = defineProps({
  canBack: { type: Boolean, default: false },
  canForward: { type: Boolean, default: false }
});

const emit = defineEmits(['navigate', 'back', 'forward', 'reload', 'home', 'menu', 'downloads', 'panel']);

const address = ref(null);
const draft = ref('');
const editing = ref(false);
const menuBtn = ref(null);

const tab = activeTab;
const displayUrl = computed(() => {
  if (!tab.value || tab.value.showStart) return '';
  return tab.value.url || tab.value.error?.url || '';
});
const secure = computed(() => displayUrl.value.startsWith('https://'));
const marked = computed(() => isBookmarked(displayUrl.value));
const bookmarkable = computed(() => !!displayUrl.value && !tab.value?.error);
const running = computed(() => settings.downloads.some((item) => item.state === 'progressing'));
const loading = computed(() => !!(tab.value && tab.value.loading && !tab.value.showStart && !tab.value.error));

watch(displayUrl, (value) => { if (!editing.value) draft.value = value; }, { immediate: true });

function focusAddress() {
  editing.value = true;
  address.value?.focus();
  address.value?.select();
}

function onFocus() {
  editing.value = true;
  address.value?.select();
}

function onBlur() {
  editing.value = false;
  draft.value = displayUrl.value;
}

function submit() {
  const url = toURL(draft.value, settings.engine);
  if (!url) return;
  emit('navigate', url);
  address.value?.blur();
}

function onKey(event) {
  if (event.key === 'Escape') {
    event.stopPropagation();
    draft.value = displayUrl.value;
    address.value?.blur();
  }
}

function saveBookmark() {
  if (!bookmarkable.value) {
    toast('Buka halaman dulu untuk menyimpannya');
    return;
  }
  toggleBookmark({ url: displayUrl.value, title: tab.value?.title, favicon: tab.value?.favicon });
}

function toggleMenu() {
  emit('menu', menuBtn.value);
}

defineExpose({ focusAddress });
</script>

<template>
  <div class="toolbar">
    <div class="nav-group">
      <button class="icon-btn" title="Kembali — Alt+←" aria-label="Kembali" :disabled="!props.canBack" @click="emit('back')">
        <BitsIcon name="back" :size="16" />
      </button>
      <button class="icon-btn" title="Maju — Alt+→" aria-label="Maju" :disabled="!props.canForward" @click="emit('forward')">
        <BitsIcon name="forward" :size="16" />
      </button>
      <button class="icon-btn" :title="loading ? 'Hentikan pemuatan' : 'Muat ulang — Ctrl+R'" :aria-label="loading ? 'Hentikan' : 'Muat ulang'" @click="emit('reload')">
        <span v-if="loading" class="stop-mark" aria-hidden="true"></span>
        <BitsIcon v-else name="reload" :size="15" />
      </button>
      <button class="icon-btn home-btn" title="Beranda" aria-label="Beranda" @click="emit('home')">
        <BitsIcon name="home" :size="16" />
      </button>
    </div>

    <form class="omnibox" :class="{ 'is-editing': editing }" autocomplete="off" @submit.prevent="submit">
      <span class="site-mark" :class="{ 'is-secure': secure && !editing, 'is-insecure': !!displayUrl && !secure && !editing }" :title="secure ? 'Koneksi aman' : displayUrl ? 'Koneksi tidak terenkripsi' : 'Cari di web'">
        <BitsIcon v-if="!displayUrl || editing" name="search" :size="14" />
        <BitsIcon v-else-if="secure" name="lock" :size="13" />
        <BitsIcon v-else name="globe" :size="14" />
      </span>
      <input
        ref="address"
        v-model="draft"
        type="text"
        placeholder="Cari atau ketik alamat"
        spellcheck="false"
        aria-label="Kolom alamat"
        @focus="onFocus"
        @blur="onBlur"
        @keydown="onKey"
      >
      <button
        class="omni-btn"
        type="button"
        :class="{ 'is-on': marked }"
        :disabled="!bookmarkable"
        :title="marked ? 'Hapus bookmark — Ctrl+D' : 'Bookmark — Ctrl+D'"
        aria-label="Bookmark halaman"
        @click="saveBookmark"
      >
        <BitsIcon name="star" :size="15" />
      </button>
    </form>

    <div class="tool-group">
      <button class="icon-btn badge-btn" type="button" title="Unduhan — Ctrl+J" aria-label="Unduhan" @click="emit('downloads')">
        <BitsIcon name="download" :size="16" />
        <span v-if="running" class="badge-dot" aria-hidden="true"></span>
      </button>
      <button ref="menuBtn" class="icon-btn" type="button" title="Menu" aria-label="Menu" :aria-expanded="shell.menuOpen" @click="toggleMenu">
        <BitsIcon name="menu" :size="16" />
      </button>
    </div>
  </div>
</template>


<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  height: var(--toolbar-h);
  padding: 0 12px 0 10px;
  border-bottom: 1px solid var(--line);
}
.nav-group, .tool-group { display: flex; align-items: center; gap: 2px; }
.icon-btn {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  color: var(--fg-dim);
  position: relative;
  transition: background 140ms ease, color 140ms ease;
}
.icon-btn:hover:not(:disabled) { background: var(--hover); color: var(--fg); }
.icon-btn:disabled { opacity: 0.32; }
.home-btn { display: none; }
.stop-mark { width: 10px; height: 10px; border-radius: 2px; background: currentColor; }
.omnibox {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 9px;
  height: 34px;
  padding: 0 6px 0 12px;
  border-radius: 9px;
  background: var(--field);
  border: 1px solid var(--line);
  transition: border-color 160ms ease, background 160ms ease, box-shadow 160ms ease;
}
.omnibox:hover { border-color: var(--line-strong); }
.omnibox.is-editing {
  border-color: var(--line-focus);
  background: var(--field-focus);
  box-shadow: 0 0 0 3px var(--ring);
}
.site-mark { display: grid; place-items: center; color: var(--fg-mute); width: 16px; }
.site-mark.is-secure { color: var(--fg-dim); }
.site-mark.is-insecure { color: var(--warn); }
.omnibox input {
  flex: 1;
  min-width: 0;
  height: 100%;
  background: none;
  border: 0;
  outline: none;
  color: var(--fg);
  font-size: 13px;
  letter-spacing: -0.01em;
}
.omnibox input::placeholder { color: var(--fg-mute); }
.address-badge {
  font-family: var(--mono);
  font-size: 11px;
  color: var(--fg-mute);
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-right: 4px;
}
.omni-btn {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  color: var(--fg-mute);
}
.omni-btn:hover:not(:disabled) { background: var(--hover); color: var(--fg); }
.omni-btn.is-on { color: var(--fg); }
.omni-btn.is-on :deep(path) { fill: currentColor; }
.omni-btn:disabled { opacity: 0.35; }
.badge-btn { position: relative; }
.badge-dot {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--fg);
}
</style>
