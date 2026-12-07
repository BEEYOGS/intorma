export const ENGINES = {
  google: { label: 'Google', url: 'https://www.google.com/search?q=' },
  duckduckgo: { label: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
  bing: { label: 'Bing', url: 'https://www.bing.com/search?q=' }
};

export const DEFAULT_SHORTCUTS = [
  { name: 'Konsol Intorma', url: 'https://console.intorma.dpdns.org/', mark: 'IN' },
  { name: 'YouTube', url: 'https://www.youtube.com/', mark: 'YT' },
  { name: 'GitHub', url: 'https://github.com/', mark: 'GH' },
  { name: 'Wikipedia', url: 'https://id.wikipedia.org/', mark: 'W' },
  { name: 'Google', url: 'https://www.google.com/', mark: 'G' },
  { name: 'ChatGPT', url: 'https://chatgpt.com/', mark: 'AI' },
  { name: 'Gmail', url: 'https://mail.google.com/', mark: 'M' },
  { name: 'Tailscale', url: 'https://login.tailscale.com/admin/machines', mark: 'TS' }
];

export function cleanHttp(value) {
  try {
    const url = new URL(String(value));
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
  } catch { /* bukan URL valid */ }
  return null;
}

export function hostOf(url) {
  try {
    return new URL(String(url)).hostname.replace(/^www\./, '');
  } catch {
    return String(url || '').replace(/^https?:\/\//, '').split('/')[0] || 'web';
  }
}

export function initialOf(value) {
  const clean = String(value || '?').trim();
  return (clean.charAt(0) || '?').toUpperCase();
}

export function searchURL(query, engine) {
  const chosen = ENGINES[engine] || ENGINES.google;
  return chosen.url + encodeURIComponent(query);
}

function isLocalHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0' || hostname === '[::1]';
}

function isIPv4(hostname) {
  const parts = hostname.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => /^\d+$/.test(part) && Number(part) >= 0 && Number(part) <= 255);
}

export function toURL(input, engine) {
  const value = String(input || '').trim();
  if (!value) return null;
  const lower = value.toLowerCase();
  const scheme = lower.split(':')[0];
  const known = ['http', 'https', 'file', 'ftp', 'mailto', 'javascript', 'data', 'about'];
  if (known.indexOf(scheme) >= 0) {
    if (lower.indexOf('http://') === 0 || lower.indexOf('https://') === 0) {
      return cleanHttp(value) || searchURL(value, engine);
    }
    return searchURL(value, engine);
  }
  if (/\s/.test(value)) return searchURL(value, engine);
  const hostCandidate = value.split(/[/?#]/)[0];
  if (!hostCandidate) return searchURL(value, engine);
  let hostname = hostCandidate;
  let port = '';
  if (hostCandidate.charAt(0) === '[') {
    const close = hostCandidate.indexOf(']');
    if (close >= 0) hostname = hostCandidate.slice(0, close + 1);
  } else {
    const colon = hostCandidate.lastIndexOf(':');
    if (colon > 0) {
      const maybePort = hostCandidate.slice(colon + 1);
      if (/^\d+$/.test(maybePort)) {
        hostname = hostCandidate.slice(0, colon);
        port = maybePort;
      }
    }
  }
  if (isLocalHost(hostname) || isIPv4(hostname)) return 'http://' + value;
  if (value.indexOf(':') >= 0 && !port && hostname === hostCandidate) return searchURL(value, engine);
  if (hostname.indexOf('.') >= 0) return 'https://' + value;
  return searchURL(value, engine);
}

export function safeIcon(url) {
  if (typeof url !== 'string') return '';
  const value = url.trim();
  if (!value || value.length > 40000) return '';
  if (value.startsWith('https://') || value.startsWith('http://') || value.startsWith('data:image/')) return value;
  return '';
}

export function formatTime(ts) {
  const date = new Date(ts);
  return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
}

export function dayLabel(ts) {
  const date = new Date(ts);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  if (day === today) return 'Hari ini';
  if (day === today - 86400000) return 'Kemarin';
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

export function shortTime(ts) {
  const label = dayLabel(ts);
  if (label === 'Hari ini') return formatTime(ts);
  if (label === 'Kemarin') return 'Kemarin';
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(ts);
}

export function formatBytes(value) {
  const size = Number(value) || 0;
  if (size < 1024) return size + ' B';
  if (size < 1024 * 1024) return (size / 1024).toFixed(1) + ' KB';
  if (size < 1024 * 1024 * 1024) return (size / 1024 / 1024).toFixed(1) + ' MB';
  return (size / 1024 / 1024 / 1024).toFixed(2) + ' GB';
}

export function compactUrl(url) {
  const host = hostOf(url);
  if (!host) return '';
  return host;
}

export function tryCall(wv, method) {
  try {
    return wv && typeof wv[method] === 'function' ? wv[method]() : false;
  } catch {
    return false;
  }
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
