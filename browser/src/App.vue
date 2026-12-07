<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import TabsBar from './components/TabsBar.vue';
import ToolbarBar from './components/ToolbarBar.vue';
import SideRail from './components/SideRail.vue';
import StartPage from './components/StartPage.vue';
import ErrorPage from './components/ErrorPage.vue';
import PanelHost from './components/PanelHost.vue';
import FindBar from './components/FindBar.vue';
import MenuPopup from './components/MenuPopup.vue';
import Toast from './components/Toast.vue';
import BitsIcon from './components/BitsIcon.vue';
import ClickSpark from './components/vuebits/ClickSpark.vue';
import {
  shell, settings, activeTab, applyTheme, persist, toast, recordVisit, patchVisit,
  toggleBookmark, isBookmarked, setMotion
} from './lib/store.js';
import { hostOf, initialOf, cleanHttp, clamp } from './lib/util.js';

const host = ref(null);
const toolbarRef = ref(null);
const startRef = ref(null);
const menuAnchor = ref(null);
const menuOpen = ref(false);
const findCount = ref('0/0');
const nav = ref({ back: false, forward: false });

const webviews = new Map();
const closedTabs = [];
let seq = 0;
let offCommand = null;
let offNewTab = null;
let offDownloads = null;
let disposed = false;

const tab = activeTab;
const showStart = computed(() => !!tab.value && tab.value.showStart && !tab.value.error);
const showError = computed(() => !!tab.value && !!tab.value.error);
const loading = computed(() => !!tab.value && tab.value.loading && !tab.value.showStart && !tab.value.error);

const sparkColor = computed(() => (settings.theme === 'light'
  ? ['#121214', '#5d5d66']
  : ['#ffffff', '#bdbdc6']));

function documentTitle() {
  const current = tab.value;
  if (!current) return 'INT.BROWSER';
  if (current.showStart || !current.url) return 'Tab baru · INT.BROWSER';
  const name = current.title || hostOf(current.url);
  return name + ' · INT.BROWSER';
}

function syncTitle() {
  document.title = documentTitle();
}

function syncNav() {
  const current = tab.value;
  const wv = current ? webviews.get(current.id) : null;
  let back = false;
  let forward = false;
  try {
    back = !!wv?.canGoBack();
    forward = !!wv?.canGoForward();
  } catch { /* webview belum siap */ }
  nav.value = { back, forward };
}

function syncVisibility() {
  const current = tab.value;
  for (const [id, wv] of webviews) {
    const isCurrent = !!current && current.id === id;
    const visible = isCurrent && !current.showStart && !current.error;
    wv.classList.toggle('is-active', visible);
  }
  document.body.classList.toggle('has-page', !!current && !current.showStart && !current.error);
  syncTitle();
  syncNav();
}

function focusPage() {
  const current = tab.value;
  if (!current) return;
  const wv = webviews.get(current.id);
  if (wv && !current.showStart && !current.error) setTimeout(() => { try { wv.focus(); } catch { /* diabaikan */ } }, 10);
}

function focusStart() {
  if (showStart.value) setTimeout(() => startRef.value?.focusSearch(), 40);
}

function setActive(id) {
  const current = shell.tabs.find((item) => item.id === id);
  if (!current) return;
  shell.activeId = id;
  shell.findOpen = false;
  shell.panel = null;
  document.body.classList.remove('is-web-fullscreen');
  syncVisibility();
  if (current.showStart) focusStart();
  else focusPage();
}

function ensureWebview(current) {
  if (webviews.has(current.id)) return webviews.get(current.id);
  const wv = document.createElement('webview');
  wv.setAttribute('partition', 'persist:intbrowser');
  wv.setAttribute('allowpopups', '');
  wv.setAttribute('src', 'about:blank');
  wv.setAttribute('class', 'webview');
  wv.dataset.tab = String(current.id);
  host.value?.appendChild(wv);

  wv.addEventListener('dom-ready', () => {
    current.ready = true;
    if (current.pendingUrl) {
      const target = current.pendingUrl;
      current.pendingUrl = '';
      try { wv.loadURL(target); } catch { /* diabaikan */ }
    }
    syncNav();
  });
  wv.addEventListener('did-start-loading', () => {
    current.loading = true;
    if (current.error) { current.error = null; }
  });
  wv.addEventListener('did-stop-loading', () => {
    current.loading = false;
    syncNav();
  });
  wv.addEventListener('did-start-navigation', (event) => {
    if (!event.isMainFrame) return;
    const next = cleanHttp(event.url);
    if (next) {
      current.url = next;
      current.showStart = false;
      current.error = null;
    }
  });
  wv.addEventListener('did-navigate', (event) => handleNavigated(current, event.url, false));
  wv.addEventListener('did-navigate-in-page', (event) => {
    if (!event.isMainFrame) return;
    handleNavigated(current, event.url, true);
  });
  wv.addEventListener('page-title-updated', (event) => {
    if (current.error) return;
    current.title = String(event.title || '').trim() || hostOf(current.url) || 'Tab baru';
    if (current.url) patchVisit(current.url, { title: current.title });
    syncTitle();
  });
  wv.addEventListener('page-favicon-updated', (event) => {
    if (current.error) return;
    const next = Array.isArray(event.favicons) ? event.favicons.find((item) => typeof item === 'string' && item.length < 40000) : '';
    if (next) {
      current.favicon = next;
      if (current.url) patchVisit(current.url, { favicon: next });
    }
  });
  wv.addEventListener('did-fail-load', (event) => {
    if (!event.isMainFrame) return;
    if (event.errorCode === -3) { if (restoreBeforeNav(current)) return; }
    if (event.errorCode === 0) return;
    const target = cleanHttp(event.validatedURL) || cleanHttp(current.pendingUrl) || current.url;
    if (!target) return;
    showFailure(current, { url: target, code: event.errorCode, message: event.errorDescription });
  });
  wv.addEventListener('found-in-page', (event) => {
    const result = event.result || {};
    const total = Number(result.matches) || 0;
    const index = Number(result.activeMatchOrdinal) || 0;
    findCount.value = total ? index + '/' + total : '0/0';
  });
  wv.addEventListener('enter-html-full-screen', () => {
    document.body.classList.add('is-web-fullscreen');
    shell.panel = null;
    shell.menuOpen = false;
    shell.findOpen = false;
  });
  wv.addEventListener('leave-html-full-screen', () => {
    document.body.classList.remove('is-web-fullscreen');
  });

  webviews.set(current.id, wv);
  return wv;
}

function handleNavigated(current, rawUrl, inPage) {
  const url = cleanHttp(rawUrl);
  if (!url) return;
  current.url = url;
  current.showStart = false;
  current.error = null;
  current.beforeNav = null;
  if (!inPage) {
    current.title = current.title && !current.title.startsWith('Tab baru') ? current.title : hostOf(url);
    current.favicon = current.favicon || '';
    recordVisit(url, current.title, current.favicon);
  }
  syncTitle();
  syncVisibility();
}

function restoreBeforeNav(current) {
  const previous = current.beforeNav;
  if (!previous) return false;
  current.beforeNav = null;
  current.url = previous.url;
  current.title = previous.title;
  current.favicon = previous.favicon;
  current.showStart = previous.showStart;
  current.error = previous.error;
  current.loading = false;
  syncVisibility();
  return true;
}

function showFailure(current, failure) {
  current.error = failure;
  current.loading = false;
  current.showStart = false;
  current.favicon = '';
  current.title = 'Tidak dapat dibuka';
  syncVisibility();
}

function createTab(url, focus) {
  const current = {
    id: ++seq,
    title: 'Tab baru',
    url: '',
    favicon: '',
    loading: false,
    showStart: true,
    error: null,
    ready: false,
    pendingUrl: '',
    beforeNav: null,
    zoom: 1
  };
  shell.tabs.push(current);
  setActive(current.id);
  if (url) navigate(url, current);
  else if (focus !== false) focusStart();
  return current;
}

function closeTab(id) {
  const targetId = id || shell.activeId;
  const index = shell.tabs.findIndex((item) => item.id === targetId);
  if (index < 0) return;
  const current = shell.tabs[index];
  if (current.url && cleanHttp(current.url)) {
    closedTabs.unshift({ url: current.url, title: current.title });
    if (closedTabs.length > 10) closedTabs.length = 10;
  }
  const wv = webviews.get(current.id);
  if (wv) {
    try { wv.stop(); } catch { /* diabaikan */ }
    wv.remove();
    webviews.delete(current.id);
  }
  shell.tabs.splice(index, 1);
  if (current.id === shell.activeId) {
    const next = shell.tabs[Math.min(index, shell.tabs.length - 1)];
    if (next) setActive(next.id);
    else {
      shell.activeId = null;
      createTab('', true);
    }
  } else {
    syncVisibility();
  }
}

function reopenClosed() {
  const entry = closedTabs.shift();
  if (entry) createTab(entry.url, true);
  else toast('Tidak ada tab yang baru ditutup');
}

function cycleTab(direction) {
  if (!shell.tabs.length) return;
  let index = shell.tabs.findIndex((item) => item.id === shell.activeId);
  if (index < 0) index = 0;
  const next = (index + direction + shell.tabs.length) % shell.tabs.length;
  setActive(shell.tabs[next].id);
}

function navigate(rawUrl, targetTab) {
  const current = targetTab || tab.value;
  const url = cleanHttp(rawUrl);
  if (!current || !url) return;
  shell.panel = null;
  shell.menuOpen = false;
  current.beforeNav = {
    url: current.url,
    title: current.title,
    favicon: current.favicon,
    showStart: current.showStart,
    error: current.error
  };
  current.url = url;
  current.showStart = false;
  current.error = null;
  current.loading = true;
  current.title = current.title && current.title !== 'Tab baru' ? current.title : hostOf(url);
  const wv = ensureWebview(current);
  if (current.ready) {
    try { wv.loadURL(url); } catch { /* diabaikan */ }
  } else {
    current.pendingUrl = url;
  }
  syncVisibility();
  focusPage();
}

function goHome() {
  const current = tab.value;
  if (!current) { createTab('', true); return; }
  const wv = webviews.get(current.id);
  try { wv?.stop(); } catch { /* diabaikan */ }
  current.showStart = true;
  current.error = null;
  current.loading = false;
  current.url = '';
  current.favicon = '';
  current.title = 'Tab baru';
  current.beforeNav = null;
  current.pendingUrl = '';
  shell.findOpen = false;
  shell.panel = null;
  shell.menuOpen = false;
  syncVisibility();
  focusStart();
}

function reload() {
  const current = tab.value;
  if (!current) return;
  if (current.error) { navigate(current.error.url); return; }
  const wv = webviews.get(current.id);
  try {
    if (current.loading) wv?.stop();
    else wv?.reload();
  } catch { /* diabaikan */ }
}

function goBack() {
  try { webviews.get(tab.value?.id)?.goBack(); } catch { /* diabaikan */ }
}

function goForward() {
  try { webviews.get(tab.value?.id)?.goForward(); } catch { /* diabaikan */ }
}

function setZoom(delta) {
  const current = tab.value;
  const wv = webviews.get(current?.id);
  if (!current || !wv) { toast('Buka halaman dulu'); return; }
  const next = delta === 0 ? 1 : clamp((current.zoom || 1) + delta, 0.5, 2);
  current.zoom = Number(next.toFixed(2));
  try { wv.setZoomFactor(current.zoom); } catch { /* diabaikan */ }
  toast('Zoom ' + Math.round(current.zoom * 100) + '%');
}

function openFind() {
  if (!tab.value || tab.value.showStart || tab.value.error) { toast('Buka halaman dulu untuk mencari'); return; }
  shell.findOpen = true;
  shell.panel = null;
  shell.menuOpen = false;
}

function closeFind() {
  const current = tab.value;
  const wv = webviews.get(current?.id);
  try { wv?.stopFindInPage('clearSelection'); } catch { /* diabaikan */ }
  shell.findOpen = false;
  findCount.value = '0/0';
  focusPage();
}

function runFind(payload) {
  const current = tab.value;
  const wv = webviews.get(current?.id);
  if (!current || !wv) return;
  if (!payload.query) {
    try { wv.stopFindInPage('clearSelection'); } catch { /* diabaikan */ }
    findCount.value = '0/0';
    return;
  }
  try { wv.findInPage(payload.query, { forward: payload.forward, findNext: payload.findNext }); } catch { /* diabaikan */ }
}

function togglePanel(name) {
  if (shell.panel === name) { shell.panel = null; return; }
  shell.panel = name;
  shell.menuOpen = false;
  shell.findOpen = false;
}

function bookmarkPage() {
  const current = tab.value;
  if (!current || !current.url || current.error) { toast('Buka halaman dulu untuk menyimpannya'); return; }
  toggleBookmark({ url: current.url, title: current.title, favicon: current.favicon });
}

function runCommand(command) {
  switch (command) {
    case 'new-tab': createTab('', true); break;
    case 'reopen-tab': reopenClosed(); break;
    case 'close-tab': closeTab(); break;
    case 'next-tab': cycleTab(1); break;
    case 'prev-tab': cycleTab(-1); break;
    case 'focus-address': toolbarRef.value?.focusAddress(); break;
    case 'reload': reload(); break;
    case 'back': goBack(); break;
    case 'forward': goForward(); break;
    case 'find': openFind(); break;
    case 'bookmark': bookmarkPage(); break;
    case 'downloads': togglePanel('downloads'); break;
    case 'history': togglePanel('history'); break;
    case 'bookmarks-panel': togglePanel('bookmarks'); break;
    case 'settings': togglePanel('settings'); break;
    case 'zoom-in': setZoom(0.1); break;
    case 'zoom-out': setZoom(-0.1); break;
    case 'zoom-reset': setZoom(0); break;
    case 'home': goHome(); break;
    case 'privacy': togglePanel('settings'); break;
    default: break;
  }
}

function onMenuCommand(command) {
  menuOpen.value = false;
  runCommand(command);
}

function onMenuToggle(anchor) {
  menuAnchor.value = anchor;
  menuOpen.value = !menuOpen.value;
}

function onGlobalKey(event) {
  if (event.defaultPrevented || event.isComposing) return;
  const key = String(event.key || '').toLowerCase();
  const mod = event.ctrlKey || event.metaKey;
  if (event.key === 'Escape') {
    if (menuOpen.value) { menuOpen.value = false; event.preventDefault(); return; }
    if (shell.findOpen) { closeFind(); event.preventDefault(); return; }
    if (shell.panel) { shell.panel = null; event.preventDefault(); return; }
    return;
  }
  if (mod && !event.shiftKey && key === 't') { event.preventDefault(); createTab('', true); return; }
  if (mod && event.shiftKey && key === 't') { event.preventDefault(); reopenClosed(); return; }
  if (mod && key === 'w') { event.preventDefault(); closeTab(); return; }
  if (mod && (key === 'l' || key === 'k')) { event.preventDefault(); toolbarRef.value?.focusAddress(); return; }
  if (mod && key === 'r') { event.preventDefault(); reload(); return; }
  if (mod && key === 'f') { event.preventDefault(); openFind(); return; }
  if (mod && key === 'd') { event.preventDefault(); bookmarkPage(); return; }
  if (mod && key === 'j') { event.preventDefault(); togglePanel('downloads'); return; }
  if (mod && key === 'h') { event.preventDefault(); togglePanel('history'); return; }
  if (mod && key === 'tab') { event.preventDefault(); cycleTab(event.shiftKey ? -1 : 1); return; }
  if (mod && (key === '+' || key === '=')) { event.preventDefault(); setZoom(0.1); return; }
  if (mod && key === '-') { event.preventDefault(); setZoom(-0.1); return; }
  if (mod && key === '0') { event.preventDefault(); setZoom(0); return; }
  if (event.altKey && key === 'arrowleft') { event.preventDefault(); goBack(); return; }
  if (event.altKey && key === 'arrowright') { event.preventDefault(); goForward(); return; }
  if (event.key === 'F5') { event.preventDefault(); reload(); }
}

function sameAddress(a, b) {
  try {
    const left = new URL(a);
    const right = new URL(b);
    return left.origin === right.origin && left.pathname.replace(/\/$/, '') === right.pathname.replace(/\/$/, '') && left.search === right.search;
  } catch { return a === b; }
}

function mergeDownload(item) {
  if (!item || !item.id) return;
  const active = tab.value;
  if (item.state === 'progressing' && active?.beforeNav && sameAddress(active.url, item.url)) restoreBeforeNav(active);
  const index = settings.downloads.findIndex((entry) => entry.id === item.id);
  if (index >= 0) settings.downloads.splice(index, 1, item);
  else settings.downloads.unshift(item);
  settings.downloads.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
  if (settings.downloads.length > 100) settings.downloads.length = 100;
  persist('downloads');
}

async function bootstrap() {
  document.body.dataset.platform = window.intbrowser?.platform || 'web';
  document.documentElement.dataset.motion = settings.motion;
  applyTheme();
  createTab('', true);
  const api = window.intbrowser;
  if (!api) return;
  offNewTab = api.onNewTab((url) => { if (url) createTab(url, true); });
  offCommand = api.onCommand((command) => runCommand(command));
  offDownloads = api.downloads.onUpdate((item) => mergeDownload(item));
  try {
    const list = await api.downloads.list();
    if (Array.isArray(list)) {
      settings.downloads.splice(0, settings.downloads.length, ...list);
      persist('downloads');
    }
  } catch { /* daftar unduhan belum tersedia */ }
  try {
    shell.info = await api.info();
  } catch { /* info aplikasi tidak tersedia */ }
}

watch(() => settings.theme, () => applyTheme());
watch(() => settings.motion, (value) => { document.documentElement.dataset.motion = value; });
watch(() => [shell.activeId, showStart.value, showError.value].join(':'), () => syncVisibility());
watch(() => shell.tabs.length, () => nextTick(syncNav));
watch(() => shell.panel, (value) => { if (value) shell.menuOpen = false; });
watch(() => shell.menuOpen, (value) => { if (value && shell.findOpen) closeFind(); });

onMounted(() => {
  document.addEventListener('keydown', onGlobalKey);
  bootstrap();
});

onBeforeUnmount(() => {
  disposed = true;
  document.removeEventListener('keydown', onGlobalKey);
  offNewTab?.();
  offCommand?.();
  offDownloads?.();
  for (const wv of webviews.values()) wv.remove();
  webviews.clear();
});
</script>

<template>
  <ClickSpark
    :spark-color="sparkColor"
    :spark-count="6"
    :spark-size="8"
    :spark-radius="24"
    :spark-width="1.4"
    :duration="440"
    :glow="0.12"
    shape="line"
    :randomness="0.3"
    :disabled="settings.motion === 'calm'"
  >
    <div class="app-shell" :class="{ 'is-loading': loading, 'is-menu-open': menuOpen }">
      <header class="chrome">
        <TabsBar @new-tab="createTab('', true)" @close-tab="closeTab" @home="goHome" />
        <ToolbarBar
          ref="toolbarRef"
          :can-back="nav.back"
          :can-forward="nav.forward"
          @navigate="navigate"
          @back="goBack"
          @forward="goForward"
          @reload="reload"
          @home="goHome"
          @menu="onMenuToggle"
          @downloads="togglePanel('downloads')"
          @panel="togglePanel"
        />
        <div class="loadbar" :class="{ 'is-on': loading }" aria-hidden="true"><i></i></div>
      </header>

      <div class="workspace">
        <SideRail @panel="togglePanel" @home="goHome" />
        <main class="stage">
          <div ref="host" class="webviews"></div>
          <Transition name="fade">
            <StartPage v-if="showStart" ref="startRef" @navigate="navigate" @panel="togglePanel" />
          </Transition>
          <Transition name="fade">
            <ErrorPage v-if="showError" :error="tab.error" @retry="navigate(tab.error.url)" @home="goHome" />
          </Transition>
          <div v-if="!tab" class="blank-stage"></div>
          <FindBar v-if="shell.findOpen" :open="shell.findOpen" :count="findCount" @find="runFind" @close="closeFind" />
          <PanelHost @navigate="navigate" @close="shell.panel = null" />
        </main>
      </div>

      <MenuPopup :open="menuOpen" :anchor="menuAnchor" @command="onMenuCommand" @close="menuOpen = false" />
      <Toast />
    </div>
  </ClickSpark>
</template>

<style scoped>
.app-shell { height: 100%; display: flex; flex-direction: column; min-height: 0; }
.blank-stage { position: absolute; inset: 0; }
</style>
