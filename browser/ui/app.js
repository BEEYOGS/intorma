'use strict';

const $ = function(selector, root) { return (root || document).querySelector(selector); };
const $$ = function(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); };

const ENGINES = {
  google: { label: 'Google', url: 'https://www.google.com/search?q=' },
  duckduckgo: { label: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
  bing: { label: 'Bing', url: 'https://www.bing.com/search?q=' }
};

const DEFAULT_SHORTCUTS = [
  { name: 'Konsol Intorma', url: 'https://console.intorma.dpdns.org/', mark: 'IN', color: '#ff8a3d' },
  { name: 'YouTube', url: 'https://www.youtube.com/', mark: 'YT', color: '#ff5b5b' },
  { name: 'GitHub', url: 'https://github.com/', mark: 'GH', color: '#a78bfa' },
  { name: 'Wikipedia', url: 'https://id.wikipedia.org/', mark: 'W', color: '#8f8f9d' },
  { name: 'Google', url: 'https://www.google.com/', mark: 'G', color: '#65a5ff' },
  { name: 'ChatGPT', url: 'https://chatgpt.com/', mark: 'AI', color: '#3bd39f' },
  { name: 'Gmail', url: 'https://mail.google.com/', mark: 'M', color: '#ff7a7a' },
  { name: 'Tailscale', url: 'https://login.tailscale.com/admin/machines', mark: 'TS', color: '#7aa2ff' }
];

const TILE_COLORS = ['#ff8a3d', '#65a5ff', '#a78bfa', '#3bd39f', '#ff5b5b', '#ffc861', '#7aa2ff', '#f08cff'];

const store = {
  get: function(key, fallback) {
    try {
      var raw = localStorage.getItem('nusa.' + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (error) {
      return fallback;
    }
  },
  set: function(key, value) {
    try { localStorage.setItem('nusa.' + key, JSON.stringify(value)); } catch (error) {}
  }
};

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, function(ch) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
  });
}

function icon(name, cls) {
  return '<svg class="' + (cls || 'icon') + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
}

function hostOf(url) {
  try {
    return new URL(String(url)).hostname.replace(/^www\./, '');
  } catch (error) {
    return String(url || '').replace(/^https?:\/\//, '').split('/')[0] || 'web';
  }
}

function initialOf(value) {
  var clean = String(value || '?').trim();
  return (clean.charAt(0) || '?').toUpperCase();
}

function safeColor(value) {
  return /^#[0-9a-fA-F]{6}$/.test(String(value || '')) ? String(value) : '#ff6a2b';
}

function safeIcon(url) {
  if (typeof url !== 'string') return '';
  var value = url.trim();
  if (!value || value.length > 40000) return '';
  if (value.indexOf('https://') === 0 || value.indexOf('http://') === 0 || value.indexOf('data:image/') === 0) return esc(value);
  return '';
}

function hydrateFavicons(root) {
  var images = $$('img[data-fallback]', root);
  images.forEach(function(img) {
    var replace = function() {
      var span = document.createElement('span');
      span.className = img.getAttribute('data-fallback-class') || 'tab-fallback';
      span.textContent = img.getAttribute('data-fallback') || '?';
      var target = img.getAttribute('data-replace-parent') === 'true' ? img.closest('[data-favicon-wrap]') : img;
      (target || img).replaceWith(span);
    };
    if (img.complete && img.naturalWidth === 0) replace();
    else img.addEventListener('error', replace, { once: true });
  });
}

function iconMarkup(url, fallback, kind) {
  var safe = safeIcon(url);
  var fallbackClass = kind === 'list' ? 'list-icon mono' : kind === 'recent' ? 'recent-fallback' : 'tab-fallback';
  if (!safe) return '<span class="' + fallbackClass + '">' + esc(fallback) + '</span>';
  if (kind === 'list') {
    return '<span class="list-icon" data-favicon-wrap><img class="fav-img" src="' + safe + '" alt="" data-fallback="' + esc(fallback) + '" data-fallback-class="' + fallbackClass + '" data-replace-parent="true"></span>';
  }
  var imageClass = kind === 'recent' ? 'recent-favicon' : 'tab-favicon';
  return '<img class="' + imageClass + '" src="' + safe + '" alt="" data-fallback="' + esc(fallback) + '" data-fallback-class="' + fallbackClass + '">';
}

function formatTime(ts) {
  var date = new Date(ts);
  var hours = String(date.getHours()).padStart(2, '0');
  var minutes = String(date.getMinutes()).padStart(2, '0');
  return hours + ':' + minutes;
}

function dayLabel(ts) {
  var date = new Date(ts);
  var now = new Date();
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  var day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  if (day === today) return 'Hari ini';
  if (day === today - 86400000) return 'Kemarin';
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

function shortTime(ts) {
  var label = dayLabel(ts);
  if (label === 'Hari ini') return formatTime(ts);
  if (label === 'Kemarin') return 'Kemarin';
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(new Date(ts));
}

function formatDate(ts) {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(ts));
}

function formatBytes(value) {
  var size = Number(value) || 0;
  if (size < 1024) return size + ' B';
  if (size < 1024 * 1024) return (size / 1024).toFixed(1) + ' KB';
  if (size < 1024 * 1024 * 1024) return (size / 1024 / 1024).toFixed(1) + ' MB';
  return (size / 1024 / 1024 / 1024).toFixed(2) + ' GB';
}

function cleanHttp(value) {
  try {
    var url = new URL(String(value));
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
  } catch (error) {}
  return null;
}

function normalizeShortcut(item) {
  if (!item) return null;
  var url = cleanHttp(item.url);
  if (!url) return null;
  var name = String(item.name || hostOf(url)).trim().slice(0, 36) || hostOf(url);
  return {
    name: name,
    url: url,
    mark: String(item.mark || initialOf(name)).slice(0, 3).toUpperCase(),
    color: safeColor(item.color || TILE_COLORS[0])
  };
}

function cleanDownloads(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(function(item) { return item && item.id && item.filename; }).slice(0, 100);
}

function normalizeBookmarks(list) {
  if (!Array.isArray(list)) return [];
  var seen = new Set();
  return list.filter(function(item) {
    if (!item || (item.url && seen.has(item.url))) return false;
    if (item.url) seen.add(item.url);
    return item && cleanHttp(item.url);
  }).slice(0, 250).map(function(item) {
    return {
      url: cleanHttp(item.url),
      title: String(item.title || hostOf(item.url)).slice(0, 180),
      favicon: typeof item.favicon === 'string' ? item.favicon : '',
      ts: Number(item.ts) || Date.now()
    };
  });
}

function normalizeHistory(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(function(item) { return item && cleanHttp(item.url); }).slice(0, 400).map(function(item) {
    return {
      url: cleanHttp(item.url),
      title: String(item.title || hostOf(item.url)).slice(0, 180),
      favicon: typeof item.favicon === 'string' ? item.favicon : '',
      ts: Number(item.ts) || Date.now()
    };
  });
}

var savedShortcuts = store.get('shortcuts', null);
var state = {
  tabs: [],
  activeId: null,
  seq: 0,
  theme: store.get('theme', 'dark') === 'light' ? 'light' : 'dark',
  engine: ENGINES[store.get('engine', 'google')] ? store.get('engine', 'google') : 'google',
  bookmarks: normalizeBookmarks(store.get('bookmarks', [])),
  history: normalizeHistory(store.get('history', [])),
  shortcuts: Array.isArray(savedShortcuts) ? savedShortcuts.map(normalizeShortcut).filter(Boolean) : DEFAULT_SHORTCUTS.map(normalizeShortcut).filter(Boolean),
  downloads: [],
  panel: null,
  panelQuery: '',
  menuOpen: false,
  closed: []
};

var findState = { open: false };
var downloadsReady = false;
var toastTimer = null;
var appInfo = null;

var els = {
  tabs: $('#tabs'),
  newTab: $('#new-tab'),
  brand: $('#brand'),
  address: $('#address'),
  omnibox: $('#omnibox'),
  back: $('#back'),
  forward: $('#forward'),
  reload: $('#reload'),
  home: $('#home'),
  bookmark: $('#bookmark'),
  siteMark: $('#site-mark'),
  loadbar: $('#loadbar'),
  webviews: $('#webviews'),
  start: $('#start'),
  startSearch: $('#start-search'),
  startInput: $('#start-input'),
  shortcuts: $('#shortcuts'),
  recentList: $('#recent-list'),
  statTabs: $('#stat-tabs'),
  statHistory: $('#stat-history'),
  statBookmarks: $('#stat-bookmarks'),
  clock: $('#clock'),
  date: $('#date'),
  startVersion: $('#start-version'),
  editShortcuts: $('#edit-shortcuts'),
  errorPage: $('#error-page'),
  errorTitle: $('#error-title'),
  errorDesc: $('#error-desc'),
  errorUrl: $('#error-url'),
  errorRetry: $('#error-retry'),
  errorHome: $('#error-home'),
  panel: $('#panel'),
  panelScrim: $('#panel-scrim'),
  panelBody: $('#panel-body'),
  panelEyebrow: $('#panel-eyebrow'),
  panelTitle: $('#panel-title'),
  panelClose: $('#panel-close'),
  menu: $('#menu'),
  menuBtn: $('#menu-btn'),
  downloadsBtn: $('#downloads-btn'),
  downloadDot: $('#download-dot'),
  railDownloadDot: $('#rail-download-dot'),
  rail: $('.rail'),
  findbar: $('#findbar'),
  findInput: $('#find-input'),
  findCount: $('#find-count'),
  findPrev: $('#find-prev'),
  findNext: $('#find-next'),
  findClose: $('#find-close'),
  toast: $('#toast')
};

function activeTab() {
  for (var i = 0; i < state.tabs.length; i++) {
    if (state.tabs[i].id === state.activeId) return state.tabs[i];
  }
  return null;
}

function searchURL(query) {
  var engine = ENGINES[state.engine] || ENGINES.google;
  return engine.url + encodeURIComponent(query);
}

function isLocalHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0' || hostname === '[::1]';
}

function isIPv4(hostname) {
  var parts = hostname.split('.');
  if (parts.length !== 4) return false;
  return parts.every(function(part) {
    return /^\d+$/.test(part) && Number(part) >= 0 && Number(part) <= 255;
  });
}

function toURL(input) {
  var value = String(input || '').trim();
  if (!value) return null;
  var lower = value.toLowerCase();
  var scheme = lower.split(':')[0];
  var knownScheme = ['http', 'https', 'file', 'ftp', 'mailto', 'javascript', 'data', 'about'].indexOf(scheme) >= 0;
  if (knownScheme) {
    if (lower.indexOf('http://') === 0 || lower.indexOf('https://') === 0) {
      var parsed = cleanHttp(value);
      return parsed || searchURL(value);
    }
    return searchURL(value);
  }
  if (/\s/.test(value)) return searchURL(value);
  var hostCandidate = value.split(/[/?#]/)[0];
  if (!hostCandidate) return searchURL(value);
  var hostname = hostCandidate;
  var port = '';
  if (hostCandidate.charAt(0) === '[') {
    var close = hostCandidate.indexOf(']');
    if (close >= 0) hostname = hostCandidate.slice(0, close + 1);
  } else {
    var colon = hostCandidate.lastIndexOf(':');
    if (colon > 0) {
      var maybePort = hostCandidate.slice(colon + 1);
      if (/^\d+$/.test(maybePort)) {
        hostname = hostCandidate.slice(0, colon);
        port = maybePort;
      }
    }
  }
  if (isLocalHost(hostname) || isIPv4(hostname)) return 'http://' + value;
  if (value.indexOf(':') >= 0 && !port && hostname === hostCandidate) return searchURL(value);
  if (hostname.indexOf('.') >= 0) return 'https://' + value;
  return searchURL(value);
}

function tryCall(wv, method) {
  try {
    return wv && typeof wv[method] === 'function' ? wv[method]() : false;
  } catch (error) {
    return false;
  }
}

function applyTheme(theme, persist) {
  state.theme = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = state.theme;
  if (persist !== false) store.set('theme', state.theme);
  if (window.nusa) window.nusa.setTheme(state.theme);
}

function updateStats() {
  if (els.statTabs) els.statTabs.textContent = state.tabs.length;
  if (els.statHistory) els.statHistory.textContent = state.history.length;
  if (els.statBookmarks) els.statBookmarks.textContent = state.bookmarks.length;
}

function updateLoading() {
  var tab = activeTab();
  var loading = !!(tab && tab.loading && !tab.showStart && !tab.error);
  els.loadbar.classList.toggle('is-on', loading);
  els.reload.title = loading ? 'Hentikan pemuatan' : 'Muat ulang — Ctrl+R';
  els.reload.setAttribute('aria-label', loading ? 'Hentikan pemuatan' : 'Muat ulang');
}

function syncSiteMark(url) {
  els.siteMark.className = 'site-mark';
  if (!url) {
    els.siteMark.innerHTML = icon('search');
    els.siteMark.title = 'Cari di web';
    return;
  }
  if (url.indexOf('https://') === 0) {
    els.siteMark.innerHTML = icon('lock');
    els.siteMark.classList.add('is-secure');
    els.siteMark.title = 'Koneksi aman';
  } else {
    els.siteMark.innerHTML = icon('globe');
    els.siteMark.classList.add('is-insecure');
    els.siteMark.title = 'Koneksi tidak terenkripsi';
  }
}

function syncChrome(forceAddress) {
  var tab = activeTab();
  var start = !tab || tab.showStart;
  var error = !!(tab && tab.error);
  var displayUrl = tab && !start ? (tab.url || (tab.error && tab.error.url) || '') : '';
  if (forceAddress || document.activeElement !== els.address) els.address.value = displayUrl;
  els.address.title = displayUrl;
  syncSiteMark(displayUrl);
  var canNavigate = !!(tab && tab.wv && !start);
  els.back.disabled = !(canNavigate && tryCall(tab.wv, 'canGoBack'));
  els.forward.disabled = !(canNavigate && tryCall(tab.wv, 'canGoForward'));
  els.bookmark.disabled = !(displayUrl && !error);
  var marked = !!displayUrl && !error && state.bookmarks.some(function(item) { return item.url === displayUrl; });
  els.bookmark.classList.toggle('is-on', marked);
  els.bookmark.title = marked ? 'Hapus bookmark — Ctrl+D' : 'Bookmark halaman — Ctrl+D';
  updateLoading();
}

function setRailActive(name) {
  $$('.rail-btn').forEach(function(button) {
    button.classList.toggle('is-active', button.getAttribute('data-panel') === name);
  });
}

function renderTabs() {
  var html = '';
  state.tabs.forEach(function(tab) {
    var selected = tab.id === state.activeId;
    var favicon = tab.loading ? '<span class="tab-spinner"></span>' : iconMarkup(tab.favicon, initialOf(tab.title || hostOf(tab.url)), 'tab');
    html += '<div class="tab' + (selected ? ' is-active' : '') + '" data-tab="' + tab.id + '" role="tab" aria-selected="' + selected + '" tabindex="' + (selected ? '0' : '-1') + '" title="' + esc(tab.title) + '">';
    html += favicon;
    html += '<span class="tab-title">' + esc(tab.title) + '</span>';
    html += '<button class="tab-close" data-close="' + tab.id + '" title="Tutup tab" aria-label="Tutup tab">' + icon('x') + '</button>';
    html += '</div>';
  });
  els.tabs.innerHTML = html;
  hydrateFavicons(els.tabs);
  var current = els.tabs.querySelector('[data-tab="' + state.activeId + '"]');
  if (current) current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function setActive(id) {
  var tab = null;
  for (var i = 0; i < state.tabs.length; i++) {
    if (state.tabs[i].id === id) tab = state.tabs[i];
  }
  if (!tab) return;
  if (findState.open) closeFind();
  document.body.classList.remove('is-web-fullscreen');
  state.activeId = tab.id;
  closeMenu();
  $$('webview', els.webviews).forEach(function(wv) {
    wv.classList.toggle('is-active', wv === tab.wv && !tab.showStart && !tab.error);
  });
  els.start.hidden = !tab.showStart || !!tab.error;
  els.errorPage.hidden = !tab.error;
  if (tab.error) renderError(tab.error);
  syncChrome(true);
  renderTabs();
  updateStats();
  document.title = tab.showStart ? 'Tab baru — Nusa Browser' : (tab.title || hostOf(tab.url)) + ' — Nusa Browser';
  if (tab.showStart) {
    renderStart();
    if (!state.panel) setTimeout(function() { if (state.activeId === tab.id) els.startInput.focus(); }, 30);
  } else if (tab.wv && !tab.error && !state.panel) {
    setTimeout(function() { try { tab.wv.focus(); } catch (error) {} }, 30);
  }
  setRailActive(state.panel || (tab.showStart ? 'home' : null));
}

function newTab(url, focus) {
  if (state.panel) closePanel();
  closeMenu();
  var tab = {
    id: ++state.seq,
    title: 'Tab baru',
    url: '',
    favicon: '',
    loading: false,
    showStart: true,
    error: null,
    wv: null,
    zoom: 1
  };
  state.tabs.push(tab);
  setActive(tab.id);
  updateStats();
  if (url) {
    navigate(tab, url);
  } else if (focus !== false) {
    setTimeout(function() { if (state.activeId === tab.id) els.startInput.focus(); }, 60);
  }
  return tab;
}

function closeTab(id) {
  var targetId = id || state.activeId;
  var index = -1;
  for (var i = 0; i < state.tabs.length; i++) {
    if (state.tabs[i].id === targetId) index = i;
  }
  if (index < 0) return;
  if (targetId === state.activeId && findState.open) closeFind();
  var tab = state.tabs[index];
  if (tab.url && (tab.url.indexOf('http://') === 0 || tab.url.indexOf('https://') === 0)) {
    state.closed.unshift({ url: tab.url, title: tab.title });
    state.closed = state.closed.slice(0, 10);
  }
  state.tabs.splice(index, 1);
  try { tab.wv.stop(); } catch (error) {}
  try { tab.wv.remove(); } catch (error) {}
  if (!state.tabs.length) {
    newTab();
    return;
  }
  if (state.activeId === targetId) {
    var next = state.tabs[Math.min(index, state.tabs.length - 1)];
    setActive(next.id);
  } else {
    renderTabs();
    updateStats();
  }
}

function reopenClosed() {
  var entry = state.closed.shift();
  if (entry) newTab(entry.url);
  else showToast('Tidak ada tab yang baru ditutup');
}

function cycleTab(direction) {
  if (!state.tabs.length) return;
  var index = 0;
  for (var i = 0; i < state.tabs.length; i++) {
    if (state.tabs[i].id === state.activeId) index = i;
  }
  var next = (index + direction + state.tabs.length) % state.tabs.length;
  setActive(state.tabs[next].id);
}

function goHome() {
  var tab = activeTab();
  if (!tab) {
    newTab();
    return;
  }
  try { tab.wv.stop(); } catch (error) {}
  tab.showStart = true;
  tab.error = null;
  tab.loading = false;
  tab.url = '';
  tab.favicon = '';
  tab.title = 'Tab baru';
  closeFind();
  closePanel();
  closeMenu();
  els.start.hidden = false;
  els.errorPage.hidden = true;
  $$('webview', els.webviews).forEach(function(wv) { wv.classList.remove('is-active'); });
  renderStart();
  renderTabs();
  syncChrome(true);
  updateStats();
  updateLoading();
  document.title = 'Tab baru — Nusa Browser';
  setRailActive('home');
  setTimeout(function() { els.startInput.focus(); }, 30);
}

function createWebview(tab, url) {
  var wv = document.createElement('webview');
  wv.setAttribute('partition', 'persist:nusa');
  wv.setAttribute('allowpopups', '');
  wv.setAttribute('webpreferences', 'contextIsolation=yes,nodeIntegration=no,sandbox=yes');
  wv.setAttribute('src', 'about:blank');
  tab.pendingUrl = url;
  if (tab.id === state.activeId) wv.classList.add('is-active');
  tab.wv = wv;
  attachWebview(tab, wv);
  els.webviews.appendChild(wv);
  return wv;
}

function navigate(tab, input) {
  if (!tab) return false;
  var url = typeof input === 'string' ? toURL(input) : cleanHttp(input);
  if (!url) return false;
  closeFind();
  closeMenu();
  tab.error = null;
  tab.showStart = false;
  tab.loading = true;
  if (tab.url !== url) tab.favicon = '';
  if (!tab.title || tab.title === 'Tab baru') tab.title = hostOf(url);
  tab.url = url;
  if (!tab.wv) {
    createWebview(tab, url);
  } else {
    try {
      var pending = tab.wv.loadURL(url);
      if (pending && typeof pending.catch === 'function') pending.catch(function() {});
    } catch (error) {
      showError(tab, { code: 0, description: String(error && error.message || 'Navigasi gagal'), url: url });
    }
  }
  if (tab.id === state.activeId) {
    els.start.hidden = true;
    els.errorPage.hidden = true;
    $$('webview', els.webviews).forEach(function(wv) {
      wv.classList.toggle('is-active', wv === tab.wv);
    });
    els.address.value = url;
    els.address.title = url;
    if (document.activeElement === els.address) els.address.blur();
    syncChrome();
  }
  renderTabs();
  updateLoading();
  updateStats();
  if (tab.id === state.activeId) setRailActive(state.panel || null);
  return true;
}

function attachWebview(tab, wv) {
  wv.addEventListener('did-start-loading', function() {
    tab.loading = true;
    renderTabs();
    if (tab.id === state.activeId) updateLoading();
    closeMenu();
  });

  wv.addEventListener('did-stop-loading', function() {
    tab.loading = false;
    if (!tab.url) {
      var current = tryCall(wv, 'getURL');
      if (current) tab.url = current;
    }
    if (tab.id === state.activeId) {
      updateLoading();
      syncChrome();
    }
    renderTabs();
    if (tab.id === state.activeId && !findState.open && !state.panel && !state.menuOpen) {
      if (document.activeElement === document.body) {
        setTimeout(function() { try { wv.focus(); } catch (error) {} }, 20);
      }
    }
  });

  wv.addEventListener('did-navigate', function(event) {
    var url = cleanHttp(event.url);
    if (url) handleNavigated(tab, url);
  });

  wv.addEventListener('did-navigate-in-page', function(event) {
    if (event.isMainFrame === false) return;
    var url = cleanHttp(event.url);
    if (url) handleNavigated(tab, url);
  });

  wv.addEventListener('page-title-updated', function(event) {
    if (tab.error) return;
    var title = String(event.title || '').trim();
    tab.title = title || hostOf(tab.url) || 'Tanpa judul';
    patchHistoryRecord(tab.url, { title: tab.title });
    renderTabs();
    if (tab.id === state.activeId) document.title = tab.title + ' — Nusa Browser';
  });

  wv.addEventListener('page-favicon-updated', function(event) {
    var favicons = event.favicons || [];
    tab.favicon = favicons.length ? favicons[0] : '';
    patchHistoryRecord(tab.url, { favicon: tab.favicon });
    renderTabs();
  });

  wv.addEventListener('dom-ready', function() {
    if (tab.pendingUrl) {
      var pendingUrl = tab.pendingUrl;
      tab.pendingUrl = null;
      try {
        var pending = wv.loadURL(pendingUrl);
        if (pending && typeof pending.catch === 'function') pending.catch(function() {});
      } catch (error) {
        showError(tab, { code: 0, description: String(error && error.message || 'Navigasi gagal'), url: pendingUrl });
      }
    }
    if (tab.id === state.activeId) syncChrome();
  });

  wv.addEventListener('did-fail-load', function(event) {
    if (event.errorCode === -3) return;
    if (event.isMainFrame === false) return;
    tab.loading = false;
    tab.url = event.validatedURL || tab.url;
    tab.error = {
      code: event.errorCode,
      description: event.errorDescription || 'Halaman tidak dapat dibuka',
      url: tab.url
    };
    tab.showStart = false;
    tab.title = 'Tidak dapat dibuka';
    tab.favicon = '';
    if (tab.id === state.activeId) {
      closeFind();
      els.start.hidden = true;
      els.errorPage.hidden = false;
      $$('webview', els.webviews).forEach(function(view) { view.classList.remove('is-active'); });
      renderError(tab.error);
      syncChrome(true);
      updateLoading();
      document.title = 'Tidak dapat dibuka — Nusa Browser';
    }
    renderTabs();
  });

  wv.addEventListener('found-in-page', function(event) {
    if (tab.id !== state.activeId || !findState.open) return;
    var result = event.result || {};
    var matches = Number(result.matches) || 0;
    var active = Number(result.activeMatchOrdinal) || 0;
    els.findCount.textContent = active + '/' + matches;
  });

  wv.addEventListener('render-process-gone', function() {
    tab.error = { code: -1, description: 'Proses halaman berhenti. Muat ulang untuk melanjutkan.', url: tab.url };
    tab.loading = false;
    if (tab.id === state.activeId) {
      els.start.hidden = true;
      els.errorPage.hidden = false;
      $$('webview', els.webviews).forEach(function(view) { view.classList.remove('is-active'); });
      renderError(tab.error);
      syncChrome(true);
    }
    renderTabs();
    updateLoading();
  });

  wv.addEventListener('enter-html-full-screen', function() {
    if (tab.id !== state.activeId) return;
    closePanel();
    closeMenu();
    closeFind();
    document.body.classList.add('is-web-fullscreen');
  });

  wv.addEventListener('leave-html-full-screen', function() {
    document.body.classList.remove('is-web-fullscreen');
  });

  wv.addEventListener('focus', closeMenu);
}

function handleNavigated(tab, url) {
  if (!url) return;
  if (tab.url !== url) tab.favicon = '';
  tab.url = url;
  tab.showStart = false;
  tab.error = null;
  tab.loading = false;
  if (!tab.title || tab.title === 'Tab baru') tab.title = hostOf(url);
  if (tab.id === state.activeId) {
    closeFind();
    els.start.hidden = true;
    els.errorPage.hidden = true;
    $$('webview', els.webviews).forEach(function(wv) {
      wv.classList.toggle('is-active', wv === tab.wv);
    });
    syncChrome();
    document.title = tab.title + ' — Nusa Browser';
  }
  recordVisit(url, tab.title, tab.favicon);
  renderTabs();
  updateStats();
  updateLoading();
  if (tab.id === state.activeId) setRailActive(state.panel || null);
}

function recordVisit(url, title, favicon) {
  if (!url || (url.indexOf('http://') !== 0 && url.indexOf('https://') !== 0)) return;
  var now = Date.now();
  var last = state.history[0];
  if (last && last.url === url && now - last.ts < 60000) {
    last.ts = now;
    if (title) last.title = title;
    if (favicon) last.favicon = favicon;
  } else {
    state.history.unshift({
      url: url,
      title: title || hostOf(url),
      favicon: favicon || '',
      ts: now
    });
    state.history = state.history.slice(0, 400);
  }
  store.set('history', state.history);
  if (!els.start.hidden) renderRecent();
  updateStats();
}

function patchHistoryRecord(url, patch) {
  if (!url) return;
  for (var i = 0; i < state.history.length; i++) {
    if (state.history[i].url === url && Date.now() - state.history[i].ts < 120000) {
      Object.assign(state.history[i], patch);
      store.set('history', state.history);
      if (!els.start.hidden) renderRecent();
      return;
    }
  }
}

function isBookmarked(url) {
  return !!url && state.bookmarks.some(function(item) { return item.url === url; });
}

function toggleBookmark() {
  var tab = activeTab();
  if (!tab || tab.showStart || tab.error || !tab.url) {
    showToast('Buka halaman dulu untuk menyimpannya');
    return;
  }
  var index = -1;
  for (var i = 0; i < state.bookmarks.length; i++) {
    if (state.bookmarks[i].url === tab.url) index = i;
  }
  if (index >= 0) {
    state.bookmarks.splice(index, 1);
    showToast('Bookmark dihapus');
  } else {
    state.bookmarks.unshift({
      url: tab.url,
      title: tab.title || hostOf(tab.url),
      favicon: tab.favicon || '',
      ts: Date.now()
    });
    showToast('Ditambahkan ke bookmark');
  }
  store.set('bookmarks', state.bookmarks);
  updateStats();
  syncChrome();
  if (state.panel === 'bookmarks') renderPanel();
}

function renderStart() {
  renderShortcuts();
  renderRecent();
  updateStats();
}

function renderShortcuts() {
  if (!state.shortcuts.length) {
    els.shortcuts.innerHTML = '<div class="shortcuts-empty"><span>Belum ada pintasan. Tambahkan halaman yang sering kamu buka.</span><button class="text-btn" data-open-settings="shortcuts">Atur pintasan</button></div>';
    return;
  }
  var html = '';
  state.shortcuts.forEach(function(shortcut) {
    var host = hostOf(shortcut.url);
    html += '<button class="shortcut" data-url="' + esc(shortcut.url) + '" title="' + esc(shortcut.name + ' — ' + host) + '">';
    html += '<span class="shortcut-mark" style="--tile:' + safeColor(shortcut.color) + '">' + esc(shortcut.mark || initialOf(shortcut.name)) + '</span>';
    html += '<span class="shortcut-meta"><b>' + esc(shortcut.name) + '</b><small>' + esc(host) + '</small></span>';
    html += '</button>';
  });
  els.shortcuts.innerHTML = html;
}

function renderRecent() {
  var items = state.history.slice(0, 5);
  if (!items.length) {
    els.recentList.innerHTML = '<p class="recent-empty">Belum ada riwayat. Halaman yang kamu buka akan muncul di sini.</p>';
    return;
  }
  var html = '';
  items.forEach(function(item) {
    html += '<button class="recent-item" data-url="' + esc(item.url) + '" title="' + esc(item.title) + '">';
    html += iconMarkup(item.favicon, initialOf(item.title || hostOf(item.url)), 'recent');
    html += '<span class="recent-title">' + esc(item.title) + '</span>';
    html += '<span class="recent-time">' + esc(shortTime(item.ts)) + '</span>';
    html += '</button>';
  });
  els.recentList.innerHTML = html;
  hydrateFavicons(els.recentList);
}

function renderClock() {
  var now = new Date();
  els.clock.textContent = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  els.date.textContent = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now);
}

function renderError(error) {
  var code = error && error.code;
  var title = 'Halaman tidak dapat dibuka';
  var description = error && error.description ? error.description : 'Periksa koneksi internet atau alamatnya, lalu coba lagi.';
  if (code === -105 || code === -137) {
    title = 'Alamat tidak ditemukan';
    description = 'Domain ini tidak bisa ditemukan. Periksa ejaan alamat atau koneksi internet.';
  } else if (code === -106) {
    title = 'Tidak ada koneksi';
    description = 'Perangkat sedang offline. Sambungkan internet lalu coba lagi.';
  } else if (code === -102) {
    title = 'Koneksi ditolak';
    description = 'Server menolak koneksi. Alamat mungkin salah atau layanan sedang mati.';
  } else if (code === -118) {
    title = 'Koneksi terlalu lama';
    description = 'Server tidak merespons tepat waktu. Coba lagi beberapa saat lagi.';
  } else if (code === -201 || code === -202 || code === -200) {
    title = 'Sertifikat situs bermasalah';
    description = 'Nusa tidak melanjutkan karena koneksi ini tidak aman. Periksa alamat dan sertifikat situs.';
  } else if (code === -1) {
    title = 'Halaman berhenti';
  }
  els.errorTitle.textContent = title;
  els.errorDesc.textContent = description;
  els.errorUrl.textContent = error && error.url ? error.url : '—';
}

function showError(tab, error) {
  tab.error = error;
  tab.loading = false;
  tab.showStart = false;
  tab.title = 'Tidak dapat dibuka';
  tab.favicon = '';
  if (tab.id === state.activeId) {
    els.start.hidden = true;
    els.errorPage.hidden = false;
    $$('webview', els.webviews).forEach(function(wv) { wv.classList.remove('is-active'); });
    renderError(error);
    syncChrome(true);
  }
  renderTabs();
  updateLoading();
}

function goBack() {
  var tab = activeTab();
  if (tab && tab.wv && tryCall(tab.wv, 'canGoBack')) tab.wv.goBack();
}

function goForward() {
  var tab = activeTab();
  if (tab && tab.wv && tryCall(tab.wv, 'canGoForward')) tab.wv.goForward();
}

function reloadActive() {
  var tab = activeTab();
  if (!tab) return;
  if (tab.error) {
    navigate(tab, tab.error.url || tab.url);
    return;
  }
  if (!tab.wv || tab.showStart) return;
  if (tab.loading) {
    try { tab.wv.stop(); } catch (error) {}
  } else {
    try { tab.wv.reload(); } catch (error) {}
  }
}

function zoomActive(delta) {
  var tab = activeTab();
  if (!tab || !tab.wv || tab.showStart) {
    showToast('Buka halaman dulu untuk mengatur ukuran');
    return;
  }
  if (delta === null) tab.zoom = 1;
  else tab.zoom = Math.min(2, Math.max(0.5, tab.zoom + delta));
  try { tab.wv.setZoomFactor(tab.zoom); } catch (error) {}
  showToast('Ukuran halaman ' + Math.round(tab.zoom * 100) + '%');
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function() { els.toast.hidden = true; }, 2800);
}

function closeMenu() {
  state.menuOpen = false;
  els.menu.hidden = true;
  els.menuBtn.setAttribute('aria-expanded', 'false');
}

function toggleMenu() {
  state.menuOpen = !state.menuOpen;
  els.menu.hidden = !state.menuOpen;
  els.menuBtn.setAttribute('aria-expanded', String(state.menuOpen));
  if (state.menuOpen) {
    closePanel();
    closeFind();
  }
}

function closeFind() {
  if (findState.open) {
    var tab = activeTab();
    try { if (tab && tab.wv) tab.wv.stopFindInPage('clearSelection'); } catch (error) {}
  }
  findState.open = false;
  els.findbar.hidden = true;
  els.findInput.value = '';
  els.findCount.textContent = '0/0';
}

function openFind() {
  var tab = activeTab();
  if (!tab || !tab.wv || tab.showStart || tab.error) {
    showToast('Buka halaman dulu untuk mencari');
    return;
  }
  closePanel();
  closeMenu();
  findState.open = true;
  els.findbar.hidden = false;
  setTimeout(function() {
    els.findInput.focus();
    els.findInput.select();
    if (els.findInput.value) runFind(true, false);
  }, 20);
}

function runFind(forward, findNext) {
  var tab = activeTab();
  if (!tab || !tab.wv || !findState.open) return;
  var query = els.findInput.value;
  if (!query) {
    try { tab.wv.stopFindInPage('clearSelection'); } catch (error) {}
    els.findCount.textContent = '0/0';
    return;
  }
  try { tab.wv.findInPage(query, { forward: forward, findNext: findNext }); } catch (error) {}
}

function setPanelQuery(value) {
  state.panelQuery = value;
  renderPanel();
}

function openPanel(name) {
  if (!name) return;
  state.panel = name;
  state.panelQuery = '';
  closeMenu();
  closeFind();
  els.panel.hidden = false;
  els.panelScrim.hidden = false;
  els.panelEyebrow.textContent = name === 'settings' ? 'preferensi' : (name === 'downloads' ? 'berkas' : 'koleksi');
  els.panelTitle.textContent = name === 'bookmarks' ? 'Bookmark' : name === 'history' ? 'Riwayat' : name === 'downloads' ? 'Unduhan' : 'Pengaturan';
  renderPanel();
  setRailActive(name);
  if (name === 'bookmarks' || name === 'history') {
    setTimeout(function() {
      var search = $('#panel-query');
      if (search && state.panel === name) search.focus();
    }, 40);
  }
}

function closePanel() {
  if (!state.panel) return;
  state.panel = null;
  state.panelQuery = '';
  els.panel.hidden = true;
  els.panelScrim.hidden = true;
  var tab = activeTab();
  setRailActive(tab && tab.showStart ? 'home' : null);
  if (tab && tab.wv && !tab.showStart && !tab.error) setTimeout(function() { try { tab.wv.focus(); } catch (error) {} }, 20);
}

function emptyState(iconName, title, text) {
  return '<div class="empty-state"><div class="empty-icon">' + icon(iconName) + '</div><b>' + esc(title) + '</b><p>' + esc(text) + '</p></div>';
}

function panelSearch(placeholder) {
  return '<div class="panel-tools"><label class="panel-search">' + icon('search') + '<input id="panel-query" type="text" value="' + esc(state.panelQuery) + '" placeholder="' + esc(placeholder) + '" autocomplete="off" spellcheck="false"></label></div>';
}

function bookmarkItem(item) {
  return '<div class="list-item">' +
    iconMarkup(item.favicon, initialOf(item.title || hostOf(item.url)), 'list') +
    '<button class="list-main" data-nav="' + esc(item.url) + '" title="' + esc(item.url) + '"><span class="list-title">' + esc(item.title) + '</span><span class="list-url">' + esc(hostOf(item.url)) + '</span></button>' +
    '<div class="list-actions"><button class="mini-btn danger" data-action="bookmark-remove" data-url="' + esc(item.url) + '" title="Hapus bookmark" aria-label="Hapus bookmark">' + icon('trash') + '</button></div>' +
    '</div>';
}

function historyItem(item) {
  return '<div class="list-item">' +
    iconMarkup(item.favicon, initialOf(item.title || hostOf(item.url)), 'list') +
    '<button class="list-main" data-nav="' + esc(item.url) + '" title="' + esc(item.url) + '"><span class="list-title">' + esc(item.title) + '</span><span class="list-url">' + esc(hostOf(item.url)) + ' · ' + esc(formatTime(item.ts)) + '</span></button>' +
    '</div>';
}

function downloadItem(item) {
  var percent = item.total > 0 ? Math.min(100, Math.max(0, Math.round(item.received / item.total * 100))) : 0;
  var isDone = item.state === 'completed';
  var isFailed = item.state === 'interrupted' || item.state === 'cancelled';
  var statusClass = isDone ? 'done' : isFailed ? 'fail' : '';
  var status = '';
  if (item.state === 'progressing') {
    status = '<div class="dl-bar"><i style="width:' + Math.max(3, percent) + '%"></i></div><span class="dl-state">' + formatBytes(item.received) + (item.total ? ' / ' + formatBytes(item.total) : '') + '</span>';
  } else if (isDone) {
    status = '<span class="dl-state done">Selesai · ' + formatBytes(item.total || item.received) + '</span>';
  } else if (item.state === 'interrupted') {
    status = '<span class="dl-state fail">Terhenti · ' + formatBytes(item.received) + '</span>';
  } else {
    status = '<span class="dl-state fail">Dibatalkan</span>';
  }
  var actions = '';
  if (isDone) {
    actions += '<button class="mini-btn" data-action="dl-open" data-id="' + esc(item.id) + '" title="Buka file" aria-label="Buka file">' + icon('external') + '</button>';
    actions += '<button class="mini-btn" data-action="dl-reveal" data-id="' + esc(item.id) + '" title="Tampilkan di folder" aria-label="Tampilkan di folder">' + icon('folder') + '</button>';
  } else if (item.state === 'progressing') {
    actions += '<button class="mini-btn danger" data-action="dl-cancel" data-id="' + esc(item.id) + '" title="Batalkan unduhan" aria-label="Batalkan unduhan">' + icon('x') + '</button>';
  }
  return '<div class="list-item">' +
    '<span class="list-icon">' + icon('download') + '</span>' +
    '<div class="list-main" title="' + esc(item.path || item.filename) + '"><span class="list-title">' + esc(item.filename) + '</span><span class="list-url">' + esc(hostOf(item.url)) + '</span>' + status + '</div>' +
    '<div class="list-actions" style="opacity:1">' + actions + '</div>' +
    '</div>';
}

function aboutMeta() {
  if (!appInfo) return 'Memuat informasi aplikasi...';
  var platform = appInfo.platform === 'win32' ? 'Windows' : appInfo.platform;
  return 'Electron ' + appInfo.electron + ' · Chromium ' + appInfo.chrome + ' · ' + platform;
}

function settingsShortcuts() {
  var rows = '';
  state.shortcuts.forEach(function(shortcut, index) {
    rows += '<div class="list-item">' +
      '<span class="shortcut-mark" style="--tile:' + safeColor(shortcut.color) + '">' + esc(shortcut.mark || initialOf(shortcut.name)) + '</span>' +
      '<div class="list-main"><span class="list-title">' + esc(shortcut.name) + '</span><span class="list-url">' + esc(hostOf(shortcut.url)) + '</span></div>' +
      '<div class="list-actions" style="opacity:1"><button class="mini-btn danger" data-action="shortcut-remove" data-index="' + index + '" title="Hapus pintasan" aria-label="Hapus pintasan">' + icon('trash') + '</button></div>' +
      '</div>';
  });
  if (!rows) rows = '<p class="empty-note">Belum ada pintasan di beranda.</p>';
  return rows;
}

function renderPanel() {
  if (!state.panel) return;
  var scrollTop = els.panelBody.scrollTop;
  var activeElement = document.activeElement;
  var hadSearch = activeElement && activeElement.id === 'panel-query';
  var selectionStart = hadSearch ? activeElement.selectionStart : 0;
  var selectionEnd = hadSearch ? activeElement.selectionEnd : 0;
  var panel = state.panel;
  var html = '';

  if (panel === 'bookmarks') {
    var bookmarkQuery = state.panelQuery.trim().toLowerCase();
    var bookmarks = state.bookmarks.filter(function(item) {
      return !bookmarkQuery || item.title.toLowerCase().indexOf(bookmarkQuery) >= 0 || item.url.toLowerCase().indexOf(bookmarkQuery) >= 0;
    });
    var tab = activeTab();
    var canSave = tab && !tab.showStart && !tab.error && tab.url;
    var alreadySaved = canSave && isBookmarked(tab.url);
    html += panelSearch('Cari bookmark...');
    if (canSave) {
      html += '<button class="wide-btn" data-action="bookmark-current">' + icon('star') + (alreadySaved ? 'Hapus halaman ini dari bookmark' : 'Simpan halaman ini ke bookmark') + '</button>';
    }
    html += '<p class="panel-label">' + bookmarks.length + ' bookmark' + (bookmarkQuery ? ' ditemukan' : '') + '</p>';
    html += bookmarks.length ? bookmarks.map(bookmarkItem).join('') : emptyState('star', bookmarkQuery ? 'Tidak ada yang cocok' : 'Belum ada bookmark', bookmarkQuery ? 'Coba kata kunci lain atau hapus filter.' : 'Halaman favoritmu akan tersimpan di sini.');
    if (state.bookmarks.length) html += '<div class="panel-footer"><button class="wide-btn danger" data-action="clear-bookmarks">' + icon('trash') + 'Hapus semua bookmark</button></div>';
  } else if (panel === 'history') {
    var historyQuery = state.panelQuery.trim().toLowerCase();
    var historyItems = state.history.filter(function(item) {
      return !historyQuery || item.title.toLowerCase().indexOf(historyQuery) >= 0 || item.url.toLowerCase().indexOf(historyQuery) >= 0;
    });
    html += panelSearch('Cari riwayat...');
    if (!historyItems.length) {
      html += emptyState('clock', historyQuery ? 'Tidak ada yang cocok' : 'Riwayat masih kosong', historyQuery ? 'Coba kata kunci lain.' : 'Setiap halaman yang kamu buka akan muncul di sini.');
    } else {
      var currentGroup = '';
      historyItems.forEach(function(item) {
        var group = dayLabel(item.ts);
        if (group !== currentGroup) {
          html += '<p class="panel-label">' + esc(group) + '</p>';
          currentGroup = group;
        }
        html += historyItem(item);
      });
    }
    if (state.history.length) html += '<div class="panel-footer"><button class="wide-btn danger" data-action="clear-history">' + icon('trash') + 'Hapus seluruh riwayat</button></div>';
  } else if (panel === 'downloads') {
    var running = state.downloads.filter(function(item) { return item.state === 'progressing'; }).length;
    html += '<p class="panel-label">' + (running ? running + ' unduhan berjalan' : state.downloads.length ? state.downloads.length + ' file tercatat' : 'belum ada unduhan') + '</p>';
    html += state.downloads.length ? state.downloads.map(downloadItem).join('') : emptyState('download', 'Belum ada unduhan', 'File yang kamu unduh dari halaman akan muncul di sini.');
    var clearable = state.downloads.some(function(item) { return item.state !== 'progressing'; });
    if (clearable) html += '<div class="panel-footer"><button class="wide-btn danger" data-action="clear-downloads">' + icon('trash') + 'Bersihkan daftar unduhan</button></div>';
  } else if (panel === 'settings') {
    html += '<section class="settings-section"><p class="settings-label">Tampilan</p><div class="segmented">' +
      '<button data-action="theme" data-theme="dark" class="' + (state.theme === 'dark' ? 'is-active' : '') + '">' + icon('moon') + 'Gelap</button>' +
      '<button data-action="theme" data-theme="light" class="' + (state.theme === 'light' ? 'is-active' : '') + '">' + icon('sun') + 'Terang</button>' +
      '</div></section>';
    var options = '';
    Object.keys(ENGINES).forEach(function(key) {
      options += '<option value="' + key + '"' + (state.engine === key ? ' selected' : '') + '>' + esc(ENGINES[key].label) + '</option>';
    });
    html += '<section class="settings-section"><p class="settings-label">Mesin pencari</p><select class="select" id="engine-select">' + options + '</select></section>';
    html += '<section class="settings-section"><p class="settings-label">Data lokal</p>' +
      '<div class="settings-row"><span>DNS browser</span><span class="setting-note">Mengikuti sistem</span></div>' +
      '<div class="settings-row"><span>Riwayat</span><span class="setting-note">' + state.history.length + ' entri</span></div>' +
      '<div class="settings-row"><span>Bookmark</span><span class="setting-note">' + state.bookmarks.length + ' tersimpan</span></div>' +
      '<button class="wide-btn danger" data-action="clear-history">' + icon('trash') + 'Hapus riwayat</button>' +
      '<button class="wide-btn danger" data-action="clear-bookmarks">' + icon('trash') + 'Hapus semua bookmark</button>' +
      '<button class="wide-btn danger" data-action="clear-downloads">' + icon('trash') + 'Bersihkan daftar unduhan</button>' +
      '</section>';
    html += '<section class="settings-section" id="shortcut-settings"><p class="settings-label">Pintasan beranda</p>' + settingsShortcuts() +
      '<button class="wide-btn" data-action="shortcut-add">' + icon('plus') + 'Tambah halaman ini</button>' +
      '<button class="wide-btn" data-action="shortcut-reset">' + icon('reload') + 'Pulihkan pintasan bawaan</button>' +
      '</section>';
    html += '<section class="settings-section"><p class="settings-label">Pintasan papan tombol</p>' +
      '<div class="settings-row"><span>Tab baru</span><kbd>Ctrl T</kbd></div>' +
      '<div class="settings-row"><span>Cari di halaman</span><kbd>Ctrl F</kbd></div>' +
      '<div class="settings-row"><span>Fokus alamat</span><kbd>Ctrl L</kbd></div>' +
      '<div class="settings-row"><span>Bookmark</span><kbd>Ctrl D</kbd></div>' +
      '<div class="settings-row"><span>Unduhan</span><kbd>Ctrl J</kbd></div>' +
      '</section>';
    html += '<section class="settings-section"><p class="settings-label">Tentang</p><div class="about-card"><span class="about-mark">N</span><div><b>Nusa Browser</b><small id="about-version">v' + esc(appInfo ? appInfo.version : '0.1.0') + ' · lokal</small></div></div><div class="about-meta" id="about-meta">' + esc(aboutMeta()) + '</div></section>';
  }

  els.panelBody.innerHTML = html;
  hydrateFavicons(els.panelBody);
  els.panelBody.scrollTop = scrollTop;
  if (hadSearch) {
    var input = $('#panel-query');
    if (input) {
      input.focus();
      try { input.setSelectionRange(selectionStart, selectionEnd); } catch (error) {}
    }
  }
}

function addCurrentShortcut() {
  var tab = activeTab();
  if (!tab || tab.showStart || tab.error || !tab.url) {
    showToast('Buka halaman dulu untuk dijadikan pintasan');
    return;
  }
  if (state.shortcuts.some(function(item) { return item.url === tab.url; })) {
    showToast('Halaman ini sudah ada di pintasan');
    return;
  }
  if (state.shortcuts.length >= 12) state.shortcuts.length = 11;
  state.shortcuts.push({
    name: (tab.title || hostOf(tab.url)).slice(0, 32),
    url: tab.url,
    mark: initialOf(tab.title || hostOf(tab.url)),
    color: TILE_COLORS[state.shortcuts.length % TILE_COLORS.length]
  });
  store.set('shortcuts', state.shortcuts);
  renderStart();
  renderPanel();
  showToast('Pintasan ditambahkan');
}

function resetShortcuts() {
  if (!confirm('Pulihkan pintasan beranda ke bawaan?')) return;
  state.shortcuts = DEFAULT_SHORTCUTS.map(normalizeShortcut).filter(Boolean);
  store.set('shortcuts', state.shortcuts);
  renderStart();
  renderPanel();
  showToast('Pintasan dipulihkan');
}

function clearHistory() {
  if (!confirm('Hapus seluruh riwayat browser?')) return;
  state.history = [];
  store.set('history', state.history);
  updateStats();
  renderPanel();
  renderRecent();
  showToast('Riwayat dihapus');
}

function clearBookmarks() {
  if (!confirm('Hapus semua bookmark?')) return;
  state.bookmarks = [];
  store.set('bookmarks', state.bookmarks);
  updateStats();
  syncChrome();
  renderPanel();
  showToast('Bookmark dihapus');
}

function clearDownloads() {
  if (!window.nusa || !window.nusa.downloads) return;
  window.nusa.downloads.clear().then(function(list) {
    state.downloads = cleanDownloads(list);
    renderDownloadDot();
    renderPanel();
    showToast('Daftar unduhan dibersihkan');
  }).catch(function() { showToast('Gagal membersihkan unduhan'); });
}

function renderDownloadDot() {
  var running = state.downloads.some(function(item) { return item.state === 'progressing'; });
  els.downloadDot.hidden = !running;
  els.railDownloadDot.hidden = !running;
}

function upsertDownload(item, notify) {
  if (!item || !item.id) return;
  var index = -1;
  for (var i = 0; i < state.downloads.length; i++) {
    if (state.downloads[i].id === item.id) index = i;
  }
  var previous = index >= 0 ? state.downloads[index] : null;
  if (index >= 0) state.downloads[index] = item;
  else state.downloads.unshift(item);
  state.downloads.sort(function(a, b) { return (b.startedAt || 0) - (a.startedAt || 0); });
  renderDownloadDot();
  if (state.panel === 'downloads') renderPanel();
  if (notify && downloadsReady) {
    if (item.state === 'completed' && (!previous || previous.state !== 'completed')) showToast('Selesai diunduh: ' + item.filename);
    else if (item.state === 'interrupted' && (!previous || previous.state !== 'interrupted')) showToast('Unduhan terhenti: ' + item.filename);
  }
}

function bindDownloads() {
  if (!window.nusa || !window.nusa.downloads) return;
  window.nusa.downloads.list().then(function(list) {
    state.downloads = cleanDownloads(list);
    downloadsReady = true;
    renderDownloadDot();
    if (state.panel === 'downloads') renderPanel();
  }).catch(function() { downloadsReady = true; });
  window.nusa.downloads.onUpdate(function(item) { upsertDownload(item, true); });
}

function refreshInfo() {
  if (!window.nusa || !window.nusa.info) return;
  window.nusa.info().then(function(info) {
    appInfo = info;
    if (els.startVersion) els.startVersion.textContent = 'v' + info.version;
    var aboutVersion = $('#about-version');
    if (aboutVersion) aboutVersion.textContent = 'v' + info.version + ' · lokal';
    var meta = $('#about-meta');
    if (meta) meta.textContent = aboutMeta();
  }).catch(function() {});
}

function runCommand(command) {
  if (!command) return;
  closeMenu();
  if (command === 'new-tab') newTab();
  else if (command === 'close-tab') closeTab();
  else if (command === 'reopen-tab') reopenClosed();
  else if (command === 'focus-address') focusAddress();
  else if (command === 'reload') reloadActive();
  else if (command === 'back') goBack();
  else if (command === 'forward') goForward();
  else if (command === 'find') openFind();
  else if (command === 'bookmark') toggleBookmark();
  else if (command === 'history') openPanel('history');
  else if (command === 'bookmarks-panel') openPanel('bookmarks');
  else if (command === 'downloads') openPanel('downloads');
  else if (command === 'settings') openPanel('settings');
  else if (command === 'next-tab') cycleTab(1);
  else if (command === 'prev-tab') cycleTab(-1);
  else if (command === 'zoom-in') zoomActive(0.1);
  else if (command === 'zoom-out') zoomActive(-0.1);
  else if (command === 'zoom-reset') zoomActive(null);
}

function focusAddress() {
  closePanel();
  closeMenu();
  els.address.focus();
  els.address.select();
}

function bindChrome() {
  els.brand.addEventListener('click', goHome);
  els.home.addEventListener('click', goHome);
  els.newTab.addEventListener('click', function() { newTab(); });
  els.back.addEventListener('click', goBack);
  els.forward.addEventListener('click', goForward);
  els.reload.addEventListener('click', reloadActive);
  els.bookmark.addEventListener('click', toggleBookmark);
  els.omnibox.addEventListener('submit', function(event) {
    event.preventDefault();
    var tab = activeTab();
    if (tab) navigate(tab, els.address.value);
  });
  els.address.addEventListener('focus', function() { els.address.select(); });
  els.address.addEventListener('keydown', function(event) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      els.address.blur();
      syncChrome(true);
    }
  });
  els.downloadsBtn.addEventListener('click', function() { openPanel('downloads'); });
  els.menuBtn.addEventListener('click', function(event) {
    event.stopPropagation();
    toggleMenu();
  });
  els.menu.addEventListener('click', function(event) {
    var target = event.target.closest('[data-command]');
    if (!target) return;
    runCommand(target.getAttribute('data-command'));
  });
  document.addEventListener('click', function(event) {
    if (!state.menuOpen) return;
    if (event.target.closest('#menu') || event.target.closest('#menu-btn')) return;
    closeMenu();
  });
  els.errorRetry.addEventListener('click', function() {
    var tab = activeTab();
    if (!tab) return;
    if (tab.error && tab.error.url) navigate(tab, tab.error.url);
    else if (tab.wv) try { tab.wv.reload(); } catch (error) {}
  });
  els.errorHome.addEventListener('click', goHome);
  els.panelScrim.addEventListener('click', closePanel);
  els.panelClose.addEventListener('click', closePanel);
}

function bindTabs() {
  els.tabs.addEventListener('click', function(event) {
    var close = event.target.closest('[data-close]');
    if (close) {
      event.stopPropagation();
      closeTab(Number(close.getAttribute('data-close')));
      return;
    }
    var tab = event.target.closest('[data-tab]');
    if (tab) setActive(Number(tab.getAttribute('data-tab')));
  });
  els.tabs.addEventListener('auxclick', function(event) {
    if (event.button !== 1) return;
    var tab = event.target.closest('[data-tab]');
    if (tab) {
      event.preventDefault();
      closeTab(Number(tab.getAttribute('data-tab')));
    }
  });
  els.tabs.addEventListener('keydown', function(event) {
    var tab = event.target.closest('[data-tab]');
    if (!tab) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setActive(Number(tab.getAttribute('data-tab')));
    }
  });
}

function bindStart() {
  els.startSearch.addEventListener('submit', function(event) {
    event.preventDefault();
    var tab = activeTab();
    if (!tab) return;
    if (navigate(tab, els.startInput.value)) els.startInput.value = '';
  });
  els.start.addEventListener('click', function(event) {
    var nav = event.target.closest('[data-url]');
    if (nav) {
      event.preventDefault();
      navigate(activeTab(), nav.getAttribute('data-url'));
      return;
    }
    var panel = event.target.closest('[data-open-panel]');
    if (panel) {
      openPanel(panel.getAttribute('data-open-panel'));
      return;
    }
    if (event.target.closest('[data-open-settings]') || event.target.closest('#edit-shortcuts')) {
      openPanel('settings');
      setTimeout(function() {
        var section = $('#shortcut-settings');
        if (section) section.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 80);
    }
  });
}

function bindRail() {
  els.rail.addEventListener('click', function(event) {
    var button = event.target.closest('[data-panel]');
    if (!button) return;
    var name = button.getAttribute('data-panel');
    if (name === 'home') {
      closePanel();
      goHome();
    } else if (state.panel === name) {
      closePanel();
    } else {
      openPanel(name);
    }
  });
}

function bindPanel() {
  els.panelBody.addEventListener('click', function(event) {
    var actionTarget = event.target.closest('[data-action]');
    if (actionTarget) {
      var action = actionTarget.getAttribute('data-action');
      if (action === 'theme') {
        applyTheme(actionTarget.getAttribute('data-theme'), true);
        renderPanel();
        showToast('Tema ' + (state.theme === 'light' ? 'terang' : 'gelap') + ' aktif');
        return;
      }
      if (action === 'bookmark-current') {
        toggleBookmark();
        renderPanel();
        return;
      }
      if (action === 'bookmark-remove') {
        var url = actionTarget.getAttribute('data-url');
        state.bookmarks = state.bookmarks.filter(function(item) { return item.url !== url; });
        store.set('bookmarks', state.bookmarks);
        updateStats();
        syncChrome();
        renderPanel();
        showToast('Bookmark dihapus');
        return;
      }
      if (action === 'clear-history') { clearHistory(); return; }
      if (action === 'clear-bookmarks') { clearBookmarks(); return; }
      if (action === 'clear-downloads') { clearDownloads(); return; }
      if (action === 'dl-open') { if (window.nusa) window.nusa.downloads.open(actionTarget.getAttribute('data-id')); return; }
      if (action === 'dl-reveal') { if (window.nusa) window.nusa.downloads.reveal(actionTarget.getAttribute('data-id')); return; }
      if (action === 'dl-cancel') { if (window.nusa) window.nusa.downloads.cancel(actionTarget.getAttribute('data-id')); return; }
      if (action === 'shortcut-add') { addCurrentShortcut(); return; }
      if (action === 'shortcut-reset') { resetShortcuts(); return; }
      if (action === 'shortcut-remove') {
        var index = Number(actionTarget.getAttribute('data-index'));
        if (!isNaN(index)) {
          state.shortcuts.splice(index, 1);
          store.set('shortcuts', state.shortcuts);
          renderStart();
          renderPanel();
          showToast('Pintasan dihapus');
        }
        return;
      }
    }
    var nav = event.target.closest('[data-nav]');
    if (nav) {
      var targetUrl = nav.getAttribute('data-nav');
      closePanel();
      navigate(activeTab(), targetUrl);
    }
  });
  els.panelBody.addEventListener('input', function(event) {
    if (event.target.id === 'panel-query') setPanelQuery(event.target.value);
  });
  els.panelBody.addEventListener('change', function(event) {
    if (event.target.id === 'engine-select') {
      state.engine = ENGINES[event.target.value] ? event.target.value : 'google';
      store.set('engine', state.engine);
      showToast('Mesin pencari: ' + ENGINES[state.engine].label);
    }
  });
}

function bindFind() {
  els.findInput.addEventListener('input', function() { runFind(true, false); });
  els.findInput.addEventListener('keydown', function(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      runFind(!event.shiftKey, true);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeFind();
    }
  });
  els.findPrev.addEventListener('click', function() { runFind(false, true); });
  els.findNext.addEventListener('click', function() { runFind(true, true); });
  els.findClose.addEventListener('click', closeFind);
}

function bindKeys() {
  document.addEventListener('keydown', function(event) {
    if (event.defaultPrevented || event.isComposing) return;
    var key = String(event.key || '').toLowerCase();
    var mod = event.ctrlKey || event.metaKey;
    if (event.key === 'Escape') {
      if (state.menuOpen) { closeMenu(); return; }
      if (findState.open) { closeFind(); return; }
      if (state.panel) { closePanel(); return; }
      if (document.activeElement === els.address) {
        els.address.blur();
        syncChrome(true);
      }
      return;
    }
    var editing = event.target && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName || '');
    if (editing && !mod) return;
    if (mod && key === 'shift') return;
    if (mod && key === 't') {
      event.preventDefault();
      if (event.shiftKey) reopenClosed();
      else newTab();
      return;
    }
    if (mod && key === 'w') { event.preventDefault(); closeTab(); return; }
    if (mod && (key === 'l' || key === 'k')) { event.preventDefault(); focusAddress(); return; }
    if (mod && key === 'r') { event.preventDefault(); reloadActive(); return; }
    if (mod && key === 'f') { event.preventDefault(); openFind(); return; }
    if (mod && key === 'd') { event.preventDefault(); toggleBookmark(); return; }
    if (mod && key === 'j') { event.preventDefault(); openPanel('downloads'); return; }
    if (mod && key === 'h') { event.preventDefault(); openPanel('history'); return; }
    if (mod && key === 'tab') { event.preventDefault(); cycleTab(event.shiftKey ? -1 : 1); return; }
    if (mod && (key === '+' || key === '=')) { event.preventDefault(); zoomActive(0.1); return; }
    if (mod && key === '-') { event.preventDefault(); zoomActive(-0.1); return; }
    if (mod && key === '0') { event.preventDefault(); zoomActive(null); return; }
    if (event.altKey && event.key === 'ArrowLeft') { event.preventDefault(); goBack(); return; }
    if (event.altKey && event.key === 'ArrowRight') { event.preventDefault(); goForward(); return; }
    if (key === 'f5') { event.preventDefault(); reloadActive(); return; }
  });
}

function init() {
  document.body.dataset.platform = (window.nusa && window.nusa.platform) || 'web';
  applyTheme(state.theme, false);
  renderClock();
  setInterval(renderClock, 30000);
  bindChrome();
  bindTabs();
  bindStart();
  bindRail();
  bindPanel();
  bindFind();
  bindKeys();
  bindDownloads();
  refreshInfo();
  if (window.nusa) {
    window.nusa.onNewTab(function(url) { if (url) newTab(url); });
    window.nusa.onCommand(runCommand);
  }
  newTab('', false);
  setTimeout(function() { els.startInput.focus(); }, 300);
}

init();
