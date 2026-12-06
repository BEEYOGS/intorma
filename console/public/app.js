/* in.torma console — frontend tanpa framework, tanpa build step. */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

const PAGES = {
  overview: { label: 'ringkasan', eyebrow: 'operasional / live', title: 'Ringkasan server', desc: 'Status layanan, beban mesin, dan aktivitas terakhir.' },
  history: { label: 'riwayat', eyebrow: 'telemetri', title: 'Riwayat & tren', desc: 'Performa mesin, lalu lintas jaringan, dan catatan insiden.' },
  services: { label: 'layanan', eyebrow: 'infrastruktur', title: 'Layanan sistem', desc: 'Unit systemd yang menjaga in.torma tetap hidup.' },
  containers: { label: 'kontainer', eyebrow: 'infrastruktur', title: 'Kontainer', desc: 'Docker dan Coolify dalam satu pandangan.' },
  security: { label: 'keamanan', eyebrow: 'pertahanan', title: 'Keamanan', desc: 'Port terbuka, percobaan masuk, sesi konsol, dan jejak audit.' },
  deploy: { label: 'deploy', eyebrow: 'operasional', title: 'Deploy', desc: 'Kirim perubahan dari GitHub ke server tanpa upacara.' },
  files: { label: 'berkas', eyebrow: 'operasional', title: 'Berkas', desc: 'Jelajahi dan kelola berkas di area kerja server.' },
  whatsapp: { label: 'WhatsApp', eyebrow: 'operasional', title: 'WhatsApp', desc: 'Status gateway, sesi perangkat, dan uji kirim pesan.' },
  backups: { label: 'backup', eyebrow: 'operasional', title: 'Backup', desc: 'Cadangan PostgreSQL dan retensi berkas.' },
  settings: { label: 'pengaturan', eyebrow: 'sistem', title: 'Pengaturan', desc: 'Tampilan, notifikasi, keamanan, dan informasi konsol.' }
};

const NAV_SECTIONS = [
  { label: 'pantau', items: ['overview', 'history'] },
  { label: 'infrastruktur', items: ['services', 'containers', 'security'] },
  { label: 'operasional', items: ['deploy', 'files', 'whatsapp', 'backups'] },
  { label: 'sistem', items: ['settings'] }
];

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform);

const state = {
  authenticated: false,
  booted: false,
  page: 'overview',
  snapshot: null,
  incidents: null,
  audit: null,
  history: null,
  historyHours: 24,
  services: null,
  containers: null,
  containerStats: null,
  security: null,
  deploy: null,
  files: null,
  filesError: null,
  filesPath: '',
  wa: null,
  waQr: null,
  backups: null,
  meta: null,
  loading: {},
  stream: null,
  connected: false,
  retry: 0,
  lastUpdate: 0,
  modal: null,
  palette: { open: false, index: 0, items: [] },
  theme: localStorage.getItem('intorma-console-theme') || 'dark',
  density: localStorage.getItem('intorma-console-density') || 'comfort',
  notify: localStorage.getItem('intorma-console-notify') === '1',
  deployPoll: null,
  waPoll: null,
  clockTimer: null,
  firstIncidentSeen: null
};

const ICONS = {
  overview: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  services: '<rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01"/>',
  containers: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4 7.5 8 4.5 8-4.5"/><path d="M12 12v9"/>',
  security: '<path d="M12 3 5 6v5c0 4.4 2.9 8.4 7 10 4.1-1.6 7-5.6 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>',
  deploy: '<path d="M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.8-.9.8-2.3-.1-3.1-.8-.8-2.1-.8-2.9.1Z"/><path d="m12 15 3-3"/><path d="M9 12 4.5 9.5 12 2l7 7-7.5 4.5L9 12Z"/><path d="M15 6h.01"/>',
  files: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/><path d="M3 11h18"/>',
  whatsapp: '<path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 21l2.1-5.4A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8.5 8.7c.2-.5.5-.5.8-.5h.5c.2 0 .4.2.5.5l.7 1.6c.1.3 0 .5-.2.7l-.5.5c.6 1.2 1.7 2 2.9 2.5l.5-.6c.2-.2.4-.3.7-.2l1.7.8c.3.1.4.3.4.6 0 .8-.5 1.5-1.2 1.7-1.1.4-2.4.1-3.4-.4a9 9 0 0 1-4.2-4.1c-.4-.9-.6-2.1-.2-3.1Z"/>',
  backups: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  settings: '<path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h10M18 18h2"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5 8.5 8.5 0 1 0 20.5 14.5Z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  command: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6Z"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  refresh: '<path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M6.1 9A7 7 0 0 1 18.7 7L20 12M4 12l1.3 5A7 7 0 0 0 17.9 15"/>',
  play: '<path d="m7 4 13 8-13 8V4Z"/>',
  stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
  restart: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  terminal: '<path d="m4 5 7 7-7 7"/><path d="M12 19h8"/>',
  download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  upload: '<path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M5 3h14"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z"/>',
  rename: '<path d="M4 7V4h16v3"/><path d="M12 4v16"/><path d="M9 20h6"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  alert: '<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v4M12 17h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  cpu: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  memory: '<path d="M6 4h12v16H6z"/><path d="M9 8h6M9 12h6M9 16h6"/><path d="M3 8h3M3 16h3M18 8h3M18 16h3"/>',
  disk: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 14v7"/>',
  network: '<path d="M5 12.5a10 10 0 0 1 14 0"/><path d="M8.5 16a5 5 0 0 1 7 0"/><path d="M12 19.5h.01"/><path d="M2 9a15 15 0 0 1 20 0"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m11 12 9-9M15 4l3 3M18 7l2 2"/>',
  git: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M6 8.5v2A4.5 4.5 0 0 0 10.5 15H12M18 8.5v2A4.5 4.5 0 0 1 13.5 15H12M12 15v1"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14h1v1h-1zM14 20h1v1h-1zM19 19h2v2h-2z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  home: '<path d="m3 11 9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M9 20v-6h6v6"/>',
  activity: '<path d="M3 12h4l2.5-6 4 12 2.5-6h5"/>',
  shield: '<path d="M12 3 5 6v5c0 4.4 2.9 8.4 7 10 4.1-1.6 7-5.6 7-10V6l-7-3Z"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>'
};

function icon(name, size = 18) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.info}</svg>`;
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function fmtBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const value = n / 1024 ** index;
  return `${value >= 100 || index === 0 ? Math.round(value) : value.toFixed(1)} ${units[index]}`;
}

function fmtRate(bytes) { return `${fmtBytes(bytes)}/s`; }
function fmtPct(value, digits = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${n.toFixed(digits)}%`;
}

function fmtUptime(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (days) return `${days} hari ${hours} jam`;
  if (hours) return `${hours} jam ${minutes} mnt`;
  return `${minutes} mnt`;
}

function fmtAge(seconds) {
  if (seconds == null || !Number.isFinite(Number(seconds))) return '—';
  const n = Math.max(0, Number(seconds));
  if (n < 10) return 'baru saja';
  if (n < 60) return `${Math.round(n)} dtk lalu`;
  if (n < 3600) return `${Math.round(n / 60)} mnt lalu`;
  if (n < 86400) return `${Math.round(n / 3600)} jam lalu`;
  return `${Math.round(n / 86400)} hari lalu`;
}

function fmtDate(value, withTime = true) {
  const date = typeof value === 'number' ? new Date(value) : new Date(String(value || ''));
  if (!Number.isFinite(date.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }).format(date);
}

function fmtTime(value = Date.now()) {
  const date = new Date(value);
  return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(date);
}

function fmtClock(value = Date.now()) {
  return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value));
}

function shortSha(value) { return value ? String(value).slice(0, 7) : '—'; }

function compactPorts(value) {
  const text = String(value || '').trim();
  if (!text) return '—';
  const match = text.match(/:(\d+)->(\d+)/);
  if (!match) return text.replace(/\/tcp$/, '');
  return `${match[1]}→${match[2]}${text.includes(',') ? ' +' : ''}`;
}
function phoneOf(value) { return String(value || '').split(':')[0] || '—'; }
function cap(value) { return String(value || '').charAt(0).toUpperCase() + String(value || '').slice(1); }

function toneOf(stateName) {
  if (stateName === 'ok' || stateName === 'ready' || stateName === 'active' || stateName === 'running') return 'ok';
  if (stateName === 'warn' || stateName === 'qr' || stateName === 'starting' || stateName === 'activating' || stateName === 'deploying' || stateName === 'reconnecting') return 'warn';
  return 'down';
}

function statusLabel(stateName) {
  const labels = { ok: 'normal', warn: 'pemantauan', down: 'gangguan', ready: 'tertaut', qr: 'perlu pindai', starting: 'menyala', inactive: 'nonaktif', failed: 'gagal', active: 'aktif', running: 'berjalan', deploying: 'deploy', unknown: 'tidak diketahui' };
  return labels[stateName] || stateName;
}

function toneChip(stateName) {
  const tone = toneOf(stateName);
  return `<span class="chip ${tone}"><i></i>${esc(statusLabel(stateName))}</span>`;
}

function healthScore(components = []) {
  if (!components.length) return 0;
  const total = components.reduce((score, component) => score + (component.state === 'ok' ? 1 : component.state === 'warn' ? 0.55 : 0), 0);
  return Math.round(total / components.length * 100);
}

function socketState() {
  if (state.connected) return { label: 'live', tone: 'ok' };
  if (state.snapshot) return { label: 'menyambung', tone: 'warn' };
  return { label: 'offline', tone: 'down' };
}

async function api(path, options = {}) {
  const headers = { ...(options.body instanceof Blob ? {} : { 'content-type': 'application/json' }), ...(options.headers || {}) };
  const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...options, headers });
  let data = null;
  try { data = await response.json(); } catch { /* respons kosong */ }
  if (response.status === 401) { showLogin(); throw new Error('sesi konsol berakhir — masuk kembali'); }
  if (!response.ok || data?.ok === false) throw new Error(data?.error || `HTTP ${response.status}`);
  state.lastUpdate = Date.now();
  return data;
}

function applyTheme() {
  const preferred = state.theme === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : state.theme;
  document.documentElement.dataset.theme = preferred;
  document.documentElement.style.colorScheme = preferred;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = preferred === 'light' ? '#ffffff' : '#000000';
  localStorage.setItem('intorma-console-theme', state.theme);
}

function applyDensity() {
  document.body.classList.toggle('compact', state.density === 'compact');
  localStorage.setItem('intorma-console-density', state.density);
}

function toast(message, tone = 'info', ttl = 4200) {
  const root = $('#toasts');
  if (!root) return;
  const node = document.createElement('div');
  node.className = `toast ${tone}`;
  node.innerHTML = `<span class="toast-icon">${icon(tone === 'ok' ? 'check' : tone === 'down' ? 'alert' : 'info', 16)}</span><div class="toast-body">${esc(message)}</div><button class="toast-x" aria-label="Tutup">${icon('x', 14)}</button>`;
  root.append(node);
  requestAnimationFrame(() => node.classList.add('visible'));
  const remove = () => { node.classList.remove('visible'); setTimeout(() => node.remove(), 220); };
  node.querySelector('.toast-x').addEventListener('click', remove);
  setTimeout(remove, ttl);
}

function renderModal() {
  const root = $('#modal-root');
  if (!root) return;
  if (!state.modal) { root.innerHTML = ''; document.body.classList.remove('modal-open'); return; }
  const modal = state.modal;
  root.innerHTML = `<div class="modal-layer" role="presentation"><div class="modal-backdrop" data-action="modal-cancel"></div><section class="modal-card ${modal.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(modal.title)}"><header class="modal-head"><div><p class="eyebrow">${esc(modal.eyebrow || 'konsol')}</p><h2>${esc(modal.title)}</h2>${modal.subtitle ? `<p>${esc(modal.subtitle)}</p>` : ''}</div><button class="icon-btn" data-action="modal-cancel" aria-label="Tutup">${icon('x', 18)}</button></header><div class="modal-body">${modal.body || ''}</div>${modal.footer ? `<footer class="modal-foot">${modal.footer}</footer>` : ''}</section></div>`;
  document.body.classList.add('modal-open');
  setTimeout(() => { const focus = root.querySelector('[autofocus], input, textarea, button'); focus?.focus(); }, 30);
  modal.onMount?.(root);
}

function openModal(options) {
  state.modal = { ...options, resolve: null };
  renderModal();
}

function closeModal(result = null) {
  const modal = state.modal;
  state.modal = null;
  renderModal();
  modal?.resolve?.(result);
}

function confirmDialog({ title, message, confirmLabel = 'Lanjutkan', tone = 'normal' }) {
  return new Promise((resolve) => {
    state.modal = {
      title, eyebrow: 'konfirmasi', body: `<p class="confirm-text">${esc(message)}</p>`,
      footer: `<button class="btn ghost" data-action="modal-cancel">Batal</button><button class="btn ${tone === 'danger' ? 'danger' : 'primary'}" data-action="modal-confirm">${esc(confirmLabel)}</button>`,
      resolve
    };
    renderModal();
  });
}

function promptDialog({ title, message, value = '', placeholder = '', confirmLabel = 'Simpan' }) {
  return new Promise((resolve) => {
    state.modal = {
      title, eyebrow: 'masukan', subtitle: message,
      body: `<label class="field"><span>Nama</span><input id="modal-input" value="${esc(value)}" placeholder="${esc(placeholder)}" autofocus autocomplete="off"></label>`,
      footer: `<button class="btn ghost" data-action="modal-cancel">Batal</button><button class="btn primary" data-action="modal-submit">${esc(confirmLabel)}</button>`,
      resolve
    };
    renderModal();
    setTimeout(() => $('#modal-input')?.select(), 50);
  });
}

function openLogs(title, subtitle) {
  openModal({ title, eyebrow: 'log', subtitle, body: `<div class="log-loading"><span class="spinner"></span>mengambil log…</div>`, footer: `<button class="btn ghost" data-action="copy-log">${icon('copy', 15)} Salin</button><button class="btn ghost" data-action="modal-cancel">Tutup</button>` });
}

function setLogs(text) {
  const body = $('#modal-root .modal-body');
  if (!body) return;
  body.innerHTML = `<pre class="log-block" id="modal-log">${esc(text || '(log kosong)')}</pre>`;
  body.scrollTop = body.scrollHeight;
}

function skeletonBlock() {
  return `<div class="skeleton-grid"><div class="skeleton tall"></div><div class="skeleton tall"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>`;
}

function pageHead(key, actions = '') {
  const page = PAGES[key];
  return `<header class="page-head"><div><p class="eyebrow">${esc(page.eyebrow)}</p><h1>${esc(page.title)}</h1><p class="page-desc">${esc(page.desc)}</p></div><div class="page-actions">${actions}</div></header>`;
}

function navHtml() {
  return NAV_SECTIONS.map((section) => `<div class="nav-section"><p class="nav-label">${section.label}</p>${section.items.map((key) => `<a class="nav-item" href="#/${key}" data-nav="${key}"><span class="nav-icon">${icon(key, 17)}</span><span>${PAGES[key].label}</span>${key === 'services' ? '<em class="nav-badge" id="badge-services">—</em>' : key === 'overview' ? '<em class="nav-badge accent" id="badge-overview">—</em>' : ''}</a>`).join('')}</div>`).join('');
}

function shellHtml() {
  return `<div class="app-shell"><div class="sidebar-scrim" data-action="close-sidebar"></div><aside class="sidebar" aria-label="Navigasi konsol"><a class="brand" href="#/overview" data-nav="overview" aria-label="in.torma.dev — konsol operasi"><span class="brand-lockup brand-lockup--on-dark" role="img" aria-label="in.torma.dev — Creative without idea"><img class="brand-logo" src="/intorma-logo-white.svg" alt=""><span class="brand-dev">.DEV</span></span><span class="brand-lockup brand-lockup--on-light" role="img" aria-label="in.torma.dev — Creative without idea"><img class="brand-logo" src="/intorma-logo-dark.svg" alt=""><span class="brand-dev">.DEV</span></span></a><nav class="nav">${navHtml()}</nav><div class="sidebar-bottom"><div class="host-mini"><span class="pulse-dot" id="host-dot"></span><div><strong id="host-name">home server</strong><span id="host-note">wsl2 · memuat…</span></div></div><div class="sidebar-actions"><a class="sidebar-link" href="https://app.intorma.dpdns.org" target="_blank" rel="noreferrer">${icon('external', 15)} Buka aplikasi</a><button class="sidebar-link" data-action="logout">${icon('logout', 15)} Keluar</button></div><p class="version-line">console <span id="version-line">v5</span> · home server</p></div></aside><div class="main"><header class="topbar"><button class="icon-btn mobile-only" data-action="open-sidebar" aria-label="Buka navigasi">${icon('menu', 19)}</button><div class="crumbs"><span>konsol</span><b>/</b><strong id="crumb">ringkasan</strong></div><div class="top-actions"><button class="command-trigger" data-action="open-palette" aria-label="Cari atau jalankan perintah">${icon('search', 15)}<span>Cari atau jalankan…</span><kbd>${IS_MAC ? '⌘K' : 'Ctrl K'}</kbd></button><span class="live-pill" id="live-pill"><i></i><span id="live-text">menyambung</span></span><time class="clock" id="clock">--:--</time><button class="icon-btn" data-action="toggle-theme" aria-label="Ganti tema" id="theme-btn">${icon('moon', 17)}</button><button class="avatar" data-action="logout" title="Keluar dari konsol">Y</button></div></header><main class="view" id="view">${skeletonBlock()}</main></div></div><div id="modal-root"></div><div id="palette-root"></div><div id="toasts" aria-live="polite"></div>`;
}

function loginHtml() {
  return `<div class="login-shell"><div class="login-art"><div class="login-art-top"><span class="brand-lockup brand-lockup--on-dark" role="img" aria-label="in.torma.dev — Creative without idea"><img class="brand-logo" src="/intorma-logo-white.svg" alt=""><span class="brand-dev">.DEV</span></span></div><div><p class="eyebrow light">akses internal</p><h1>Operasi server,<br>satu tempat.</h1><p class="login-copy">Pantau layanan, deploy, WhatsApp, dan backup home server ini.</p><div class="login-points"><span>${icon('activity', 15)} telemetri langsung</span><span>${icon('shield', 15)} akses pribadi</span><span>${icon('command', 15)} command palette</span></div></div><p class="login-foot">home server · LAPTOP-FE16D2AT · WSL2</p></div><div class="login-panel"><div class="login-form-wrap"><span class="brand-lockup login-form-brand brand-lockup--on-dark" role="img" aria-label="in.torma.dev — Creative without idea"><img class="brand-logo" src="/intorma-logo-white.svg" alt=""><span class="brand-dev">.DEV</span></span><span class="brand-lockup login-form-brand brand-lockup--on-light" role="img" aria-label="in.torma.dev — Creative without idea"><img class="brand-logo" src="/intorma-logo-dark.svg" alt=""><span class="brand-dev">.DEV</span></span><p class="eyebrow">akses terbatas</p><h2>Masuk ke konsol</h2><p class="muted">Gunakan sandi konsol yang tersimpan di server.</p><form id="login-form" class="login-form"><label class="field"><span>Sandi konsol</span><div class="password-wrap"><input id="login-password" type="password" autocomplete="current-password" placeholder="••••••••••" required autofocus><button type="button" class="reveal" id="reveal-password" aria-label="Tampilkan sandi">${icon('eye', 16)}</button></div></label><p class="form-error" id="login-error" role="alert"></p><button class="btn primary wide" id="login-submit" type="submit">${icon('arrow', 16)} Masuk</button></form><div class="login-meta"><span>${icon('shield', 14)} sesi 7 hari · cookie httpOnly</span><a href="https://app.intorma.dpdns.org" target="_blank" rel="noreferrer">buka aplikasi ${icon('external', 12)}</a></div></div></div></div><div id="toasts" aria-live="polite"></div>`;
}

function showLogin() {
  state.authenticated = false;
  state.booted = false;
  closeStream();
  closeModal();
  closePalette();
  state.modal = null;
  $('#app').innerHTML = loginHtml();
  document.title = 'Masuk — in.torma console';
  document.body.classList.remove('app-ready');
  $('#reveal-password')?.addEventListener('click', () => {
    const input = $('#login-password');
    if (!input) return;
    input.type = input.type === 'password' ? 'text' : 'password';
  });
  setTimeout(() => $('#login-password')?.focus(), 60);
}

async function onLoginSubmit(event) {
  event.preventDefault();
  const input = $('#login-password');
  const button = $('#login-submit');
  const error = $('#login-error');
  if (!input || !button) return;
  error.textContent = '';
  button.disabled = true;
  button.innerHTML = '<span class="spinner"></span>memeriksa…';
  try {
    const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: input.value }) });
    let data = null;
    try { data = await response.json(); } catch { /* noop */ }
    if (!response.ok) throw new Error(data?.error || 'sandi tidak cocok');
    state.authenticated = true;
    input.value = '';
    boot();
  } catch (err) {
    error.textContent = err.message;
    input.select();
  } finally {
    button.disabled = false;
    button.innerHTML = `${icon('arrow', 16)} Masuk`;
  }
}

async function checkAuth() {
  try {
    const response = await fetch('/api/auth/me', { cache: 'no-store' });
    const data = await response.json();
    if (data?.authenticated) { state.authenticated = true; boot(); }
    else showLogin();
  } catch { showLogin(); }
}

function boot() {
  if (!state.authenticated) return;
  if (state.booted) return;
  state.booted = true;
  $('#app').innerHTML = shellHtml();
  document.body.classList.add('app-ready');
  applyTheme();
  applyDensity();
  route();
  connectStream();
  startClock();
  loadMeta();
  loadExtras();
}

async function loadMeta() {
  try { state.meta = await api('/api/meta'); const line = $('#version-line'); if (line) line.textContent = `v${state.meta.version}`; } catch { /* meta opsional */ }
}

async function loadExtras() {
  try {
    const [incidents, audit] = await Promise.all([api('/api/incidents'), api('/api/audit')]);
    state.incidents = incidents;
    state.audit = audit;
    if (state.page === 'overview') renderOverview();
  } catch { /* data tambahan tidak wajib */ }
}

function currentRoute() {
  const raw = location.hash.replace(/^#\/?/, '') || 'overview';
  const [page, query] = raw.split('?');
  return { page: PAGES[page] ? page : 'overview', params: new URLSearchParams(query || '') };
}

function navigate(page, params = null) {
  const query = params ? `?${new URLSearchParams(params).toString()}` : '';
  const next = `#/${page}${query}`;
  if (location.hash === next) { route(); return; }
  location.hash = next;
}

function route() {
  if (!state.authenticated) return;
  const { page, params } = currentRoute();
  state.page = page;
  if (page === 'files') state.filesPath = params.get('path') || '';
  document.body.classList.remove('sidebar-open');
  window.scrollTo(0, 0);
  setTimeout(() => window.scrollTo(0, 0), 0);
  $$('.nav-item').forEach((item) => item.classList.toggle('active', item.dataset.nav === page));
  const pageMeta = PAGES[page];
  const crumb = $('#crumb');
  if (crumb) crumb.textContent = pageMeta.label;
  document.title = `${pageMeta.label} — in.torma console`;
  renderCurrent();
  ensurePage(page);
}

function renderCurrent() {
  const view = $('#view');
  if (!view) return;
  const renderers = { overview: renderOverview, history: renderHistory, services: renderServices, containers: renderContainers, security: renderSecurity, deploy: renderDeploy, files: renderFiles, whatsapp: renderWhatsApp, backups: renderBackups, settings: renderSettings };
  renderers[state.page]?.(view);
  updateChrome();
}

async function ensurePage(page, force = false) {
  if (state.loading[page] && !force) return;
  if (page === 'overview') return loadOverview(force);
  if (page === 'history') return loadHistory(force);
  if (page === 'services') return loadServices(force);
  if (page === 'containers') return loadContainers(force);
  if (page === 'security') return loadSecurity(force);
  if (page === 'deploy') return loadDeploy(force);
  if (page === 'files') return loadFiles(force);
  if (page === 'whatsapp') return loadWa(force);
  if (page === 'backups') return loadBackups(force);
  if (page === 'settings') return;
}

async function loadOverview(force = false) {
  if (state.loading.overview && !force) return;
  state.loading.overview = true;
  try {
    const data = await api('/api/overview');
    state.snapshot = data;
    state.lastUpdate = Date.now();
    if (state.page === 'overview') renderOverview();
    updateChrome();
  } catch (error) {
    toast(error.message, 'down');
  } finally { state.loading.overview = false; }
}

async function loadHistory(force = false) {
  if (state.loading.history && !force) return;
  state.loading.history = true;
  try {
    state.history = await api(`/api/history?hours=${state.historyHours}`);
    if (state.page === 'history') renderHistory();
  } catch (error) { toast(error.message, 'down'); }
  finally { state.loading.history = false; }
}

async function loadServices(force = false) {
  if (state.loading.services && !force) return;
  state.loading.services = true;
  try {
    const data = await api(`/api/services${force ? '?force=1' : ''}`);
    state.services = data.services;
    if (state.snapshot) state.snapshot.services = data.services;
    if (state.page === 'services') renderServices();
    updateChrome();
  } catch (error) { toast(error.message, 'down'); }
  finally { state.loading.services = false; }
}

async function loadContainers(force = false) {
  if (state.loading.containers && !force) return;
  state.loading.containers = true;
  try {
    state.containers = await api(`/api/containers${force ? '?force=1' : ''}`);
    if (state.page === 'containers') renderContainers();
  } catch (error) { toast(error.message, 'down'); }
  finally { state.loading.containers = false; }
}

async function loadSecurity(force = false) {
  if (state.loading.security && !force) return;
  state.loading.security = true;
  try {
    state.security = await api(`/api/security${force ? '?force=1' : ''}`);
    if (state.page === 'security') renderSecurity();
  } catch (error) { toast(error.message, 'down'); }
  finally { state.loading.security = false; }
}

async function loadDeploy(force = false) {
  if (state.loading.deploy && !force) return;
  state.loading.deploy = true;
  try {
    state.deploy = await api(`/api/deploy${force ? '?force=1' : ''}`);
    if (state.page === 'deploy') renderDeploy();
  } catch (error) { toast(error.message, 'down'); }
  finally { state.loading.deploy = false; }
}

async function loadFiles(force = false) {
  if (state.loading.files && !force) return;
  if (state.files && state.files.path !== state.filesPath) state.fileQuery = '';
  state.loading.files = true;
  try {
    state.files = await api(`/api/files?path=${encodeURIComponent(state.filesPath)}`);
    state.filesError = null;
    if (state.page === 'files') renderFiles();
  } catch (error) { state.filesError = error.message; state.files = null; if (state.page === 'files') renderFiles(); toast(error.message, 'down'); }
  finally { state.loading.files = false; }
}

async function loadWa(force = false) {
  if (state.loading.wa && !force) return;
  state.loading.wa = true;
  clearTimeout(state.waPoll);
  try {
    state.wa = await api(`/api/wa/status${force ? '?force=1' : ''}`);
    state.waQr = null;
    if (state.wa?.status === 'qr') {
      state.waQr = await api('/api/wa/qr').catch(() => null);
      if (state.page === 'whatsapp' && !document.hidden) state.waPoll = setTimeout(() => { if (state.page === 'whatsapp') loadWa(true); }, 7000);
    }
    if (state.page === 'whatsapp') renderWhatsApp();
  } catch (error) { toast(error.message, 'down'); }
  finally { state.loading.wa = false; }
}

async function loadBackups(force = false) {
  if (state.loading.backups && !force) return;
  state.loading.backups = true;
  try {
    state.backups = await api(`/api/backups${force ? '?force=1' : ''}`);
    if (state.page === 'backups') renderBackups();
  } catch (error) { toast(error.message, 'down'); }
  finally { state.loading.backups = false; }
}

function updateChrome() {
  const socket = socketState();
  const live = $('#live-pill');
  if (live) { live.className = `live-pill ${socket.tone}`; const label = $('#live-text'); if (label) label.textContent = socket.label; }
  const dot = $('#host-dot'); if (dot) dot.className = `pulse-dot ${socket.tone}`;
  const snapshot = state.snapshot;
  if (snapshot) {
    const hostName = $('#host-name'); if (hostName) hostName.textContent = snapshot.host.hostname;
    const hostNote = $('#host-note'); if (hostNote) hostNote.textContent = snapshot.host.wsl ? `wsl2 · ${fmtUptime(snapshot.host.uptime)}` : `linux · ${fmtUptime(snapshot.host.uptime)}`;
    const down = snapshot.services.filter((service) => service.state !== 'ok').length;
    const badge = $('#badge-services'); if (badge) { badge.textContent = down ? String(down) : 'ok'; badge.className = `nav-badge ${down ? 'warn' : 'ok'}`; }
    const overviewBadge = $('#badge-overview'); if (overviewBadge) { overviewBadge.textContent = String(snapshot.servicesOk); overviewBadge.className = 'nav-badge accent'; }
  }
  const themeBtn = $('#theme-btn');
  if (themeBtn) themeBtn.innerHTML = icon(document.documentElement.dataset.theme === 'light' ? 'moon' : 'sun', 17);
  const refreshNote = $('#refresh-note');
  if (refreshNote) refreshNote.textContent = state.lastUpdate ? `diperbarui ${fmtAge((Date.now() - state.lastUpdate) / 1000)}` : 'menunggu data';
  const version = $('#version-line'); if (version && state.meta) version.textContent = `v${state.meta.version}`;
}

function startClock() {
  clearInterval(state.clockTimer);
  const paint = () => {
    const clock = $('#clock'); if (clock) clock.textContent = fmtClock();
  };
  paint();
  state.clockTimer = setInterval(paint, 1000);
}

function closeStream() {
  if (state.stream) {
    try { state.stream.close(); } catch { /* noop */ }
    state.stream = null;
  }
  state.connected = false;
}

function connectStream() {
  if (!state.authenticated || document.hidden) return;
  closeStream();
  const source = new EventSource('/api/stream');
  state.stream = source;
  source.onopen = () => { state.connected = true; state.retry = 0; updateChrome(); };
  source.onmessage = (event) => {
    let data = null;
    try { data = JSON.parse(event.data); } catch { return; }
    if (!data || data.error) return;
    state.snapshot = data;
    state.connected = true;
    state.lastUpdate = Date.now();
    updateChrome();
    if (state.page === 'overview') renderOverview();
    if (state.page === 'services' && state.services && !state.modal) renderServices();
  };
  source.onerror = () => {
    state.connected = false;
    updateChrome();
    try { source.close(); } catch { /* noop */ }
    if (state.stream !== source) return;
    state.stream = null;
    if (!state.authenticated || document.hidden) return;
    state.retry += 1;
    if (state.retry >= 4) {
      fetch('/api/auth/me').then((response) => response.json()).then((data) => { if (!data?.authenticated) showLogin(); }).catch(() => {});
    }
    setTimeout(connectStream, Math.min(20000, 2000 * 2 ** Math.min(state.retry, 3)));
  };
}

function openPalette() {
  state.palette.open = true;
  state.palette.index = 0;
  renderPalette('');
  setTimeout(() => $('#palette-input')?.focus(), 30);
}

function closePalette() {
  state.palette.open = false;
  const root = $('#palette-root');
  if (root) root.innerHTML = '';
}

function commands() {
  const list = Object.entries(PAGES).map(([key, page]) => ({ id: `nav-${key}`, group: 'navigasi', label: `Buka ${page.label}`, hint: page.eyebrow, icon: key, run: () => navigate(key) }));
  list.push({ id: 'theme', group: 'tampilan', label: 'Ganti tema terang / gelap', hint: 'tampilan', icon: 'sun', run: () => toggleTheme() });
  if (state.snapshot) {
    for (const service of state.snapshot.services.filter((item) => (item.allowedActions || []).includes('restart'))) {
      list.push({ id: `restart-${service.unit}`, group: 'aksi cepat', label: `Restart ${service.label}`, hint: service.unit, icon: 'restart', run: () => requestServiceAction(service.unit, 'restart') });
    }
  }
  list.push({ id: 'deploy-intorma', group: 'aksi cepat', label: 'Deploy aplikasi in.torma', hint: 'deployer', icon: 'deploy', run: () => requestDeploy('intorma') });
  list.push({ id: 'backup-now', group: 'aksi cepat', label: 'Jalankan backup PostgreSQL', hint: 'pg-backup', icon: 'backups', run: () => requestBackup() });
  list.push({ id: 'copy-app', group: 'aksi cepat', label: 'Salin URL aplikasi publik', hint: 'app.intorma.dpdns.org', icon: 'copy', run: () => copyText('https://app.intorma.dpdns.org', 'URL aplikasi disalin') });
  list.push({ id: 'logout', group: 'sesi', label: 'Keluar dari konsol', hint: 'sesi', icon: 'logout', run: () => logout() });
  return list;
}

function renderPalette(query = '') {
  const root = $('#palette-root');
  if (!root) return;
  if (!state.palette.open) { root.innerHTML = ''; return; }
  const q = query.toLowerCase().trim();
  const items = commands().filter((item) => !q || `${item.label} ${item.hint} ${item.group}`.toLowerCase().includes(q));
  state.palette.items = items;
  if (state.palette.index >= items.length) state.palette.index = 0;
  root.innerHTML = `<div class="palette-layer"><div class="palette-backdrop" data-action="close-palette"></div><section class="palette" role="dialog" aria-label="Command palette"><div class="palette-search">${icon('search', 18)}<input id="palette-input" placeholder="Cari halaman atau aksi…" autocomplete="off" value="${esc(query)}"><kbd>esc</kbd></div><div class="palette-list">${items.length ? items.map((item, index) => `<button class="palette-item ${index === state.palette.index ? 'selected' : ''}" data-command="${esc(item.id)}"><span class="palette-icon">${icon(item.icon, 16)}</span><span class="palette-copy"><strong>${esc(item.label)}</strong><small>${esc(item.group)} · ${esc(item.hint)}</small></span>${icon('arrow', 14)}</button>`).join('') : `<p class="palette-empty">Tidak ada hasil untuk “${esc(query)}”.</p>`}</div><footer class="palette-foot"><span><kbd>↑</kbd><kbd>↓</kbd> pilih</span><span><kbd>↵</kbd> jalankan</span><span><kbd>esc</kbd> tutup</span></footer></section></div>`;
  const input = $('#palette-input');
  if (input) {
    input.addEventListener('input', (event) => { state.palette.index = 0; renderPalette(event.target.value); const next = $('#palette-input'); if (next) { next.focus(); next.setSelectionRange(next.value.length, next.value.length); } });
  }
}

function executeCommand(id) {
  const item = commands().find((entry) => entry.id === id);
  closePalette();
  item?.run();
}

function toggleTheme() {
  state.theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  applyTheme();
  updateChrome();
  if (state.page === 'settings') renderSettings();
}

async function copyText(text, success = 'Disalin') {
  try { await navigator.clipboard.writeText(text); toast(success, 'ok'); }
  catch { toast('Browser menolak clipboard', 'warn'); }
}

async function logout() {
  try { await fetch('/api/auth/logout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); } catch { /* tetap keluar lokal */ }
  state.authenticated = false;
  state.booted = false;
  showLogin();
}

function currentService(unit) {
  return (state.services || state.snapshot?.services || []).find((service) => service.unit === unit);
}

async function requestServiceAction(unit, action, label) {
  const service = currentService(unit);
  if (!service) return;
  const verb = action === 'restart' ? 'me-restart' : action === 'start' ? 'menyalakan' : 'menghentikan';
  const confirmed = await confirmDialog({
    title: `${cap(verb)} ${service.label}?`,
    message: action === 'stop' ? `Layanan ${service.label} akan berhenti. Ini dapat memutus akses sampai dinyalakan kembali.` : `${service.label} akan ${verb}. Pengguna mungkin melihat koneksi terputus sesaat.`,
    confirmLabel: action === 'restart' ? 'Restart' : action === 'start' ? 'Nyalakan' : 'Hentikan',
    tone: action === 'stop' ? 'danger' : 'normal'
  });
  if (!confirmed) return;
  try {
    await api(`/api/services/${encodeURIComponent(unit)}/action`, { method: 'POST', body: JSON.stringify({ action }) });
    toast(`${service.label}: ${action} dikirim`, 'ok');
    setTimeout(() => { loadServices(true); }, 1200);
  } catch (error) { toast(error.message, 'down'); }
}

async function showServiceLogs(unit) {
  const service = currentService(unit);
  openLogs(`Log ${service?.label || unit}`, unit);
  try { const data = await api(`/api/services/${encodeURIComponent(unit)}/logs?lines=160`); setLogs(data.text); }
  catch (error) { setLogs(`Gagal mengambil log: ${error.message}`); }
}

async function showContainerLogs(id, name) {
  openLogs(`Log kontainer ${name}`, id);
  try { const data = await api(`/api/containers/${encodeURIComponent(id)}/logs?tail=160`); setLogs(data.text); }
  catch (error) { setLogs(`Gagal mengambil log: ${error.message}`); }
}

async function loadContainerStats() {
  try {
    toast('Mengambil statistik kontainer…', 'info');
    state.containerStats = await api('/api/containers/stats?force=1');
    if (state.page === 'containers') renderContainers();
  } catch (error) { toast(error.message, 'down'); }
}

async function requestDeploy(id) {
  const app = (state.deploy?.apps || state.snapshot?.deploy?.apps || []).find((item) => item.id === id);
  const confirmed = await confirmDialog({
    title: `Deploy ${app?.id || id}?`,
    message: 'Deployer akan menjalankan git pull, install, build, lalu restart unit. Proses ini bisa memakan waktu beberapa menit.',
    confirmLabel: 'Deploy sekarang'
  });
  if (!confirmed) return;
  try {
    await api(`/api/deploy/${encodeURIComponent(id)}/deploy`, { method: 'POST', body: '{}' });
    toast(`Deploy ${id} masuk antrean`, 'ok');
    loadDeploy(true);
    clearInterval(state.deployPoll);
    let count = 0;
    state.deployPoll = setInterval(() => {
      count += 1;
      loadDeploy(true);
      if (count > 20) clearInterval(state.deployPoll);
    }, 4000);
  } catch (error) { toast(error.message, 'down'); }
}

async function showDeployLogs(id) {
  openLogs(`Log deploy ${id}`, 'build + service');
  try {
    const data = await api(`/api/deploy/${encodeURIComponent(id)}/logs`);
    const text = [data.build ? `=== BUILD ===\n${data.build}` : '', data.service ? `=== SERVICE ===\n${data.service}` : ''].filter(Boolean).join('\n\n');
    setLogs(text);
  } catch (error) { setLogs(`Gagal mengambil log: ${error.message}`); }
}

async function requestBackup() {
  const confirmed = await confirmDialog({ title: 'Jalankan backup sekarang?', message: 'pg-backup akan membuat dump PostgreSQL terkompresi. Proses berjalan singkat dan tidak menghentikan aplikasi.', confirmLabel: 'Jalankan backup' });
  if (!confirmed) return;
  try {
    await api('/api/backups/run', { method: 'POST', body: '{}' });
    toast('Backup dipicu — menunggu berkas baru…', 'ok');
    setTimeout(() => loadBackups(true), 1800);
  } catch (error) { toast(error.message, 'down'); }
}

async function restartWhatsApp() {
  const confirmed = await confirmDialog({ title: 'Restart gateway WhatsApp?', message: 'Sesi WhatsApp akan dimuat ulang. Jika perangkat belum tertaut, QR baru akan muncul.', confirmLabel: 'Restart gateway' });
  if (!confirmed) return;
  try { await api('/api/wa/restart', { method: 'POST', body: '{}' }); toast('Gateway WhatsApp dimulai ulang', 'ok'); setTimeout(() => loadWa(true), 1500); }
  catch (error) { toast(error.message, 'down'); }
}

async function sendWhatsAppMessage() {
  const chat = $('#wa-chat')?.value.trim();
  const text = $('#wa-text')?.value.trim();
  if (!chat || !text) return toast('Nomor dan pesan wajib diisi', 'warn');
  try {
    await api('/api/wa/send', { method: 'POST', body: JSON.stringify({ chatId: chat, text }) });
    toast('Pesan uji terkirim', 'ok');
    const input = $('#wa-text'); if (input) input.value = '';
  } catch (error) { toast(error.message, 'down'); }
}

async function revokeOtherSessions() {
  const confirmed = await confirmDialog({ title: 'Cabut semua sesi lain?', message: 'Semua perangkat lain yang sedang masuk ke konsol akan dikeluarkan. Sesi ini tetap aktif.', confirmLabel: 'Cabut sesi lain', tone: 'danger' });
  if (!confirmed) return;
  try { const data = await api('/api/security/sessions/revoke-others', { method: 'POST', body: '{}' }); toast(`${data.removed} sesi dicabut`, 'ok'); loadSecurity(true); }
  catch (error) { toast(error.message, 'down'); }
}

function openPasswordModal() {
  openModal({
    title: 'Ganti sandi konsol', eyebrow: 'keamanan', subtitle: 'Sandi baru berlaku langsung di proses konsol dan tersimpan untuk restart berikutnya.',
    body: `<form id="password-modal-form" class="form-stack"><label class="field"><span>Sandi saat ini</span><input id="pw-current" type="password" autocomplete="current-password" required></label><label class="field"><span>Sandi baru <small>min. 10 karakter</small></span><input id="pw-next" type="password" autocomplete="new-password" minlength="10" required></label><label class="field"><span>Ulangi sandi baru</span><input id="pw-confirm" type="password" autocomplete="new-password" minlength="10" required></label><p class="form-error" id="pw-error"></p></form>`,
    footer: `<button class="btn ghost" data-action="modal-cancel">Batal</button><button class="btn primary" data-action="save-password">Simpan sandi</button>`
  });
}

async function savePassword() {
  const current = $('#pw-current')?.value || '';
  const next = $('#pw-next')?.value || '';
  const confirm = $('#pw-confirm')?.value || '';
  const error = $('#pw-error');
  if (next.length < 10) { error.textContent = 'Sandi baru minimal 10 karakter.'; return; }
  if (next !== confirm) { error.textContent = 'Ulangi sandi tidak sama.'; return; }
  try {
    await api('/api/auth/password', { method: 'POST', body: JSON.stringify({ current, next }) });
    closeModal();
    toast('Sandi konsol diperbarui', 'ok');
  } catch (err) { error.textContent = err.message; }
}

async function openFileEditor(pathValue, name) {
  openModal({ title: `Edit ${name}`, eyebrow: 'berkas', subtitle: pathValue, wide: true, body: `<div class="log-loading"><span class="spinner"></span>membaca berkas…</div>` });
  const modal = state.modal;
  try {
    const file = await api(`/api/files/read?path=${encodeURIComponent(pathValue)}`);
    if (state.modal !== modal) return;
    state.modal.body = `<textarea id="file-editor" class="file-editor" spellcheck="false">${esc(file.text)}</textarea><p class="file-editor-note">${fmtBytes(file.size)} · maksimum ${fmtBytes(file.maxBytes)} · Ctrl/⌘+S untuk menyimpan</p>`;
    state.modal.footer = `<button class="btn ghost" data-action="modal-cancel">Tutup</button><button class="btn primary" data-action="save-file" data-path="${esc(pathValue)}">Simpan</button>`;
    renderModal();
    setTimeout(() => $('#file-editor')?.focus(), 40);
  } catch (error) {
    if (state.modal !== modal) return;
    state.modal.body = `<div class="notice warn">${icon('alert', 17)}<p><strong>Berkas tidak bisa dibuka.</strong> ${esc(error.message)}</p></div><p class="file-editor-note">Berkas biner atau terlalu besar tidak dapat diedit dari konsol. Gunakan tombol unduh di daftar berkas.</p>`;
    state.modal.footer = `<button class="btn ghost" data-action="modal-cancel">Tutup</button><a class="btn ghost" href="/api/files/download?path=${encodeURIComponent(pathValue)}">${icon('download', 15)} Unduh</a>`;
    renderModal();
  }
}

async function saveFile(pathValue) {
  const text = $('#file-editor')?.value;
  try { await api('/api/files/write', { method: 'POST', body: JSON.stringify({ path: pathValue, text }) }); closeModal(); toast('Berkas disimpan', 'ok'); loadFiles(true); }
  catch (error) { toast(error.message, 'down'); }
}

async function handleFileAction(action, element) {
  const pathValue = element.dataset.path || '';
  const name = element.dataset.name || pathValue.split('/').pop();
  if (action === 'file-open') {
    if (element.dataset.type === 'dir') { state.filesPath = pathValue; navigate('files', { path: pathValue }); }
    else { openFileEditor(pathValue, name); }
    return;
  }
  if (action === 'file-up') { state.filesPath = state.files?.parent || ''; navigate('files', state.filesPath ? { path: state.filesPath } : {}); return; }
  if (action === 'file-refresh') { loadFiles(true); return; }
  if (action === 'file-download') { location.href = `/api/files/download?path=${encodeURIComponent(pathValue)}`; return; }
  if (action === 'file-edit') { openFileEditor(pathValue, name); return; }
  if (action === 'file-newdir') {
    const value = await promptDialog({ title: 'Folder baru', message: `Dibuat di ${state.files?.path ? `/${state.files.path}` : 'root'}`, placeholder: 'nama-folder', confirmLabel: 'Buat folder' });
    if (value) { try { await api('/api/files/mkdir', { method: 'POST', body: JSON.stringify({ dir: state.filesPath, name: value }) }); toast('Folder dibuat', 'ok'); loadFiles(true); } catch (error) { toast(error.message, 'down'); } }
    return;
  }
  if (action === 'file-rename') {
    const value = await promptDialog({ title: 'Ganti nama', message: name, value: name, confirmLabel: 'Simpan nama' });
    if (value && value !== name) { try { await api('/api/files/rename', { method: 'POST', body: JSON.stringify({ path: pathValue, name: value }) }); toast('Nama diperbarui', 'ok'); loadFiles(true); } catch (error) { toast(error.message, 'down'); } }
    return;
  }
  if (action === 'file-delete') {
    const confirmed = await confirmDialog({ title: `Pindahkan ${name} ke sampah?`, message: 'Berkas atau folder akan dipindahkan ke sampah konsol dan dibersihkan otomatis sesuai retensi.', confirmLabel: 'Pindahkan', tone: 'danger' });
    if (confirmed) { try { await api('/api/files/delete', { method: 'POST', body: JSON.stringify({ path: pathValue }) }); toast('Dipindahkan ke sampah', 'ok'); loadFiles(true); } catch (error) { toast(error.message, 'down'); } }
    return;
  }
  if (action === 'file-upload') { $('#file-upload-input')?.click(); return; }
}

async function uploadFile(file) {
  if (!file) return;
  const dir = state.filesPath;
  const query = new URLSearchParams({ dir, name: file.name, overwrite: '0' });
  toast(`Mengunggah ${file.name}…`, 'info');
  try {
    const response = await fetch(`/api/files/upload?${query}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/octet-stream' }, body: file });
    let data = null; try { data = await response.json(); } catch { /* noop */ }
    if (!response.ok) throw new Error(data?.error || `HTTP ${response.status}`);
    toast(`${file.name} terunggah`, 'ok');
    loadFiles(true);
  } catch (error) { toast(error.message, 'down'); }
}

function setHistoryRange(hours) {
  state.historyHours = Number(hours);
  loadHistory(true);
}

function scheduleDeployPoll() {
  clearInterval(state.deployPoll);
  state.deployPoll = setInterval(() => { if (state.page !== 'deploy') { clearInterval(state.deployPoll); return; } loadDeploy(true); }, 8000);
}

function onKey(event) {
  const target = event.target;
  const typing = target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(target.tagName);
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); openPalette(); return; }
  if (event.key === 'Escape') { if (state.palette.open) { closePalette(); return; } if (state.modal) { closeModal(); return; } document.body.classList.remove('sidebar-open'); return; }
  if (state.palette.open) {
    if (event.key === 'ArrowDown') { event.preventDefault(); state.palette.index = Math.min(state.palette.items.length - 1, state.palette.index + 1); renderPalette($('#palette-input')?.value || ''); }
    if (event.key === 'ArrowUp') { event.preventDefault(); state.palette.index = Math.max(0, state.palette.index - 1); renderPalette($('#palette-input')?.value || ''); }
    if (event.key === 'Enter') { event.preventDefault(); const item = state.palette.items[state.palette.index]; if (item) executeCommand(item.id); }
    return;
  }
  if (!typing && event.key === '/') { event.preventDefault(); openPalette(); }
  if (state.modal && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's' && $('#file-editor')) { event.preventDefault(); const pathValue = $('[data-action="save-file"]')?.dataset.path; if (pathValue) saveFile(pathValue); }
}

function onClick(event) {
  const nav = event.target.closest('[data-nav]');
  if (nav) { event.preventDefault(); navigate(nav.dataset.nav); return; }
  const command = event.target.closest('[data-command]');
  if (command) { executeCommand(command.dataset.command); return; }
  const element = event.target.closest('[data-action]');
  if (!element) return;
  const action = element.dataset.action;
  if (action === 'modal-cancel') { closeModal(null); return; }
  if (action === 'modal-confirm') { closeModal(true); return; }
  if (action === 'modal-submit') { closeModal($('#modal-input')?.value?.trim() || null); return; }
  if (action === 'open-sidebar') { document.body.classList.add('sidebar-open'); return; }
  if (action === 'close-sidebar') { document.body.classList.remove('sidebar-open'); return; }
  if (action === 'open-palette') { openPalette(); return; }
  if (action === 'close-palette') { closePalette(); return; }
  if (action === 'toggle-theme') { toggleTheme(); return; }
  if (action === 'logout') { void logout(); return; }
  if (action === 'refresh-page') { ensurePage(state.page, true); return; }
  if (action === 'service-action') { void requestServiceAction(element.dataset.unit, element.dataset.verb, element.dataset.label); return; }
  if (action === 'service-logs') { void showServiceLogs(element.dataset.unit); return; }
  if (action === 'container-logs') { void showContainerLogs(element.dataset.id, element.dataset.name); return; }
  if (action === 'container-stats') { void loadContainerStats(); return; }
  if (action === 'deploy-now') { void requestDeploy(element.dataset.id); return; }
  if (action === 'deploy-logs') { void showDeployLogs(element.dataset.id); return; }
  if (action === 'backup-now') { void requestBackup(); return; }
  if (action === 'wa-restart') { void restartWhatsApp(); return; }
  if (action === 'wa-refresh') { void loadWa(true); return; }
  if (action === 'wa-send') { void sendWhatsAppMessage(); return; }
  if (action === 'revoke-sessions') { void revokeOtherSessions(); return; }
  if (action === 'change-password') { openPasswordModal(); return; }
  if (action === 'save-password') { void savePassword(); return; }
  if (action === 'save-file') { void saveFile(element.dataset.path); return; }
  if (action.startsWith('file-')) { void handleFileAction(action, element); return; }
  if (action === 'history-range') { setHistoryRange(element.dataset.hours); return; }
  if (action === 'set-theme') { state.theme = element.dataset.theme; applyTheme(); updateChrome(); renderSettings(); return; }
  if (action === 'toggle-density') { state.density = state.density === 'compact' ? 'comfort' : 'compact'; applyDensity(); renderSettings(); return; }
  if (action === 'enable-notify') { void enableNotifications(); return; }
  if (action === 'copy') { void copyText(element.dataset.value || '', element.dataset.message || 'Disalin'); return; }
  if (action === 'copy-log') { const text = $('#modal-log')?.textContent || ''; if (!text.trim()) { toast('Log belum termuat', 'warn'); return; } void copyText(text, 'Log disalin'); return; }
  if (action === 'open-app') { window.open('https://app.intorma.dpdns.org', '_blank', 'noopener'); return; }
}

async function enableNotifications() {
  if (!('Notification' in window)) return toast('Browser tidak mendukung notifikasi', 'warn');
  const permission = await Notification.requestPermission();
  state.notify = permission === 'granted';
  localStorage.setItem('intorma-console-notify', state.notify ? '1' : '0');
  toast(state.notify ? 'Notifikasi aktif untuk insiden baru' : 'Izin notifikasi tidak diberikan', state.notify ? 'ok' : 'warn');
  if (state.page === 'settings') renderSettings();
}

document.addEventListener('submit', (event) => {
  if (event.target.id === 'login-form') onLoginSubmit(event);
});

document.addEventListener('click', onClick);
document.addEventListener('keydown', onKey);
window.addEventListener('hashchange', route);
window.addEventListener('resize', () => { if (state.page === 'history') renderHistory(); if (state.page === 'overview') renderOverview(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) closeStream();
  else if (state.authenticated) { connectStream(); ensurePage(state.page, true); }
});
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (state.theme === 'system') applyTheme(); });

applyTheme();
applyDensity();
checkAuth();

function renderPageActions(refresh = true, extra = "") {
  return `<span class="refresh-note" id="refresh-note">${state.lastUpdate ? `diperbarui ${fmtAge((Date.now() - state.lastUpdate) / 1000)}` : "menunggu data"}</span>${extra}${refresh ? `<button class="btn ghost small" data-action="refresh-page">${icon("refresh", 15)} Segarkan</button>` : ""}`;
}

function emptyState(title, description, iconName = "info", action = "") {
  return `<div class="empty-state"><span class="empty-icon">${icon(iconName, 24)}</span><h3>${esc(title)}</h3><p>${esc(description)}</p>${action}</div>`;
}

function panel(title, subtitle, body, actions = "", className = "") {
  return `<section class="panel ${className}"><header class="panel-head"><div><h2>${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div>${actions ? `<div class="panel-actions">${actions}</div>` : ""}</header>${body}</section>`;
}

function metricCard({ label, iconName, value, unit = "", sub, tone = "", spark = "" }) {
  return `<article class="metric-card ${tone}"><div class="metric-head"><span class="metric-icon">${icon(iconName, 17)}</span><span>${esc(label)}</span>${tone === "down" ? `<em class="metric-alert">tinggi</em>` : ""}</div><div class="metric-value">${esc(value)}<small>${esc(unit)}</small></div>${spark ? `<div class="metric-spark"><canvas data-spark="${esc(spark)}" aria-hidden="true"></canvas></div>` : `<div class="metric-spark empty"></div>`}<p class="metric-sub">${esc(sub)}</p></article>`;
}

function renderOverview(view = $("#view")) {
  const target = view || $("#view");
  if (!target) return;
  const o = state.snapshot;
  const actions = renderPageActions();
  if (!o) {
    target.innerHTML = pageHead("overview", actions) + skeletonBlock();
    return;
  }
  const score = healthScore(o.components);
  const issues = o.components.filter((component) => component.state !== "ok");
  const down = o.services.filter((service) => service.state !== "ok").length;
  const tone = issues.some((component) => component.state === "down") ? "down" : issues.length ? "warn" : "ok";
  const headline = tone === "down" ? "Satu komponen butuh perhatian." : tone === "warn" ? "Sistem hidup, ada catatan kecil." : "Semua sistem hidup.";
  const app = o.deploy?.apps?.find((item) => item.id === "intorma") || o.deploy?.apps?.[0] || null;
  const deployState = app?.status === "deploying" ? "deploying" : app?.status === "error" ? "failed" : "ready";
  const latestBackup = o.backups?.latest;
  const activeIncidents = state.incidents?.active || issues;
  const recentIncidents = state.incidents?.incidents || [];
  const cpuTone = o.cpu.percent >= 85 ? "down" : o.cpu.percent >= 65 ? "warn" : "ok";
  const memTone = o.memory.percent >= 90 ? "down" : o.memory.percent >= 75 ? "warn" : "ok";
  const diskTone = o.disk.percent >= 90 ? "down" : o.disk.percent >= 80 ? "warn" : "ok";
  const memUsed = fmtBytes(o.memory.used);
  const memTotal = fmtBytes(o.memory.total);
  const diskUsed = fmtBytes(o.disk.used);
  const diskTotal = fmtBytes(o.disk.total);
  target.innerHTML = `${pageHead("overview", actions)}
    <section class="hero-panel ${tone}">
      <div class="hero-main">
        <div class="hero-copy">
          <p class="hero-kicker"><span class="status-orb ${tone}"></span>${esc(o.host.hostname)} <span class="slash">/</span> ${o.host.wsl ? "wsl2" : esc(o.host.platform)} <span class="slash">/</span> ${o.host.cores} vcpu</p>
          <h2>${headline}</h2>
          <p class="hero-desc">${o.servicesOk}/${o.services.length} layanan inti aktif. Beban mesin ${fmtPct(o.cpu.percent)} dari ${o.host.cores} core, memori ${fmtPct(o.memory.percent)}. ${issues.length ? `${issues.length} komponen sedang dipantau.` : "Tidak ada gangguan yang tercatat."}</p>
          <div class="hero-actions"><button class="btn primary" data-action="deploy-now" data-id="intorma">${icon("deploy", 16)} Deploy in.torma</button><button class="btn ghost" data-action="backup-now">${icon("backups", 16)} Backup sekarang</button><a class="btn ghost" href="https://app.intorma.dpdns.org" target="_blank" rel="noreferrer">${icon("external", 15)} Buka aplikasi</a></div>
        </div>
        <div class="hero-health">
          <div class="health-ring" style="--score:${score}"><div class="health-core"><strong>${score}</strong><span>skor</span></div></div>
          <p class="health-caption">${tone === "ok" ? "operasional" : tone === "warn" ? "pemantauan" : "perlu tindakan"}</p>
          <div class="hero-facts"><span><b>${o.servicesOk}/${o.services.length}</b> layanan</span><span><b>${fmtUptime(o.host.uptime)}</b> uptime</span><span><b>${o.tookMs} ms</b> probe</span></div>
        </div>
      </div>
      <div class="component-strip">
        ${o.components.map((component) => `<a class="component-chip ${component.state}" href="#/services" data-nav="services"><span class="dot ${component.state}"></span><span>${esc(component.label)}</span><b>${component.latencyMs != null ? `${component.latencyMs} ms` : statusLabel(component.state)}</b></a>`).join("")}
      </div>
    </section>
    <div class="kpi-grid">
      ${metricCard({ label: "CPU", iconName: "cpu", value: String(Math.round(o.cpu.percent)), unit: "%", sub: `load ${o.cpu.load.join(" · ")} · ${o.host.cores} core`, tone: cpuTone, spark: "cpu" })}
      ${metricCard({ label: "Memori", iconName: "memory", value: fmtPct(o.memory.percent, 0), sub: `${memUsed} dari ${memTotal}`, tone: memTone, spark: "mem" })}
      ${metricCard({ label: "Penyimpanan", iconName: "disk", value: fmtPct(o.disk.percent, 0), sub: `${diskUsed} dari ${diskTotal}`, tone: diskTone, spark: "disk" })}
      ${metricCard({ label: "Jaringan", iconName: "network", value: fmtRate(o.net.rxBps + o.net.txBps), sub: `↓ ${fmtRate(o.net.rxBps)} · ↑ ${fmtRate(o.net.txBps)}`, tone: "ok", spark: "net" })}
    </div>
    <div class="overview-grid">
      <section class="panel span-2">
        <header class="panel-head"><div><h2>Layanan inti</h2><p>${o.servicesOk} aktif dari ${o.services.length} unit</p></div><div class="panel-actions"><a class="text-link" href="#/services" data-nav="services">kelola ${icon("arrow", 13)}</a></div></header>
        <div class="svc-list">${o.services.map((service) => `<a class="svc-row" href="#/services" data-nav="services"><span class="dot ${service.state}"></span><div class="svc-name"><strong>${esc(service.label)}</strong><small>${esc(service.desc)}</small></div><span class="svc-meta">${service.pid ? `pid ${service.pid}` : statusLabel(service.state)}</span><span class="svc-meta hide-sm">${service.memoryBytes ? fmtBytes(service.memoryBytes) : "—"}</span><span class="chip ${toneOf(service.state)}"><i></i>${statusLabel(service.state)}</span></a>`).join("")}</div>
      </section>
      <section class="panel">
        <header class="panel-head"><div><h2>Perhatian</h2><p>${activeIncidents.length ? `${activeIncidents.length} komponen tidak normal` : "tidak ada gangguan aktif"}</p></div><a class="text-link" href="#/history" data-nav="history">riwayat ${icon("arrow", 13)}</a></header>
        <div class="alert-list">${activeIncidents.length ? activeIncidents.slice(0, 5).map((component) => `<div class="alert-item ${component.state}"><span class="dot ${component.state}"></span><div><strong>${esc(component.label)}</strong><small>${esc(component.detail || statusLabel(component.state))}</small></div><span class="alert-state">${statusLabel(component.state)}</span></div>`).join("") : `<div class="calm-state"><span class="calm-icon">${icon("check", 18)}</span><div><strong>Tenang.</strong><p>Semua komponen merespons normal.</p></div></div>`}</div>
        ${recentIncidents.length ? `<div class="incident-mini"><p class="mini-label">insiden terakhir</p>${recentIncidents.slice(0, 3).map((incident) => `<div class="incident-mini-row"><span class="dot ${incident.to === "ok" ? "ok" : "warn"}"></span><span>${esc(incident.label)}</span><small>${statusLabel(incident.from)} → ${statusLabel(incident.to)} · ${fmtAge((Date.now() - incident.t) / 1000)}</small></div>`).join("")}</div>` : ""}
      </section>
      <section class="panel span-2 trend-panel">
        <header class="panel-head"><div><h2>Tren mesin</h2><p>sampel ±30 detik terakhir</p></div><div class="chart-legend"><span><i class="legend-cpu"></i>CPU</span><span><i class="legend-mem"></i>Memori</span></div></header>
        <div class="chart-canvas overview-chart"><canvas id="overview-trend"></canvas>${(o.trend || []).length < 3 ? `<span class="chart-placeholder">mengumpulkan sampel…</span>` : ""}</div>
      </section>
      <section class="panel">
        <header class="panel-head"><div><h2>Operasional</h2><p>aksi cepat dan status integrasi</p></div></header>
        <div class="ops-list">
          <div class="op-row"><span class="op-icon">${icon("deploy", 17)}</span><div><strong>Deploy</strong><small>${esc(app?.id || "intorma")} · ${statusLabel(deployState)}</small></div><a class="op-link" href="#/deploy" data-nav="deploy">${icon("chevron", 15)}</a></div>
          <div class="op-row"><span class="op-icon">${icon("backups", 17)}</span><div><strong>Backup</strong><small>${latestBackup ? `${fmtBytes(latestBackup.size)} · ${fmtAge(latestBackup.ageSec)}` : "belum tersedia"}</small></div><a class="op-link" href="#/backups" data-nav="backups">${icon("chevron", 15)}</a></div>
          <div class="op-row"><span class="op-icon">${icon("whatsapp", 17)}</span><div><strong>WhatsApp</strong><small>${esc(statusLabel(o.wa.status))}${o.wa.me ? ` · ${phoneOf(o.wa.me)}` : ""}</small></div><a class="op-link" href="#/whatsapp" data-nav="whatsapp">${icon("chevron", 15)}</a></div>
          <div class="op-row"><span class="op-icon">${icon("network", 17)}</span><div><strong>Tunnel publik</strong><small>${esc(o.publicHealth.commit ? `commit ${shortSha(o.publicHealth.commit)}` : o.publicHealth.error || "healthcheck publik")}</small></div><span class="chip ${toneOf(o.publicHealth.state)}"><i></i>${statusLabel(o.publicHealth.state)}</span></div>
        </div>
        <div class="panel-foot"><span class="mono">${esc(o.host.cpuModel)}</span><span>${esc(o.host.release)}</span></div>
      </section>
    </div>`;
  drawSparklines(o.trend || []);
  drawOverviewTrend(o.trend || []);
}

function renderHistory(view = $("#view")) {
  const target = view || $("#view");
  if (!target) return;
  const actions = `<div class="segmented" role="group" aria-label="Rentang riwayat">${[6, 24, 48].map((hours) => `<button class="${state.historyHours === hours ? "active" : ""}" data-action="history-range" data-hours="${hours}">${hours} jam</button>`).join("")}</div>${renderPageActions()}`;
  const data = state.history;
  if (!data) { target.innerHTML = pageHead("history", actions) + skeletonBlock(); return; }
  const samples = data.samples || [];
  const cpuValues = samples.map((sample) => sample.cpu);
  const memValues = samples.map((sample) => sample.mem);
  const avg = (values) => values.length ? values.reduce((sum, value) => sum + Number(value || 0), 0) / values.length : 0;
  const peak = (values) => values.length ? Math.max(...values.map((value) => Number(value || 0))) : 0;
  const incidents = state.incidents?.incidents || [];
  const lastSample = samples[samples.length - 1];
  target.innerHTML = `${pageHead("history", actions)}
    <div class="stat-strip">
      <div class="stat-cell"><span>Rata-rata CPU</span><strong>${fmtPct(avg(cpuValues), 1)}</strong><small>puncak ${fmtPct(peak(cpuValues), 0)}</small></div>
      <div class="stat-cell"><span>Rata-rata memori</span><strong>${fmtPct(avg(memValues), 1)}</strong><small>puncak ${fmtPct(peak(memValues), 0)}</small></div>
      <div class="stat-cell"><span>Lalu lintas masuk</span><strong>${fmtRate(lastSample?.rx || 0)}</strong><small>saat ini</small></div>
      <div class="stat-cell"><span>Sampel tersimpan</span><strong>${samples.length}</strong><small>${data.hours} jam terakhir</small></div>
    </div>
    <div class="chart-grid">
      <section class="panel chart-card span-2"><header class="panel-head"><div><h2>CPU</h2><p>persentase pemakaian seluruh core</p></div><span class="chart-value">${fmtPct(lastSample?.cpu || 0, 1)}</span></header><div class="chart-canvas tall"><canvas id="chart-cpu"></canvas></div></section>
      <section class="panel chart-card"><header class="panel-head"><div><h2>Memori</h2><p>RAM sistem</p></div><span class="chart-value">${fmtPct(lastSample?.mem || 0, 1)}</span></header><div class="chart-canvas"><canvas id="chart-mem"></canvas></div></section>
      <section class="panel chart-card"><header class="panel-head"><div><h2>Jaringan</h2><p>masuk dan keluar</p></div><div class="chart-legend small"><span><i class="legend-rx"></i>masuk</span><span><i class="legend-tx"></i>keluar</span></div></header><div class="chart-canvas"><canvas id="chart-net"></canvas></div></section>
    </div>
    <div class="overview-grid">
      <section class="panel span-2"><header class="panel-head"><div><h2>Catatan insiden</h2><p>transisi komponen yang terdeteksi monitor</p></div><span class="subtle">${incidents.length} catatan</span></header>${incidents.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Waktu</th><th>Komponen</th><th>Transisi</th><th>Detail</th></tr></thead><tbody>${incidents.slice(0, 30).map((incident) => `<tr><td class="mono">${fmtDate(incident.t)}</td><td>${esc(incident.label)}</td><td><span class="state-change"><span>${statusLabel(incident.from)}</span>${icon("chevron", 12)}<b>${statusLabel(incident.to)}</b></span></td><td class="truncate">${esc(incident.detail || "—")}</td></tr>`).join("")}</tbody></table></div>` : emptyState("Belum ada insiden", "Monitor akan mencatat setiap perubahan status komponen di sini.", "check")}</section>
      <section class="panel"><header class="panel-head"><div><h2>Ketersediaan</h2><p>ringkasan jendela ${data.hours} jam</p></div></header><div class="availability"><div class="availability-row"><span>Layanan inti</span><strong>${state.snapshot ? `${state.snapshot.servicesOk}/${state.snapshot.services.length}` : "—"}</strong></div><div class="availability-row"><span>Insiden tercatat</span><strong>${incidents.length}</strong></div><div class="availability-row"><span>Data terakhir</span><strong>${lastSample ? fmtDate(lastSample.t) : "—"}</strong></div><div class="availability-row"><span>Resolusi</span><strong>30 detik</strong></div></div><p class="panel-note">Riwayat disimpan lokal dengan resolusi ±30 detik dan dibatasi agar konsol tetap ringan di mesin 2 core.</p></section>
    </div>`;
  drawHistoryCharts(samples);
}

function serviceButtons(service) {
  const allowed = service.allowedActions || (service.actions ? ["start", "stop", "restart"] : []);
  if (!allowed.length) return `<span class="managed" title="Unit dikelola sistem">${icon("shield", 14)}</span>`;
  const verbs = [];
  if (service.state !== "ok" && allowed.includes("start")) verbs.push(`<button class="icon-btn accent" data-action="service-action" data-unit="${esc(service.unit)}" data-verb="start" title="Nyalakan" aria-label="Nyalakan ${esc(service.label)}">${icon("play", 15)}</button>`);
  if (allowed.includes("restart")) verbs.push(`<button class="icon-btn" data-action="service-action" data-unit="${esc(service.unit)}" data-verb="restart" title="Restart" aria-label="Restart ${esc(service.label)}">${icon("restart", 15)}</button>`);
  if (service.state === "ok" && allowed.includes("stop")) verbs.push(`<button class="icon-btn danger" data-action="service-action" data-unit="${esc(service.unit)}" data-verb="stop" title="Hentikan" aria-label="Hentikan ${esc(service.label)}">${icon("stop", 14)}</button>`);
  return verbs.join("");
}

function renderServices(view = $("#view")) {
  const target = view || $("#view");
  if (!target) return;
  state.serviceFilter = state.serviceFilter || "all";
  const services = state.services || state.snapshot?.services || [];
  const actions = renderPageActions(true);
  if (!services.length) { target.innerHTML = pageHead("services", actions) + skeletonBlock(); return; }
  const ok = services.filter((service) => service.state === "ok").length;
  const filtered = services.filter((service) => state.serviceFilter === "all" ? true : state.serviceFilter === "ok" ? service.state === "ok" : service.state !== "ok");
  target.innerHTML = `${pageHead("services", actions)}
    <div class="filter-bar"><div class="segmented"><button class="${state.serviceFilter === "all" ? "active" : ""}" data-service-filter="all">semua <b>${services.length}</b></button><button class="${state.serviceFilter === "ok" ? "active" : ""}" data-service-filter="ok">aktif <b>${ok}</b></button><button class="${state.serviceFilter === "issues" ? "active" : ""}" data-service-filter="issues">perlu perhatian <b>${services.length - ok}</b></button></div><p class="filter-note">${icon("terminal", 14)} aksi memakai sudo terbatas, hanya unit yang diizinkan</p></div>
    <div class="service-grid">${filtered.map((service) => `<article class="service-card ${service.state}"><div class="service-top"><span class="service-icon">${icon(service.unit.startsWith("cloudflared") ? "network" : service.unit === "docker" ? "containers" : service.unit === "wa-gateway" ? "whatsapp" : service.unit === "pg-backup" ? "backups" : service.unit === "nginx" ? "home" : "services", 19)}</span><div class="service-title"><h3>${esc(service.label)}</h3><code>${esc(service.unit)}</code></div><span class="chip ${toneOf(service.state)}"><i></i>${statusLabel(service.state)}</span></div><p class="service-desc">${esc(service.desc)}</p><div class="service-metrics"><span><small>memori</small><b>${service.memoryBytes ? fmtBytes(service.memoryBytes) : "—"}</b></span><span><small>pid</small><b>${service.pid || "—"}</b></span><span><small>restart</small><b>${service.restarts}</b></span></div><div class="service-foot"><span class="mono">${esc(service.activeSince ? fmtDate(Date.parse(service.activeSince)) : service.subState || "—")}</span><div class="service-actions"><button class="icon-btn" data-action="service-logs" data-unit="${esc(service.unit)}" title="Lihat log" aria-label="Lihat log ${esc(service.label)}">${icon("terminal", 15)}</button>${serviceButtons(service)}</div></div></article>`).join("")}</div>
    ${!filtered.length ? emptyState("Tidak ada unit di filter ini", "Coba pilih semua layanan atau segarkan data.", "services") : ""}
    <div class="panel service-tip"><span>${icon("info", 17)}</span><p>Status dibaca langsung dari systemd setiap ${Math.round((state.meta?.refreshMs || 8000) / 1000)} detik. Tombol stop tersedia untuk unit yang memang dapat dikelola; unit inti konsol tidak diekspos.</p></div>`;
  $$("[data-service-filter]", target).forEach((button) => button.addEventListener("click", () => { state.serviceFilter = button.dataset.serviceFilter; renderServices(); }));
}

function renderContainers(view = $("#view")) {
  const target = view || $("#view");
  if (!target) return;
  const actions = renderPageActions(true, `<button class="btn ghost small" data-action="container-stats">${icon("activity", 15)} Muat statistik</button>`);
  const data = state.containers;
  if (!data) { target.innerHTML = pageHead("containers", actions) + skeletonBlock(); return; }
  const containers = data.containers || [];
  const stats = new Map((state.containerStats?.stats || []).map((row) => [row.name, row]));
  const query = state.containerQuery || "";
  const filtered = containers.filter((container) => !query || `${container.name} ${container.image}`.toLowerCase().includes(query.toLowerCase()));
  target.innerHTML = `${pageHead("containers", actions)}
    <div class="stat-strip compact-strip"><div class="stat-cell"><span>Total</span><strong>${data.summary?.total ?? containers.length}</strong><small>kontainer</small></div><div class="stat-cell"><span>Berjalan</span><strong>${data.summary?.running ?? containers.filter((row) => row.state === "running").length}</strong><small>aktif</small></div><div class="stat-cell"><span>Berhenti</span><strong>${data.summary?.stopped ?? containers.filter((row) => row.state !== "running").length}</strong><small>tidak aktif</small></div><div class="stat-cell"><span>Statistik</span><strong>${state.containerStats ? (state.containerStats.available ? "live" : "n/a") : "idle"}</strong><small>${state.containerStats ? "docker stats" : "muat saat perlu"}</small></div></div>
    ${data.available === false ? `<div class="notice warn">${icon("alert", 17)}<p><strong>Docker tidak dapat dibaca.</strong> ${esc(data.error || "Periksa izin sudo atau status daemon.")}</p></div>` : ""}
    <section class="panel"><header class="panel-head"><div><h2>Daftar kontainer</h2><p>${containers.length} kontainer di host · ${stats.size ? `${stats.size} dengan statistik` : "statistik belum dimuat"}</p></div><div class="table-tools"><label class="search-inline">${icon("search", 14)}<input id="container-search" value="${esc(query)}" placeholder="cari kontainer…" aria-label="Cari kontainer" autocomplete="off"></label></div></header>${filtered.length ? `<div class="table-wrap"><table class="data-table container-table"><thead><tr><th>Kontainer</th><th>Image</th><th>Status</th><th>Port</th><th>CPU</th><th>Memori</th><th></th></tr></thead><tbody>${filtered.map((container) => { const stat = stats.get(container.name); return `<tr><td><div class="container-cell"><span class="dot ${container.state === "running" ? "ok" : "down"}"></span><div><strong>${esc(container.name)}</strong><small class="mono">${esc(container.id.slice(0, 12))}</small></div></div></td><td class="mono truncate" title="${esc(container.image)}">${esc(container.image)}</td><td><span class="chip ${container.state === "running" ? "ok" : "down"}"><i></i>${statusLabel(container.state)}</span><small class="cell-sub">${esc(container.status)}</small></td><td class="mono small-text" title="${esc(container.ports || "")}">${esc(compactPorts(container.ports))}</td><td class="mono">${stat ? esc(stat.cpu) : "—"}</td><td class="mono">${stat ? esc(stat.memory) : "—"}</td><td><button class="icon-btn" data-action="container-logs" data-id="${esc(container.id)}" data-name="${esc(container.name)}" title="Lihat log" aria-label="Lihat log ${esc(container.name)}">${icon("terminal", 15)}</button></td></tr>`; }).join("")}</tbody></table></div>` : emptyState(query ? "Tidak ada kontainer yang cocok" : "Tidak ada kontainer", query ? `Tidak ada nama atau image yang cocok dengan “${query}”. Coba kata kunci lain atau hapus pencarian.` : "Docker belum memiliki kontainer yang bisa ditampilkan.", "containers")}</section>
    <div class="panel service-tip"><span>${icon("shield", 17)}</span><p>Konsol hanya membaca <code>docker ps</code>, <code>docker logs</code>, dan <code>docker stats</code>. Tidak ada aksi start/stop kontainer dari sini.</p></div>`;
  const search = $("#container-search", target);
  if (search) {
    search.addEventListener("input", (event) => { state.containerQuery = event.target.value; const cursor = event.target.selectionStart; renderContainers(); const next = $("#container-search"); if (next) { next.focus(); next.setSelectionRange(cursor, cursor); } });
  }
}

function renderSecurity(view = $("#view")) {
  const target = view || $("#view");
  if (!target) return;
  const actions = renderPageActions(true, `<button class="btn ghost small" data-action="change-password">${icon("key", 15)} Ganti sandi</button>`);
  const data = state.security;
  if (!data) { target.innerHTML = pageHead("security", actions) + skeletonBlock(); return; }
  const ports = data.ports || [];
  const sessions = data.sessions || [];
  const audit = data.audit || [];
  const publicPorts = ports.filter((port) => /^(0\.0\.0\.0|\[::\]|::):/.test(port.address));
  const sshFailed = data.ssh?.failed24h || 0;
  target.innerHTML = `${pageHead("security", actions)}
    <div class="stat-strip"><div class="stat-cell ${sshFailed > 0 ? "warn-cell" : ""}"><span>SSH gagal · 24 jam</span><strong>${sshFailed}</strong><small>${data.ssh?.available ? "dari journalctl" : "log tidak tersedia"}</small></div><div class="stat-cell"><span>Port listen</span><strong>${ports.length}</strong><small>${publicPorts.length} terbuka ke publik</small></div><div class="stat-cell"><span>Firewall UFW</span><strong>${data.ufw ? "aktif" : "nonaktif"}</strong><small>${data.ufw ? "kebijakan aktif" : "periksa konfigurasi"}</small></div><div class="stat-cell"><span>Sesi konsol</span><strong>${sessions.length}</strong><small>${sessions.filter((session) => session.current).length} sesi ini</small></div></div>
    <div class="security-grid">
      <section class="panel span-2"><header class="panel-head"><div><h2>Port yang mendengarkan</h2><p>${publicPorts.length ? `${publicPorts.length} alamat publik terdeteksi` : "tidak ada port publik terdeteksi"}</p></div><span class="subtle mono">ss -ltnp</span></header>${ports.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Alamat</th><th>Port</th><th>Proses</th><th>PID</th><th>Eksposur</th></tr></thead><tbody>${ports.slice(0, 80).map((port) => { const exposed = /^(0\.0\.0\.0|\[::\]|::):/.test(port.address); return `<tr><td class="mono">${esc(port.address)}</td><td class="mono">${port.port}</td><td>${esc(port.process || "—")}</td><td class="mono">${port.pid || "—"}</td><td><span class="chip ${exposed ? "warn" : "ok"}"><i></i>${exposed ? "publik" : "lokal"}</span></td></tr>`; }).join("")}</tbody></table></div>` : emptyState("Port tidak terbaca", "Perintah ss tidak tersedia atau tidak mengembalikan data.", "network")}</section>
      <section class="panel"><header class="panel-head"><div><h2>Sesi konsol</h2><p>${sessions.length} sesi aktif</p></div><button class="text-link" data-action="revoke-sessions">cabut lain</button></header><div class="session-list">${sessions.length ? sessions.map((session) => `<div class="session-row ${session.current ? "current" : ""}"><span class="session-avatar">${session.current ? icon("shield", 15) : icon("key", 15)}</span><div><strong>${session.current ? "Sesi ini" : esc(session.ip)}</strong><small>${esc(session.ua)}</small><small>aktif ${fmtAge((Date.now() - session.last) / 1000)} · berakhir ${fmtDate(session.expires)}</small></div>${session.current ? `<span class="chip ok"><i></i>sekarang</span>` : ""}</div>`).join("") : emptyState("Tidak ada sesi", "Sesi konsol akan muncul di sini.", "key")}</div><div class="panel-foot"><span>${data.passwordConfigured ? "sandi konsol aktif" : "sandi belum diatur"}</span><button class="text-link" data-action="change-password">ubah sandi ${icon("arrow", 12)}</button></div></section>
      <section class="panel span-2"><header class="panel-head"><div><h2>Jejak audit</h2><p>tindakan terbaru dari konsol</p></div><span class="subtle">${audit.length} entri</span></header>${audit.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Waktu</th><th>Aksi</th><th>Detail</th><th>IP</th></tr></thead><tbody>${audit.slice(0, 30).map((event) => `<tr><td class="mono small-text">${fmtDate(event.t)}</td><td><span class="audit-action">${esc(event.action)}</span></td><td class="truncate">${esc(event.detail)}</td><td class="mono small-text">${esc(event.ip)}</td></tr>`).join("")}</tbody></table></div>` : emptyState("Audit masih kosong", "Setiap aksi layanan, deploy, dan berkas akan tercatat di sini.", "shield")}</section>
      <section class="panel"><header class="panel-head"><div><h2>SSH terakhir</h2><p>${data.ssh?.available ? "percobaan gagal 24 jam" : "log tidak tersedia"}</p></div></header>${data.ssh?.recent?.length ? `<pre class="ssh-log">${esc(data.ssh.recent.join("\n"))}</pre>` : `<div class="calm-state small"><span class="calm-icon">${icon("check", 16)}</span><div><strong>Bersih.</strong><p>Tidak ada percobaan gagal terbaru.</p></div></div>`}<div class="panel-foot"><span class="mono">${esc(data.host?.hostname || "host")}</span><span>${esc(data.host?.release || "")}</span></div></section>
    </div>`;
}

function renderDeploy(view = $("#view")) {
  const target = view || $("#view");
  if (!target) return;
  const actions = renderPageActions(true);
  const data = state.deploy;
  if (!data) { target.innerHTML = pageHead("deploy", actions) + skeletonBlock(); return; }
  const apps = data.apps || [];
  const deploying = apps.filter((app) => app.status === "deploying").length;
  target.innerHTML = `${pageHead("deploy", actions)}
    <div class="deploy-summary"><div><p class="eyebrow">deployer lokal</p><h2>${apps.length ? `${apps.length} aplikasi terdaftar` : "Belum ada aplikasi"}</h2><p>${data.configured === false ? esc(data.error || "Deployer belum dikonfigurasi.") : `Terhubung ke deployer${data.latencyMs != null ? ` · ${data.latencyMs} ms` : ""}. ${deploying ? `${deploying} deploy sedang berjalan.` : "Semua antrean kosong."}`}</p></div><div class="deploy-flow"><span>${icon("git", 15)} git pull</span><i></i><span>${icon("download", 15)} install</span><i></i><span>${icon("deploy", 15)} build</span><i></i><span>${icon("restart", 15)} restart</span></div></div>
    ${data.error ? `<div class="notice warn">${icon("alert", 17)}<p><strong>Deployer:</strong> ${esc(data.error)}</p></div>` : ""}
    <div class="deploy-grid">${apps.length ? apps.map((app) => { const last = app.lastDeploy && typeof app.lastDeploy === "object" ? app.lastDeploy : (app.last && typeof app.last === "object" ? app.last : {}); const status = app.status || last.status || (app.lastSha || last.commit ? "ready" : "unknown"); const tone = status === "deploying" ? "warn" : status === "error" || status === "failed" ? "down" : "ok"; const commit = app.lastSha || last.commit || last.sha || app.commit || ""; const finished = (typeof app.lastDeploy === "string" ? app.lastDeploy : null) || last.finishedAt || last.at || app.deployedAt || last.time; const url = app.publicUrl || (app.id === "intorma" ? "https://app.intorma.dpdns.org" : "") || app.tunnelUrl || ""; return `<article class="deploy-card ${tone}"><header><div class="deploy-app-title"><span class="app-mark">${esc((app.name || app.id || "?").slice(0, 1).toUpperCase())}</span><div><h3>${esc(app.name || app.id)}</h3><code>${esc(app.id)}</code></div></div><span class="chip ${toneOf(status)}"><i></i>${esc(status)}</span></header><p class="deploy-repo"><span>${icon("git", 14)}</span>${esc(app.repo || "repo belum diatur")}${app.branch ? ` <b>· ${esc(app.branch)}</b>` : ""}</p><div class="deploy-meta"><span><small>commit</small><b class="mono">${commit ? shortSha(commit) : "—"}</b></span><span><small>terakhir</small><b>${finished ? fmtDate(finished) : "belum pernah"}</b></span><span><small>port</small><b class="mono">${app.port || "—"}</b></span></div><div class="deploy-tags">${app.unitActive || app.unit ? `<span>${icon("services", 12)} unit ${esc(app.unitActive || app.unit)}</span>` : ""}${app.tunnelActive ? `<span>${icon("network", 12)} tunnel ${esc(app.tunnelActive)}</span>` : ""}${app.autoDeploy ? `<span>${icon("activity", 12)} auto</span>` : `<span>${icon("shield", 12)} manual</span>`}${url ? `<a href="${esc(url)}" target="_blank" rel="noreferrer">${icon("external", 12)} buka aplikasi</a>` : ""}</div><footer><button class="btn ghost small" data-action="deploy-logs" data-id="${esc(app.id)}">${icon("terminal", 15)} Log</button><button class="btn primary small" data-action="deploy-now" data-id="${esc(app.id)}" ${status === "deploying" ? "disabled" : ""}>${icon("deploy", 15)} ${status === "deploying" ? "Deploy berjalan" : "Deploy"}</button></footer></article>`; }).join("") : emptyState("Belum ada aplikasi", "Tambahkan aplikasi ke deployer untuk mengaktifkan deploy dari konsol.", "deploy")}</div>
    <div class="deploy-note panel"><span>${icon("info", 17)}</span><div><strong>Deploy berjalan di server, bukan di browser.</strong><p>Konsol hanya memicu antrean deployer lalu memantau status. Log build dapat dibuka kapan saja; halaman ini tidak menahan koneksi selama proses berlangsung.</p></div></div>`;
  if (deploying) scheduleDeployPoll();
}

function fileRow(entry, base) {
  const full = base ? `${base}/${entry.name}` : entry.name;
  const isDir = entry.type === "dir";
  const iconName = isDir ? "files" : entry.type === "symlink" ? "external" : "files";
  const label = esc(entry.name);
  return `<div class="file-row ${entry.type}" data-file-name="${label}"><button class="file-name" data-action="file-open" data-type="${isDir ? "dir" : "file"}" data-path="${esc(full)}" title="${label}" aria-label="${isDir ? "Buka folder" : "Buka"} ${label}">${icon(iconName, 16)}<span>${label}</span>${entry.type === "symlink" ? `<em class="symlink">link</em>` : ""}</button><span class="mono small-text">${isDir ? "folder" : fmtBytes(entry.size)}</span><span class="small-text">${fmtDate(entry.mtime)}</span><span class="mono small-text">${esc(entry.mode)}</span><span class="file-actions">${!isDir ? `<button class="icon-btn" data-action="file-download" data-path="${esc(full)}" title="Unduh" aria-label="Unduh ${label}">${icon("download", 15)}</button>` : ""}${entry.type === "file" ? `<button class="icon-btn" data-action="file-edit" data-path="${esc(full)}" data-name="${label}" title="Edit teks" aria-label="Edit ${label}">${icon("edit", 15)}</button>` : ""}<button class="icon-btn" data-action="file-rename" data-path="${esc(full)}" data-name="${label}" title="Ganti nama" aria-label="Ganti nama ${label}">${icon("rename", 14)}</button><button class="icon-btn danger" data-action="file-delete" data-path="${esc(full)}" data-name="${label}" title="Pindahkan ke sampah" aria-label="Pindahkan ${label} ke sampah">${icon("trash", 14)}</button></span></div>`;
}

function renderFiles(view = $("#view")) {
  const target = view || $("#view");
  if (!target) return;
  const actions = renderPageActions(true, `<button class="btn ghost small" data-action="file-newdir">${icon("plus", 15)} Folder</button><button class="btn primary small" data-action="file-upload">${icon("upload", 15)} Unggah</button>`);
  const data = state.files;
  if (state.filesError) { target.innerHTML = pageHead("files", actions) + `<div class="notice warn">${icon("alert", 17)}<p><strong>Folder tidak dapat dibaca.</strong> ${esc(state.filesError)}</p></div>` + emptyState("Periksa area berkas", "Pastikan FILE_ROOT ada dan dapat dibaca oleh proses konsol.", "files", `<button class="btn ghost small" data-action="refresh-page">${icon("refresh", 15)} Coba lagi</button>`); return; }
  if (!data) { target.innerHTML = pageHead("files", actions) + skeletonBlock(); return; }
  const entries = data.entries || [];
  const parts = String(data.path || "").split("/").filter(Boolean);
  const rootLabel = String(data.root || "root").split("/").filter(Boolean).pop() || "root";
  let accumulated = "";
  const crumbs = [`<button class="crumb-link" data-action="file-open" data-type="dir" data-path="" title="${esc(data.root)}">${icon("home", 13)} ${esc(rootLabel)}</button>`];
  for (const part of parts) { accumulated = accumulated ? `${accumulated}/${part}` : part; crumbs.push(`<span class="crumb-sep">/</span><button class="crumb-link" data-action="file-open" data-type="dir" data-path="${esc(accumulated)}">${esc(part)}</button>`); }
  target.innerHTML = `${pageHead("files", actions)}
    <div class="file-toolbar"><div class="file-crumbs">${crumbs.join("")}</div><div class="file-tools"><label class="search-inline">${icon("search", 14)}<input id="file-search" placeholder="filter nama…" aria-label="Filter nama berkas" autocomplete="off" value="${esc(state.fileQuery || "")}"></label><span class="subtle" id="file-count">${entries.length} item</span></div></div>
    <section class="panel file-panel"><div class="file-head"><span>Nama</span><span>Ukuran</span><span>Diubah</span><span>Mode</span><span></span></div><div class="file-list">${data.parent !== null ? `<div class="file-row parent-row"><button class="file-name" data-action="file-up">${icon("files", 16)}<span>..</span></button><span>—</span><span>—</span><span>—</span><span></span></div>` : ""}${entries.length ? entries.map((entry) => fileRow(entry, data.path)).join("") + `<p class="file-empty" id="file-empty" hidden>Tidak ada berkas yang cocok dengan filter.</p>` : emptyState("Folder ini kosong", "Unggah berkas atau buat folder baru untuk mulai.", "files")}</div></section>
    ${data.truncated ? `<div class="notice warn">${icon("alert", 17)}<p>Folder berisi lebih dari 600 item. Daftar dipotong agar konsol tetap ringan.</p></div>` : ""}
    <div class="file-foot"><span>${icon("shield", 14)} Area aman: <code>${esc(data.root)}</code> · maksimum unggah ${data.maxUploadMb || 25} MB</span><span>Hapus memindahkan item ke sampah konsol.</span></div><input type="file" id="file-upload-input" hidden>`;
  const search = $("#file-search", target);
  const count = $("#file-count", target);
  const empty = $("#file-empty", target);
  const applyFilter = () => {
    const query = String(search?.value || "").toLowerCase();
    let visible = 0;
    $$(".file-row[data-file-name]", target).forEach((row) => {
      const show = row.dataset.fileName.toLowerCase().includes(query);
      row.style.display = show ? "" : "none";
      if (show) visible += 1;
    });
    if (count) count.textContent = query ? `${visible} dari ${entries.length} item` : `${entries.length} item`;
    if (empty) empty.hidden = !query || visible > 0;
  };
  if (search) search.addEventListener("input", () => { state.fileQuery = search.value; applyFilter(); });
  applyFilter();
  const upload = $("#file-upload-input", target);
  if (upload) upload.addEventListener("change", (event) => { const file = event.target.files?.[0]; if (!file) return; if (file.size > (data.maxUploadMb || 25) * 1024 * 1024) { toast(`Berkas melebihi ${data.maxUploadMb || 25} MB`, "warn"); return; } uploadFile(file); event.target.value = ""; });
}

function qrSource(value) {
  if (!value) return "";
  const text = String(value);
  if (text.startsWith("data:image/")) return text;
  if (/^[A-Za-z0-9+/=]{80,}$/.test(text)) return `data:image/png;base64,${text}`;
  return "";
}

function renderWhatsApp(view = $("#view")) {
  const target = view || $("#view");
  if (!target) return;
  const actions = renderPageActions(true, `<button class="btn ghost small" data-action="wa-restart">${icon("restart", 15)} Restart gateway</button>`);
  const wa = state.wa;
  if (!wa) { target.innerHTML = pageHead("whatsapp", actions) + skeletonBlock(); return; }
  const status = wa.status || "unknown";
  const qr = qrSource(state.waQr?.qr || state.waQr?.dataUrl || state.waQr?.image || state.waQr?.qrCode || state.waQr?.data);
  const tone = status === "ready" ? "ok" : status === "qr" || status === "starting" ? "warn" : "down";
  const statusText = status === "ready" ? "Perangkat tertaut" : status === "qr" ? "Menunggu pindai QR" : status === "starting" ? "Gateway menyala" : status === "error" ? "Gateway bermasalah" : statusLabel(status);
  target.innerHTML = `${pageHead("whatsapp", actions)}
    ${wa.configured === false ? `<div class="notice warn">${icon("alert", 17)}<p><strong>Gateway belum dikonfigurasi.</strong> ${esc(wa.error || "WA_API_KEY belum tersedia.")}</p></div>` : ""}
    <div class="wa-layout"><section class="wa-hero ${tone}"><div class="wa-status-top"><span class="wa-logo">${icon("whatsapp", 30)}</span><div><p class="eyebrow">gateway whatsapp</p><h2>${statusText}</h2><p>${status === "ready" ? "Pesan otomatis in.torma siap dikirim." : status === "qr" ? "Buka WhatsApp di ponsel, lalu pindai kode di samping." : "Periksa unit wa-gateway dan koneksi ke gateway."}</p></div><span class="chip ${tone}"><i></i>${esc(status)}</span></div><div class="wa-facts"><div><small>Nomor</small><strong>${wa.me ? phoneOf(wa.me) : "belum tertaut"}</strong></div><div><small>Sesi</small><strong>${esc(wa.session || "intorma")}</strong></div><div><small>Sejak</small><strong>${wa.since ? fmtDate(wa.since) : "—"}</strong></div><div><small>Latensi</small><strong>${wa.latencyMs != null ? `${wa.latencyMs} ms` : "—"}</strong></div></div>${wa.lastError || wa.error ? `<div class="wa-error">${icon("alert", 15)} ${esc(wa.lastError || wa.error)}</div>` : ""}</section>
      <section class="panel wa-qr-panel"><header class="panel-head"><div><h2>${qr ? "Pindai untuk menautkan" : "Status perangkat"}</h2><p>${qr ? "QR berlaku singkat · halaman ini memperbarui otomatis" : "Tidak ada QR aktif"}</p></div>${qr ? `<span class="chip warn"><i></i>qr</span>` : ""}</header>${qr ? `<div class="qr-frame"><img src="${qr}" alt="QR WhatsApp"></div><p class="qr-help">WhatsApp → Perangkat tertaut → Tautkan perangkat. Jangan bagikan kode ini.</p>` : `<div class="qr-placeholder">${icon("qr", 42)}<strong>${status === "ready" ? "Sudah tertaut" : "QR belum tersedia"}</strong><p>${status === "ready" ? "Perangkat sudah terhubung. Tidak perlu memindai ulang." : "Klik segarkan atau restart gateway untuk membuat sesi baru."}</p><button class="btn ghost small" data-action="wa-refresh">${icon("refresh", 15)} Segarkan status</button></div>`}</section></div>
    <div class="wa-lower"><section class="panel"><header class="panel-head"><div><h2>Uji kirim</h2><p>kirim pesan teks melalui sesi aktif</p></div><span class="subtle">hati-hati saat mencoba</span></header><div class="wa-form"><label class="field"><span>Nomor tujuan</span><input id="wa-chat" placeholder="62812xxxxxxx" autocomplete="off"><small>Format internasional tanpa tanda +, dengan kode negara.</small></label><label class="field"><span>Pesan</span><textarea id="wa-text" rows="3" placeholder="Halo, ini pesan uji dari konsol in.torma."></textarea></label><button class="btn primary" data-action="wa-send" ${status !== "ready" ? "disabled" : ""}>${icon("send", 16)} Kirim pesan uji</button>${status !== "ready" ? `<p class="form-hint">Kirim dinonaktifkan sampai perangkat tertaut.</p>` : ""}</div></section><section class="panel"><header class="panel-head"><div><h2>Cara kerja</h2><p>gateway lokal, bukan cloud</p></div></header><div class="how-list"><div><span>01</span><p>Gateway berjalan sebagai unit <code>wa-gateway</code> di port 4010.</p></div><div><span>02</span><p>Konsol memakai API key internal; kredensial tidak pernah dikirim ke browser.</p></div><div><span>03</span><p>Sesi disimpan di server. Jika QR muncul lagi, pindai dari perangkat yang berwenang.</p></div></div></section></div>`;
}

function renderBackups(view = $("#view")) {
  const target = view || $("#view");
  if (!target) return;
  const actions = renderPageActions(true, `<button class="btn primary small" data-action="backup-now">${icon("backups", 15)} Backup sekarang</button>`);
  const data = state.backups;
  if (!data) { target.innerHTML = pageHead("backups", actions) + skeletonBlock(); return; }
  const backups = data.backups || [];
  const latest = data.latest;
  const total = backups.reduce((sum, backup) => sum + Number(backup.size || 0), 0);
  target.innerHTML = `${pageHead("backups", actions)}
    ${data.configured === false ? `<div class="notice warn">${icon("alert", 17)}<p><strong>Folder backup tidak terbaca.</strong> ${esc(data.error || data.dir)}</p></div>` : ""}
    <div class="backup-hero"><div class="backup-latest"><span class="backup-icon">${icon("backups", 26)}</span><div><p class="eyebrow">cadangan terbaru</p><h2>${latest ? fmtAge(latest.ageSec) : "Belum ada backup"}</h2><p>${latest ? `${esc(latest.name)} · ${fmtBytes(latest.size)} · ${fmtDate(latest.mtime)}` : "Jalankan backup pertama untuk mengamankan data PostgreSQL."}</p></div>${latest ? `<a class="btn ghost small" href="/api/backups/download?name=${encodeURIComponent(latest.name)}">${icon("download", 15)} Unduh</a>` : `<button class="btn primary small" data-action="backup-now">${icon("play", 15)} Mulai</button>`}</div><div class="backup-stats"><div><small>Total berkas</small><strong>${backups.length}</strong></div><div><small>Total ukuran</small><strong>${fmtBytes(total)}</strong></div><div><small>Lokasi</small><strong class="mono">${esc(data.dir || "—")}</strong></div><div><small>Retensi</small><strong>14 terbaru</strong></div></div></div>
    <section class="panel"><header class="panel-head"><div><h2>Riwayat cadangan</h2><p>diurutkan dari yang terbaru</p></div><span class="subtle mono">.sql.gz</span></header>${backups.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Berkas</th><th>Ukuran</th><th>Dibuat</th><th>Umur</th><th></th></tr></thead><tbody>${backups.map((backup) => `<tr><td class="mono">${esc(backup.name)}</td><td>${fmtBytes(backup.size)}</td><td>${fmtDate(backup.mtime)}</td><td>${fmtAge(backup.ageSec)}</td><td><a class="icon-btn" href="/api/backups/download?name=${encodeURIComponent(backup.name)}" title="Unduh">${icon("download", 15)}</a></td></tr>`).join("")}</tbody></table></div>` : emptyState("Belum ada cadangan", "Backup PostgreSQL akan muncul di sini setelah pg-backup berjalan.", "backups")}</section>
    <div class="backup-notes"><div class="panel note-card"><span>${icon("clock", 18)}</span><div><strong>Jadwal otomatis</strong><p><code>pg-backup.timer</code> berjalan setiap hari pukul 03.30 waktu server.</p></div></div><div class="panel note-card"><span>${icon("shield", 18)}</span><div><strong>Disimpan lokal</strong><p>Salinan berada di <code>${esc(data.dir || "/opt/stack/backups")}</code>. Untuk pemulihan bencana, salin juga ke lokasi lain.</p></div></div></div>`;
}

function renderSettings(view = $("#view")) {
  const target = view || $("#view");
  if (!target) return;
  const actions = renderPageActions(false);
  const meta = state.meta;
  const themes = [{ id: "dark", label: "Gelap", iconName: "moon" }, { id: "light", label: "Terang", iconName: "sun" }, { id: "system", label: "Sistem", iconName: "settings" }];
  target.innerHTML = `${pageHead("settings", actions)}
    <div class="settings-grid">
      <section class="panel"><header class="panel-head"><div><h2>Tampilan</h2><p>tema mengikuti preferensi perangkat</p></div></header><div class="setting-block"><span class="setting-label">Tema</span><div class="theme-options">${themes.map((theme) => `<button class="theme-option ${state.theme === theme.id ? "active" : ""}" data-action="set-theme" data-theme="${theme.id}"><span>${icon(theme.iconName, 18)}</span><b>${theme.label}</b>${state.theme === theme.id ? `<em>${icon("check", 12)}</em>` : ""}</button>`).join("")}</div></div><div class="setting-row"><div><strong>Mode padat</strong><p>Kurangi ruang vertikal untuk layar kecil atau banyak jendela.</p></div><button class="switch ${state.density === "compact" ? "on" : ""}" data-action="toggle-density" role="switch" aria-checked="${state.density === "compact"}"><span></span></button></div><div class="setting-row"><div><strong>Notifikasi insiden</strong><p>Minta browser memberi tahu saat komponen berubah status.</p></div><button class="switch ${state.notify ? "on" : ""}" data-action="enable-notify" role="switch" aria-checked="${state.notify}"><span></span></button></div></section>
      <section class="panel"><header class="panel-head"><div><h2>Keamanan</h2><p>sesi dan akses konsol</p></div></header><div class="setting-list"><button class="setting-link" data-action="change-password"><span>${icon("key", 17)}</span><div><strong>Ganti sandi konsol</strong><small>minimal 10 karakter · langsung berlaku</small></div>${icon("chevron", 15)}</button><button class="setting-link" data-action="revoke-sessions"><span>${icon("shield", 17)}</span><div><strong>Cabut sesi lain</strong><small>keluarkan perangkat lain yang masih masuk</small></div>${icon("chevron", 15)}</button><button class="setting-link danger" data-action="logout"><span>${icon("logout", 17)}</span><div><strong>Keluar dari konsol</strong><small>akhiri sesi di peramban ini</small></div>${icon("chevron", 15)}</button></div><p class="panel-note">Cookie sesi memakai HttpOnly, SameSite=Lax, dan Secure saat diakses lewat HTTPS.</p></section>
      <section class="panel"><header class="panel-head"><div><h2>Informasi konsol</h2><p>runtime dan alamat</p></div></header><div class="info-list"><div><span>Versi</span><b>${meta ? `v${esc(meta.version)}` : "—"}</b></div><div><span>Node.js</span><b class="mono">${meta ? esc(meta.node) : "—"}</b></div><div><span>Host</span><b>${meta ? esc(meta.host) : "—"}</b></div><div><span>Refresh</span><b>${meta ? `${meta.refreshMs / 1000} detik` : "8 detik"}</b></div><div><span>Uptime proses</span><b>${meta ? fmtUptime(meta.uptime) : "—"}</b></div><div><span>Area berkas</span><b class="mono">${meta ? esc(meta.fileRoot) : "/opt"}</b></div>${meta && meta.canonicalOrigin ? `<div><span>Alamat kanonis</span><b class="mono">${esc(meta.canonicalOrigin)}</b></div>` : ""}</div><div class="inline-actions"><button class="btn ghost small" data-action="copy" data-value="${esc((meta && meta.canonicalOrigin) || location.origin)}" data-message="URL konsol disalin">${icon("copy", 14)} Salin URL konsol</button><a class="btn ghost small" href="https://app.intorma.dpdns.org" target="_blank" rel="noreferrer">${icon("external", 14)} Buka aplikasi</a></div></section>
      <section class="panel"><header class="panel-head"><div><h2>Pintasan</h2><p>lebih cepat dari menu</p></div></header><div class="shortcut-list"><div><kbd>${IS_MAC ? "⌘" : "Ctrl"}</kbd><kbd>K</kbd><span>command palette</span></div><div><kbd>/</kbd><span>cari halaman</span></div><div><kbd>Esc</kbd><span>tutup dialog</span></div><div><kbd>↑</kbd><kbd>↓</kbd><span>pilih perintah</span></div></div><div class="about-note"><span class="brand-lockup brand-lockup--on-dark" role="img" aria-label="in.torma.dev — Creative without idea"><img class="brand-logo" src="/intorma-logo-white.svg" alt=""><span class="brand-dev">.DEV</span></span><span class="brand-lockup brand-lockup--on-light" role="img" aria-label="in.torma.dev — Creative without idea"><img class="brand-logo" src="/intorma-logo-dark.svg" alt=""><span class="brand-dev">.DEV</span></span><div><strong>konsol home server</strong><p>Status layanan dan operasi server dalam satu antarmuka.</p></div></div></section>
    </div>`;
}

function drawSparklines(samples) {
  $$("[data-spark]").forEach((canvas) => {
    const key = canvas.dataset.spark;
    const values = (samples || []).map((sample) => key === "net" ? Number(sample.rx || 0) + Number(sample.tx || 0) : Number(sample[key] || 0));
    drawSparkline(canvas, values, key);
  });
}

function withAlpha(color, alpha) {
  const value = String(color || "").trim();
  const hex = value.replace("#", "");
  if (/^[0-9a-f]{6}$/i.test(hex)) return `#${hex}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`;
  if (/^[0-9a-f]{3}$/i.test(hex)) return `#${hex.split("").map((c) => c + c).join("")}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`;
  if (value.startsWith("rgb(")) return value.replace("rgb(", "rgba(").replace(")", `, ${alpha})`);
  return value;
}

function smoothBeziers(context, points) {
  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[index - 1] || points[index];
    const p1 = points[index];
    const p2 = points[index + 1];
    const p3 = points[index + 2] || p2;
    const tension = 0.16;
    context.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) * tension, p1[1] + (p2[1] - p0[1]) * tension,
      p2[0] - (p3[0] - p1[0]) * tension, p2[1] - (p3[1] - p1[1]) * tension,
      p2[0], p2[1]
    );
  }
}

function drawSparkline(canvas, values, key) {
  const setup = setupCanvas(canvas);
  if (!setup) return;
  const { context, width, height } = setup;
  const { primary, secondary } = chartColors();
  const colors = { cpu: primary, mem: secondary, disk: secondary, net: secondary };
  const color = colors[key] || primary;
  if (!values.length) {
    context.strokeStyle = "rgba(148, 163, 184, 0.2)";
    context.setLineDash([3, 4]);
    context.beginPath(); context.moveTo(0, height * 0.65); context.lineTo(width, height * 0.65); context.stroke();
    return;
  }
  const series = values.length < 2 ? [values[0] || 0, values[0] || 0] : values;
  const min = Math.min(...series);
  const max = Math.max(...series);
  const range = max - min || 1;
  const step = width / (series.length - 1);
  const points = series.map((value, index) => [index * step, height - 5 - (value - min) / range * (height - 14)]);
  const gradient = context.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, withAlpha(color, 0.3));
  gradient.addColorStop(1, withAlpha(color, 0));
  context.beginPath();
  context.moveTo(points[0][0], height);
  context.lineTo(points[0][0], points[0][1]);
  smoothBeziers(context, points);
  context.lineTo(points[points.length - 1][0], height);
  context.closePath();
  context.fillStyle = gradient;
  context.fill();
  context.beginPath();
  context.moveTo(points[0][0], points[0][1]);
  smoothBeziers(context, points);
  context.lineJoin = "round";
  context.lineCap = "round";
  context.strokeStyle = withAlpha(color, 0.16);
  context.lineWidth = 4.5;
  context.stroke();
  context.strokeStyle = color;
  context.lineWidth = 1.5;
  context.stroke();
  const last = points[points.length - 1];
  context.beginPath(); context.arc(last[0], last[1], 3.6, 0, Math.PI * 2); context.fillStyle = withAlpha(color, 0.22); context.fill();
  context.beginPath(); context.arc(last[0], last[1], 1.7, 0, Math.PI * 2); context.fillStyle = color; context.fill();
}

function setupCanvas(canvas) {
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(80, Math.round(rect.width || canvas.parentElement?.clientWidth || 220));
  const height = Math.max(30, Math.round(rect.height || canvas.parentElement?.clientHeight || 48));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, width, height);
  return { context, width, height };
}

function chartGrid(context, width, height, pad, maxValue, unit, samples) {
  const style = getComputedStyle(document.documentElement);
  const line = style.getPropertyValue("--line").trim() || "rgba(148,163,184,.18)";
  const muted = style.getPropertyValue("--muted").trim() || "#94a3b8";
  let factor = 1;
  let suffix = unit;
  if (unit === "M" && maxValue < 1) { factor = 1000; suffix = "K"; }
  context.font = "10px Geist Mono, monospace";
  context.textAlign = "right";
  context.textBaseline = "middle";
  for (let index = 0; index <= 4; index += 1) {
    const value = maxValue * index / 4;
    const y = pad.t + (height - pad.t - pad.b) * (1 - index / 4);
    context.strokeStyle = line;
    context.lineWidth = 1;
    context.beginPath(); context.moveTo(pad.l, y); context.lineTo(width - pad.r, y); context.stroke();
    context.fillStyle = muted;
    context.fillText(`${Math.round(value * factor)}${suffix}`, pad.l - 8, y);
  }
  if (samples.length) {
    context.textAlign = "left";
    context.textBaseline = "top";
    const ticks = 3;
    for (let index = 0; index < ticks; index += 1) {
      const ratio = ticks === 1 ? 0 : index / (ticks - 1);
      const sample = samples[Math.round(ratio * (samples.length - 1))];
      const x = pad.l + (width - pad.l - pad.r) * ratio;
      context.textAlign = index === 0 ? "left" : index === ticks - 1 ? "right" : "center";
      context.fillStyle = muted;
      context.fillText(fmtClock(sample.t), x, height - pad.b + 8);
    }
  }
}

function drawSeriesChart(canvas, samples, series, options = {}) {
  const setup = setupCanvas(canvas);
  if (!setup) return;
  const { context, width, height } = setup;
  if (!samples.length) {
    context.fillStyle = "rgba(148,163,184,.65)";
    context.font = "12px Geist, sans-serif";
    context.textAlign = "center";
    context.fillText("Belum ada sampel untuk rentang ini", width / 2, height / 2);
    return;
  }
  const pad = { l: 44, r: 12, t: 14, b: 24 };
  const max = options.max || Math.max(1, ...series.flatMap((item) => samples.map((sample) => Number(item.value(sample) || 0)))) * 1.15;
  chartGrid(context, width, height, pad, max, options.unit || "", samples);
  const plotWidth = width - pad.l - pad.r;
  const plotHeight = height - pad.t - pad.b;
  const bottom = pad.t + plotHeight;
  const markers = [];
  context.save();
  context.beginPath();
  context.rect(pad.l, pad.t - 2, plotWidth + 4, plotHeight + 4);
  context.clip();
  for (const item of series) {
    const values = samples.map((sample) => Math.max(0, Number(item.value(sample) || 0)));
    const points = values.map((value, index) => [
      pad.l + (samples.length > 1 ? index / (samples.length - 1) : 0) * plotWidth,
      pad.t + plotHeight - Math.min(1, value / max) * plotHeight
    ]);
    const gradient = context.createLinearGradient(0, pad.t, 0, bottom);
    gradient.addColorStop(0, withAlpha(item.color, 0.22));
    gradient.addColorStop(1, withAlpha(item.color, 0));
    context.beginPath();
    context.moveTo(points[0][0], bottom);
    context.lineTo(points[0][0], points[0][1]);
    smoothBeziers(context, points);
    context.lineTo(points[points.length - 1][0], bottom);
    context.closePath();
    context.fillStyle = gradient;
    context.fill();
    context.beginPath();
    context.moveTo(points[0][0], points[0][1]);
    smoothBeziers(context, points);
    context.lineJoin = "round";
    context.lineCap = "round";
    context.strokeStyle = withAlpha(item.color, 0.16);
    context.lineWidth = 6;
    context.stroke();
    context.strokeStyle = item.color;
    context.lineWidth = 1.8;
    context.stroke();
    markers.push({ color: item.color, point: points[points.length - 1] });
  }
  context.restore();
  for (const marker of markers) {
    context.beginPath(); context.arc(marker.point[0], marker.point[1], 5, 0, Math.PI * 2); context.fillStyle = withAlpha(marker.color, 0.18); context.fill();
    context.beginPath(); context.arc(marker.point[0], marker.point[1], 2.2, 0, Math.PI * 2); context.fillStyle = marker.color; context.fill();
  }
}

function chartColors() {
  const style = getComputedStyle(document.documentElement);
  return {
    primary: style.getPropertyValue("--chart-primary").trim() || "#ededed",
    secondary: style.getPropertyValue("--chart-secondary").trim() || "#73737a",
    info: style.getPropertyValue("--info").trim() || "#6aa8ff",
    warn: style.getPropertyValue("--warn").trim() || "#e2b341",
    rx: style.getPropertyValue("--chart-rx").trim() || style.getPropertyValue("--info").trim() || "#3ecf8e",
    tx: style.getPropertyValue("--chart-tx").trim() || style.getPropertyValue("--warn").trim() || "#f5a623"
  };
}

function drawOverviewTrend(samples) {
  const canvas = $("#overview-trend");
  if (!canvas) return;
  const { primary, secondary } = chartColors();
  drawSeriesChart(canvas, samples || [], [
    { color: primary, value: (sample) => sample.cpu },
    { color: secondary, value: (sample) => sample.mem }
  ], { max: 100, unit: "%" });
}

function drawHistoryCharts(samples) {
  const { primary, secondary, rx, tx } = chartColors();
  drawSeriesChart($("#chart-cpu"), samples, [{ color: primary, value: (sample) => sample.cpu }], { max: 100, unit: "%" });
  drawSeriesChart($("#chart-mem"), samples, [{ color: secondary, value: (sample) => sample.mem }], { max: 100, unit: "%" });
  const netMax = Math.max(1, ...samples.map((sample) => Math.max(Number(sample.rx || 0), Number(sample.tx || 0)))) * 8 / 1e6 * 1.15;
  drawSeriesChart($("#chart-net"), samples, [
    { color: rx, value: (sample) => Number(sample.rx || 0) * 8 / 1e6 },
    { color: tx, value: (sample) => Number(sample.tx || 0) * 8 / 1e6 }
  ], { max: netMax, unit: "M" });
}
