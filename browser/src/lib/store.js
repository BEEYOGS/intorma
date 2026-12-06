import { reactive, computed } from 'vue';
import { ENGINES, DEFAULT_SHORTCUTS, cleanHttp, hostOf, initialOf } from './util.js';

const PREFIX = 'intbrowser.';

function get(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function set(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch { /* penyimpanan penuh */ }
}

function normalizeShortcut(item) {
  if (!item) return null;
  const url = cleanHttp(item.url);
  if (!url) return null;
  const host = hostOf(url);
  const name = String(item.name || host).trim().slice(0, 36) || host;
  return {
    name,
    url,
    mark: String(item.mark || initialOf(name)).slice(0, 3).toUpperCase()
  };
}

function normalizeLinks(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list.filter((item) => {
    if (!item || !cleanHttp(item.url)) return false;
    const url = cleanHttp(item.url);
    if (seen.has(url)) return false;
    seen.add(url);
    return true;
  }).slice(0, 400).map((item) => ({
    url: cleanHttp(item.url),
    title: String(item.title || hostOf(item.url)).slice(0, 180),
    favicon: typeof item.favicon === 'string' ? item.favicon : '',
    ts: Number(item.ts) || Date.now()
  }));
}

function normalizeDownloads(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((item) => item && item.id && item.filename).slice(0, 100);
}

const savedShortcuts = get('shortcuts', null);
const savedEngine = get('engine', 'google');

export const settings = reactive({
  theme: get('theme', 'dark') === 'light' ? 'light' : 'dark',
  engine: ENGINES[savedEngine] ? savedEngine : 'google',
  motion: get('motion', 'rich') === 'calm' ? 'calm' : 'rich',
  bookmarks: normalizeLinks(get('bookmarks', [])),
  history: normalizeLinks(get('history', [])),
  shortcuts: Array.isArray(savedShortcuts)
    ? savedShortcuts.map(normalizeShortcut).filter(Boolean)
    : DEFAULT_SHORTCUTS.map(normalizeShortcut).filter(Boolean),
  downloads: normalizeDownloads(get('downloads', []))
});

export const shell = reactive({
  tabs: [],
  activeId: null,
  panel: null,
  menuOpen: false,
  findOpen: false,
  webFullscreen: false,
  toast: '',
  info: null,
  downloadsReady: false
});

let toastTimer = null;

export function toast(message) {
  shell.toast = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { shell.toast = ''; }, 2800);
}

export function persist(key) {
  if (key === 'bookmarks') set('bookmarks', settings.bookmarks);
  else if (key === 'history') set('history', settings.history);
  else if (key === 'shortcuts') set('shortcuts', settings.shortcuts);
  else if (key === 'downloads') set('downloads', settings.downloads);
  else if (key === 'engine') set('engine', settings.engine);
  else if (key === 'theme') set('theme', settings.theme);
  else if (key === 'motion') set('motion', settings.motion);
}

export function applyTheme() {
  document.documentElement.dataset.theme = settings.theme;
  window.intbrowser?.setTheme(settings.theme);
}

export function setTheme(theme) {
  settings.theme = theme === 'light' ? 'light' : 'dark';
  persist('theme');
  applyTheme();
}

export function setMotion(value) {
  settings.motion = value === 'calm' ? 'calm' : 'rich';
  persist('motion');
}

export const activeTab = computed(() => shell.tabs.find((tab) => tab.id === shell.activeId) || null);

export function recordVisit(url, title, favicon) {
  if (!url || (!url.startsWith('http://') && !url.startsWith('https://'))) return;
  const now = Date.now();
  const last = settings.history[0];
  if (last && last.url === url && now - last.ts < 60000) {
    last.ts = now;
    if (title) last.title = title;
    if (favicon) last.favicon = favicon;
  } else {
    settings.history.unshift({ url, title: title || hostOf(url), favicon: favicon || '', ts: now });
    if (settings.history.length > 400) settings.history.length = 400;
  }
  persist('history');
}

export function patchVisit(url, patch) {
  if (!url) return;
  const item = settings.history.find((entry) => entry.url === url && Date.now() - entry.ts < 120000);
  if (!item) return;
  Object.assign(item, patch);
  persist('history');
}

export function isBookmarked(url) {
  return !!url && settings.bookmarks.some((item) => item.url === url);
}

export function toggleBookmark(entry) {
  if (!entry || !entry.url) return false;
  const index = settings.bookmarks.findIndex((item) => item.url === entry.url);
  if (index >= 0) {
    settings.bookmarks.splice(index, 1);
    persist('bookmarks');
    toast('Bookmark dihapus');
    return false;
  }
  settings.bookmarks.unshift({
    url: entry.url,
    title: entry.title || hostOf(entry.url),
    favicon: entry.favicon || '',
    ts: Date.now()
  });
  persist('bookmarks');
  toast('Ditambahkan ke bookmark');
  return true;
}
