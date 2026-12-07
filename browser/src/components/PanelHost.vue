<script setup>
import { ref, computed, watch, nextTick, onMounted } from 'vue';
import { shell, settings, persist, setTheme, setMotion, toggleBookmark, toast, applyTheme } from '../lib/store.js';
import { ENGINES, hostOf, initialOf, shortTime, formatBytes, cleanHttp, dayLabel, tryCall } from '../lib/util.js';
import BitsIcon from './BitsIcon.vue';
import Favicon from './Favicon.vue';

const emit = defineEmits(['navigate', 'close', 'download']);

const query = ref('');
const searchInput = ref(null);
const confirmClear = ref('');
const newName = ref('');
const newUrl = ref('');
const shortcutError = ref('');

const panel = computed(() => shell.panel);
const titles = {
  bookmarks: { eyebrow: 'koleksi', title: 'Bookmark', hint: 'Halaman yang kamu simpan.' },
  history: { eyebrow: 'jejak', title: 'Riwayat', hint: 'Semua yang pernah kamu buka, tersimpan lokal.' },
  downloads: { eyebrow: 'berkas', title: 'Unduhan', hint: 'Berkas tersimpan di folder Unduhan.' },
  settings: { eyebrow: 'preferensi', title: 'Pengaturan', hint: 'Sesuaikan rasa dan perilaku browser.' }
};
const meta = computed(() => titles[panel.value] || titles.settings);

const filteredBookmarks = computed(() => {
  const needle = query.value.trim().toLowerCase();
  if (!needle) return settings.bookmarks;
  return settings.bookmarks.filter((item) => (item.title + ' ' + item.url).toLowerCase().includes(needle));
});

const filteredHistory = computed(() => {
  const needle = query.value.trim().toLowerCase();
  if (!needle) return settings.history;
  return settings.history.filter((item) => (item.title + ' ' + item.url).toLowerCase().includes(needle));
});

const groupedHistory = computed(() => {
  const groups = [];
  for (const item of filteredHistory.value) {
    const label = dayLabel(item.ts);
    let group = groups.find((entry) => entry.label === label);
    if (!group) {
      group = { label, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
});

const info = computed(() => shell.info || {});

watch(panel, async (value) => {
  query.value = '';
  confirmClear.value = '';
  shortcutError.value = '';
  if (value === 'bookmarks' || value === 'history') {
    await nextTick();
    setTimeout(() => searchInput.value?.focus(), 60);
  }
});

function open(url) {
  emit('navigate', url);
  emit('close');
}

function removeBookmark(url) {
  const index = settings.bookmarks.findIndex((item) => item.url === url);
  if (index >= 0) {
    settings.bookmarks.splice(index, 1);
    persist('bookmarks');
    toast('Bookmark dihapus');
  }
}

function clearData(kind) {
  if (confirmClear.value !== kind) {
    confirmClear.value = kind;
    setTimeout(() => { if (confirmClear.value === kind) confirmClear.value = ''; }, 4000);
    return;
  }
  if (kind === 'history') {
    settings.history.splice(0, settings.history.length);
    persist('history');
    toast('Riwayat dibersihkan');
  } else if (kind === 'bookmarks') {
    settings.bookmarks.splice(0, settings.bookmarks.length);
    persist('bookmarks');
    toast('Bookmark dibersihkan');
  }
  confirmClear.value = '';
}

function addShortcut() {
  shortcutError.value = '';
  const url = cleanHttp(newUrl.value.trim().startsWith('http') ? newUrl.value.trim() : 'https://' + newUrl.value.trim());
  if (!url) {
    shortcutError.value = 'Alamat tidak valid. Contoh: example.com';
    return;
  }
  if (settings.shortcuts.some((item) => item.url === url)) {
    shortcutError.value = 'Alamat ini sudah ada di pintasan.';
    return;
  }
  settings.shortcuts.push({
    name: (newName.value.trim() || hostOf(url)).slice(0, 36),
    url,
    mark: initialOf(newName.value.trim() || hostOf(url))
  });
  persist('shortcuts');
  newName.value = '';
  newUrl.value = '';
  toast('Pintasan ditambahkan');
}

function dropShortcut(url) {
  const index = settings.shortcuts.findIndex((item) => item.url === url);
  if (index >= 0) settings.shortcuts.splice(index, 1);
  persist('shortcuts');
}

function downloadAction(action, item) {
  const api = window.intbrowser?.downloads;
  if (!api) return;
  if (action === 'open') api.open(item.id);
  if (action === 'reveal') api.reveal(item.id);
  if (action === 'cancel') api.cancel(item.id);
}

function clearDownloads() {
  window.intbrowser?.downloads?.clear();
  toast('Daftar unduhan dibersihkan');
}

function progressOf(item) {
  if (!item.total) return 0;
  return Math.min(100, Math.max(0, Math.round((item.received / item.total) * 100)));
}

onMounted(() => {
  applyTheme();
});
</script>

<template>
  <Transition name="panel">
    <aside v-if="panel" class="panel" aria-label="Panel browser">
      <header class="panel-head">
        <div>
          <p class="eyebrow">{{ meta.eyebrow }}</p>
          <h2>{{ meta.title }}</h2>
          <p class="panel-hint">{{ meta.hint }}</p>
        </div>
        <button class="icon-btn" title="Tutup panel" aria-label="Tutup panel" @click="emit('close')">
          <BitsIcon name="x" :size="16" />
        </button>
      </header>

      <div v-if="panel === 'bookmarks' || panel === 'history'" class="panel-body">
        <label class="search-field">
          <BitsIcon name="search" :size="15" />
          <input ref="searchInput" v-model="query" type="text" :placeholder="panel === 'bookmarks' ? 'Cari bookmark...' : 'Cari riwayat...'" spellcheck="false">
          <button v-if="query" class="clear-btn" type="button" aria-label="Bersihkan pencarian" @click="query = ''"><BitsIcon name="x" :size="12" /></button>
        </label>

        <div v-if="panel === 'bookmarks'" class="list">
          <div v-for="item in filteredBookmarks" :key="item.url" class="row">
            <Favicon :src="item.favicon" :fallback="initialOf(item.title || hostOf(item.url))" :size="26" />
            <button class="row-main" :title="item.url" @click="open(item.url)">
              <b>{{ item.title }}</b>
              <small>{{ hostOf(item.url) }}</small>
            </button>
            <button class="row-action" title="Hapus bookmark" aria-label="Hapus bookmark" @click="removeBookmark(item.url)">
              <BitsIcon name="trash" :size="14" />
            </button>
          </div>
          <div v-if="!filteredBookmarks.length" class="empty-state">
            <BitsIcon name="star" :size="22" />
            <b>{{ query ? 'Tidak ada yang cocok' : 'Belum ada bookmark' }}</b>
            <p>{{ query ? 'Coba kata kunci lain.' : 'Tekan Ctrl+D di halaman mana pun untuk menyimpannya.' }}</p>
          </div>
        </div>

        <div v-else class="list">
          <div v-for="group in groupedHistory" :key="group.label" class="history-group">
            <p class="group-label">{{ group.label }}</p>
            <div v-for="item in group.items" :key="item.url + item.ts" class="row">
              <Favicon :src="item.favicon" :fallback="initialOf(item.title || hostOf(item.url))" :size="26" />
              <button class="row-main" :title="item.url" @click="open(item.url)">
                <b>{{ item.title }}</b>
                <small>{{ hostOf(item.url) }} · {{ shortTime(item.ts) }}</small>
              </button>
            </div>
          </div>
          <div v-if="!filteredHistory.length" class="empty-state">
            <BitsIcon name="clock" :size="22" />
            <b>{{ query ? 'Tidak ada yang cocok' : 'Riwayat masih kosong' }}</b>
            <p>{{ query ? 'Coba kata kunci lain.' : 'Halaman yang kamu buka akan dicatat di sini.' }}</p>
          </div>
        </div>

        <div v-if="panel === 'history' && settings.history.length" class="panel-foot">
          <button class="ghost-btn danger" @click="clearData('history')">
            {{ confirmClear === 'history' ? 'Yakin? Klik lagi' : 'Hapus riwayat' }}
          </button>
        </div>
        <div v-else-if="panel === 'bookmarks' && settings.bookmarks.length" class="panel-foot">
          <button class="ghost-btn" @click="clearData('bookmarks')">
            {{ confirmClear === 'bookmarks' ? 'Yakin? Klik lagi' : 'Hapus bookmark' }}
          </button>
        </div>
      </div>

      <div v-else-if="panel === 'downloads'" class="panel-body">
        <div class="list">
          <div v-for="item in settings.downloads" :key="item.id" class="download">
            <div class="dl-head">
              <span class="dl-icon" :class="'is-' + item.state"><BitsIcon name="download" :size="15" /></span>
              <div class="dl-meta">
                <b :title="item.filename">{{ item.filename }}</b>
                <small>{{ item.state === 'progressing' ? 'Mengunduh' : item.state === 'completed' ? 'Selesai' : item.state === 'cancelled' ? 'Dibatalkan' : 'Terhenti' }}<template v-if="item.total"> · {{ formatBytes(item.total) }}</template></small>
              </div>
              <div class="dl-actions">
                <button v-if="item.state === 'completed'" class="row-action" title="Buka file" aria-label="Buka file" @click="downloadAction('open', item)"><BitsIcon name="external" :size="14" /></button>
                <button v-if="item.state === 'completed'" class="row-action" title="Tampilkan di folder" aria-label="Tampilkan di folder" @click="downloadAction('reveal', item)"><BitsIcon name="folder" :size="14" /></button>
                <button v-if="item.state === 'progressing'" class="row-action" title="Batalkan" aria-label="Batalkan" @click="downloadAction('cancel', item)"><BitsIcon name="x" :size="14" /></button>
              </div>
            </div>
            <div v-if="item.state === 'progressing'" class="dl-track">
              <i :style="{ width: Math.max(2, progressOf(item)) + '%' }"></i>
            </div>
            <small v-if="item.state === 'progressing'" class="dl-progress">{{ formatBytes(item.received) }}<template v-if="item.total"> / {{ formatBytes(item.total) }}</template> · {{ progressOf(item) }}%</small>
          </div>
          <div v-if="!settings.downloads.length" class="empty-state">
            <BitsIcon name="download" :size="22" />
            <b>Belum ada unduhan</b>
            <p>Berkas yang kamu unduh akan muncul di sini.</p>
          </div>
        </div>
        <div v-if="settings.downloads.length" class="panel-foot">
          <button class="ghost-btn" @click="clearDownloads">Bersihkan daftar</button>
        </div>
      </div>

      <div v-else class="panel-body settings-body">
        <section class="setting-block">
          <h3>Tampilan</h3>
          <div class="segmented" role="radiogroup" aria-label="Tema">
            <button :class="{ 'is-on': settings.theme === 'dark' }" role="radio" :aria-checked="settings.theme === 'dark'" @click="setTheme('dark')"><BitsIcon name="moon" :size="14" /> Gelap</button>
            <button :class="{ 'is-on': settings.theme === 'light' }" role="radio" :aria-checked="settings.theme === 'light'" @click="setTheme('light')"><BitsIcon name="sun" :size="14" /> Terang</button>
          </div>
          <div class="segmented" role="radiogroup" aria-label="Gerak antarmuka">
            <button :class="{ 'is-on': settings.motion === 'rich' }" role="radio" :aria-checked="settings.motion === 'rich'" @click="setMotion('rich')">Penuh</button>
            <button :class="{ 'is-on': settings.motion === 'calm' }" role="radio" :aria-checked="settings.motion === 'calm'" @click="setMotion('calm')">Tenang</button>
          </div>
          <p class="setting-note">Mode tenang mematikan animasi latar untuk menghemat daya.</p>
        </section>

        <section class="setting-block">
          <h3>Mesin pencari</h3>
          <div class="engine-list">
            <button v-for="(engine, key) in ENGINES" :key="key" class="engine-row" :class="{ 'is-on': settings.engine === key }" @click="settings.engine = key; persist('engine')">
              <span class="dot"></span>
              <span>{{ engine.label }}</span>
              <code>{{ hostOf(engine.url) }}</code>
            </button>
          </div>
        </section>

        <section class="setting-block">
          <h3>Pintasan beranda</h3>
          <div class="shortcut-editor">
            <div v-for="item in settings.shortcuts" :key="item.url" class="editor-row">
              <span class="editor-mark">{{ item.mark }}</span>
              <span class="editor-name">{{ item.name }}<small>{{ hostOf(item.url) }}</small></span>
              <button class="row-action" title="Hapus" aria-label="Hapus pintasan" @click="dropShortcut(item.url)"><BitsIcon name="trash" :size="13" /></button>
            </div>
          </div>
          <form class="add-shortcut" @submit.prevent="addShortcut">
            <input v-model="newName" type="text" placeholder="Nama" aria-label="Nama pintasan" maxlength="36">
            <input v-model="newUrl" type="text" placeholder="example.com" aria-label="Alamat pintasan" spellcheck="false">
            <button type="submit" class="icon-btn add-btn" title="Tambah pintasan" aria-label="Tambah pintasan"><BitsIcon name="plus" :size="15" /></button>
          </form>
          <p v-if="shortcutError" class="setting-error">{{ shortcutError }}</p>
        </section>

        <section class="setting-block">
          <h3>Tentang</h3>
          <dl class="about-grid">
            <div><dt>Versi</dt><dd>{{ info.version || '0.2.0' }}</dd></div>
            <div><dt>Electron</dt><dd>{{ info.electron || '—' }}</dd></div>
            <div><dt>Chromium</dt><dd>{{ info.chrome || '—' }}</dd></div>
            <div><dt>Platform</dt><dd>{{ info.platform || '—' }}</dd></div>
          </dl>
          <p class="setting-note">INT.BROWSER menyimpan riwayat, bookmark, dan pengaturan hanya di perangkat ini. Tidak ada akun, tidak ada sinkronisasi awan.</p>
        </section>
      </div>
    </aside>
  </Transition>
  <Transition name="scrim">
    <div v-if="panel" class="panel-scrim" @click="emit('close')"></div>
  </Transition>
</template>


<style scoped>
.panel {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: min(400px, 88vw);
  display: flex;
  flex-direction: column;
  background: var(--panel-bg);
  border-left: 1px solid var(--line-strong);
  box-shadow: -30px 0 80px -40px rgba(0, 0, 0, 0.6);
  z-index: 40;
  backdrop-filter: blur(22px);
}
.panel-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 22px 20px 16px; border-bottom: 1px solid var(--line); }
.panel-head h2 { margin: 7px 0 4px; font-size: 19px; font-weight: 500; letter-spacing: -0.03em; color: var(--fg); }
.panel-hint { margin: 0; font-size: 11.5px; color: var(--fg-mute); line-height: 1.5; max-width: 270px; }
.eyebrow { margin: 0; font-family: var(--mono); font-size: 9.5px; letter-spacing: 0.16em; text-transform: uppercase; color: var(--fg-mute); }
.icon-btn { width: 28px; height: 28px; border-radius: 7px; display: grid; place-items: center; color: var(--fg-mute); flex: none; }
.icon-btn:hover { background: var(--hover); color: var(--fg); }
.panel-body { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 14px 14px 10px; }
.search-field {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  background: var(--field);
  border: 1px solid var(--line);
  color: var(--fg-mute);
  margin-bottom: 12px;
}
.search-field:focus-within { border-color: var(--line-focus); }
.search-field input { flex: 1; min-width: 0; background: none; border: 0; outline: none; color: var(--fg); font-size: 12.5px; }
.search-field input::placeholder { color: var(--fg-mute); }
.clear-btn { width: 18px; height: 18px; border-radius: 5px; display: grid; place-items: center; color: var(--fg-mute); }
.list { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; margin: 0 -6px; padding: 0 6px; }
.row { display: flex; align-items: center; gap: 10px; padding: 8px 8px; border-radius: 9px; transition: background 130ms ease; }
.row:hover { background: var(--hover); }
.row-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; text-align: left; }
.row-main b { font-size: 12.5px; font-weight: 450; color: var(--fg-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.row-main small { font-family: var(--mono); font-size: 9.5px; color: var(--fg-mute); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.row:hover .row-main b { color: var(--fg); }
.row-action { width: 26px; height: 26px; border-radius: 7px; display: grid; place-items: center; color: var(--fg-mute); opacity: 0; flex: none; transition: opacity 120ms ease, background 120ms ease, color 120ms ease; }
.row:hover .row-action { opacity: 1; }
.row-action:hover { background: var(--hover-strong); color: var(--fg); }
.history-group { margin-bottom: 6px; }
.group-label { margin: 10px 8px 4px; font-family: var(--mono); font-size: 9.5px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--fg-mute); }
.empty-state { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 60px 24px; color: var(--fg-mute); text-align: center; }
.empty-state b { font-size: 13px; font-weight: 500; color: var(--fg-dim); margin-top: 8px; }
.empty-state p { margin: 0; font-size: 11.5px; line-height: 1.55; max-width: 230px; }
.panel-foot { display: flex; gap: 8px; justify-content: flex-end; padding-top: 10px; margin-top: 8px; border-top: 1px solid var(--line); }
.ghost-btn { font-size: 11px; padding: 6px 10px; border-radius: 7px; border: 1px solid var(--line); color: var(--fg-mute); }
.ghost-btn:hover { color: var(--fg); border-color: var(--line-strong); background: var(--hover); }
.ghost-btn.danger:hover { color: var(--danger); border-color: var(--danger-line); background: var(--danger-bg); }
.download { padding: 10px 10px; border-radius: 10px; border: 1px solid var(--line); background: var(--surface); margin-bottom: 8px; }
.dl-head { display: flex; align-items: center; gap: 10px; }
.dl-icon { width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; color: var(--fg-dim); background: var(--surface-2); border: 1px solid var(--line); flex: none; }
.dl-icon.is-completed { color: var(--fg); }
.dl-icon.is-interrupted, .dl-icon.is-cancelled { color: var(--fg-mute); }
.dl-meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.dl-meta b { font-size: 12px; font-weight: 450; color: var(--fg-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dl-meta small { font-family: var(--mono); font-size: 9.5px; color: var(--fg-mute); }
.dl-actions { display: flex; gap: 2px; }
.dl-actions .row-action { opacity: 1; }
.dl-track { height: 3px; margin: 10px 0 6px; border-radius: 3px; background: var(--surface-2); overflow: hidden; }
.dl-track i { display: block; height: 100%; background: var(--fg); border-radius: 3px; transition: width 240ms ease; }
.dl-progress { font-family: var(--mono); font-size: 9.5px; color: var(--fg-mute); }
.settings-body { overflow-y: auto; gap: 22px; padding-bottom: 24px; }
.setting-block h3 { margin: 0 0 10px; font-family: var(--mono); font-size: 9.5px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--fg-mute); font-weight: 500; }
.segmented { display: flex; gap: 3px; padding: 3px; border-radius: 9px; border: 1px solid var(--line); background: var(--surface-2); margin-bottom: 8px; }
.segmented button { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 28px; border-radius: 6px; font-size: 11.5px; color: var(--fg-mute); transition: background 140ms ease, color 140ms ease; }
.segmented button:hover { color: var(--fg); }
.segmented button.is-on { background: var(--elevated); color: var(--fg); box-shadow: 0 1px 0 rgba(255,255,255,0.04) inset, 0 1px 3px rgba(0,0,0,0.2); }
.setting-note { margin: 8px 0 0; font-size: 10.5px; line-height: 1.55; color: var(--fg-mute); }
.engine-list { display: flex; flex-direction: column; gap: 2px; }
.engine-row { display: flex; align-items: center; gap: 10px; height: 34px; padding: 0 10px; border-radius: 8px; font-size: 12px; color: var(--fg-dim); }
.engine-row:hover { background: var(--hover); }
.engine-row .dot { width: 12px; height: 12px; border-radius: 50%; border: 1.5px solid var(--line-focus); flex: none; }
.engine-row.is-on .dot { border-color: var(--fg); background: radial-gradient(circle, var(--fg) 0 3px, transparent 3.5px); }
.engine-row code { margin-left: auto; font-family: var(--mono); font-size: 9.5px; color: var(--fg-mute); }
.shortcut-editor { display: flex; flex-direction: column; gap: 2px; }
.editor-row { display: flex; align-items: center; gap: 9px; padding: 6px 8px; border-radius: 8px; }
.editor-row:hover { background: var(--hover); }
.editor-mark { width: 24px; height: 24px; border-radius: 7px; display: grid; place-items: center; font-family: var(--mono); font-size: 9.5px; color: var(--fg-dim); background: var(--surface-2); border: 1px solid var(--line); flex: none; }
.editor-name { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; font-size: 11.5px; color: var(--fg-dim); }
.editor-name small { font-family: var(--mono); font-size: 9px; color: var(--fg-mute); overflow: hidden; text-overflow: ellipsis; }
.editor-row .row-action { opacity: 0; }
.editor-row:hover .row-action { opacity: 1; }
.add-shortcut { display: flex; gap: 6px; margin-top: 8px; }
.add-shortcut input { min-width: 0; height: 30px; padding: 0 9px; border-radius: 7px; background: var(--field); border: 1px solid var(--line); outline: none; color: var(--fg); font-size: 11.5px; }
.add-shortcut input:first-child { flex: 0 0 34%; }
.add-shortcut input:nth-child(2) { flex: 1; }
.add-shortcut input:focus { border-color: var(--line-focus); }
.add-shortcut input::placeholder { color: var(--fg-mute); }
.add-btn { width: 30px; height: 30px; background: var(--invert-bg); color: var(--invert-fg); flex: none; }
.add-btn:hover { background: var(--invert-bg); opacity: 0.85; }
.setting-error { margin: 8px 0 0; font-size: 10.5px; color: var(--danger); }
.about-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 0; }
.about-grid div { padding: 9px 11px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--line); }
.about-grid dt { margin: 0 0 3px; font-family: var(--mono); font-size: 9px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--fg-mute); }
.about-grid dd { margin: 0; font-family: var(--mono); font-size: 11.5px; color: var(--fg-dim); overflow: hidden; text-overflow: ellipsis; }
.panel-scrim { position: absolute; inset: 0; background: rgba(0, 0, 0, 0.32); z-index: 35; backdrop-filter: blur(1.5px); }
.panel-enter-active, .panel-leave-active { transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease; }
.panel-enter-from, .panel-leave-to { transform: translateX(24px); opacity: 0; }
.scrim-enter-active, .scrim-leave-active { transition: opacity 200ms ease; }
.scrim-enter-from, .scrim-leave-to { opacity: 0; }
@media (max-height: 700px) {
  .panel-head { padding: 16px 20px 12px; }
  .panel-hint { display: none; }
}
</style>
