import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import { promises as fs } from 'node:fs';
import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Store } from './lib/store.mjs';
import {
  getOverview, getSecurity, getContainers, getContainerStats, getContainerLogs,
  getDeploy, triggerDeploy, getDeployLogs, getWa, getWaQr, restartWa, sendWaText,
  getBackups, runBackup, getServiceLogs, serviceAction, SERVICE_DEFS
} from './lib/probes.mjs';
import { listFiles, statFile, downloadStream, readText, writeText, makeDir, renameEntry, trashEntry, uploadTarget, cleanupTrash, FILE_ROOT } from './lib/files.mjs';
import { errorMessage, safeEqual, ageSeconds, clamp } from './lib/util.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(HERE, 'public');
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(HERE, 'data'));
const LEGACY_DIR = path.resolve(process.env.LEGACY_DATA_DIR || '/opt/dashboard');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const VERSION = '5.2.0';
const STARTED_AT = Date.now();
const REFRESH_MS = clamp(Number(process.env.REFRESH_MS) || 8000, 4000, 60000);
const COOKIE = 'intorma_console';
const MAX_CLIENTS = 24;
let password = String(process.env.CONSOLE_PASSWORD || '');

// Alias domain: host lama dialihkan ke host kanonik (301/308) tanpa mengubah isi.
const CANONICAL_ORIGIN = String(process.env.CONSOLE_CANONICAL_ORIGIN || '').trim().replace(/\/+$/, '');
const ALLOWED_ORIGINS = String(process.env.CONSOLE_ALLOWED_ORIGINS || '')
  .split(',')
  .map((value) => value.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const STATIC_NAMES = ['index.html', 'app.js', 'styles.css', 'favicon.svg', 'manifest.webmanifest', 'intorma-logo-white.svg', 'intorma-logo-dark.svg'];

const store = new Store(DATA_DIR, LEGACY_DIR);
const clients = new Set();
const attempts = new Map();
const staticFiles = new Map();
let ticking = false;
let tickTimer = null;
let heartbeat = null;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function headersBase(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self'; object-src 'none'");
}

function json(res, status, data) {
  const raw = Buffer.from(JSON.stringify(data));
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (raw.length > 2048 && /\bgzip\b/.test(String(res.req?.headers?.['accept-encoding'] || ''))) {
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.end(zlib.gzipSync(raw));
    return;
  }
  res.setHeader('Content-Length', String(raw.length));
  res.end(raw);
}

function fail(res, status, message) {
  json(res, status, { ok: false, error: message });
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const at = part.indexOf('=');
    if (at < 0) continue;
    const key = part.slice(0, at).trim();
    if (!key) continue;
    try { out[key] = decodeURIComponent(part.slice(at + 1).trim()); } catch { out[key] = part.slice(at + 1).trim(); }
  }
  return out;
}

function sessionToken(req) {
  return parseCookies(req.headers.cookie)[COOKIE] || '';
}

function isHttps(req) {
  return req.socket.encrypted || String(req.headers['x-forwarded-proto'] || '').includes('https') || String(req.headers['cf-visitor'] || '').includes('https');
}

function setSessionCookie(req, res, raw, maxAge) {
  const secure = isHttps(req) ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(raw)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
}

function clientIp(req) {
  const forwarded = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const raw = forwarded || req.socket.remoteAddress || 'lokal';
  return raw.replace(/^::ffff:/, '');
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const allowed = new Set([req.headers.host, String(req.headers['x-forwarded-host'] || '').split(',')[0].trim()]);
    for (const candidate of [process.env.CONSOLE_ORIGIN, CANONICAL_ORIGIN, ...ALLOWED_ORIGINS]) {
      if (!candidate) continue;
      try { allowed.add(new URL(candidate).host); } catch { /* abaikan */ }
    }
    return allowed.has(parsed.host);
  } catch { return false; }
}

function canonicalHost() {
  if (!CANONICAL_ORIGIN) return '';
  try { return new URL(CANONICAL_ORIGIN).host; } catch { return ''; }
}

function requestHost(req) {
  return String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
}

function rateLimit(ip) {
  const now = Date.now();
  const record = attempts.get(ip);
  if (!record || record.reset < now) {
    attempts.set(ip, { count: 1, reset: now + 5 * 60 * 1000 });
    return { allowed: true, remaining: 7 };
  }
  if (record.count >= 8) return { allowed: false, remaining: 0, retrySec: Math.ceil((record.reset - now) / 1000) };
  record.count += 1;
  return { allowed: true, remaining: Math.max(0, 8 - record.count) };
}

async function readBody(req, limit = 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('permintaan terlalu besar');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJsonBody(req, limit = 1024 * 1024) {
  const raw = await readBody(req, limit);
  if (!raw.length) return {};
  try { return JSON.parse(raw.toString('utf8')); } catch { throw new Error('JSON tidak valid'); }
}

async function changePassword(next) {
  await new Promise((resolve, reject) => {
    const child = spawn('/usr/bin/sudo', ['-n', '/usr/local/sbin/intorma-console-set-password'], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stderr = '';
    let stdout = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(stdout.trim());
      else reject(new Error(stderr.trim() || `helper keluar dengan kode ${code}`));
    });
    child.stdin.end(`${next}\n`);
  });
}

function buildAsset(name, body, stat) {
  const ext = path.extname(name);
  const gzip = ext === '.html' || ext === '.js' || ext === '.css' || ext === '.svg' || ext === '.webmanifest' ? zlib.gzipSync(body) : null;
  return {
    body,
    gzip,
    type: MIME[ext] || 'application/octet-stream',
    etag: `"${createHash('sha256').update(body).digest('hex').slice(0, 20)}"`,
    mtimeMs: stat?.mtimeMs ?? 0,
    size: body.length
  };
}

async function loadAsset(name) {
  const full = path.join(PUBLIC_DIR, name);
  const stat = await fs.stat(full);
  const body = await fs.readFile(full);
  return buildAsset(name, body, stat);
}

async function loadStatic() {
  for (const name of STATIC_NAMES) {
    try {
      staticFiles.set(`/${name}`, await loadAsset(name));
    } catch (error) {
      if (name === 'index.html') throw error;
    }
  }
  const fontDir = path.join(PUBLIC_DIR, 'fonts');
  try {
    for (const entry of await fs.readdir(fontDir, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.woff2$/.test(entry.name)) continue;
      const name = `/fonts/${entry.name}`;
      const body = await fs.readFile(path.join(fontDir, entry.name));
      staticFiles.set(name, { body, gzip: null, type: 'font/woff2', etag: `"${body.length.toString(16)}"`, mtimeMs: 0, size: body.length });
    }
  } catch { /* font opsional */ }
}

// Aset dimuat ulang otomatis saat berkas di disk berubah, jadi unggahan lewat
// file manager langsung aktif tanpa perlu restart unit.
let staticCheckedAt = 0;
async function refreshStatic(force = false) {
  const now = Date.now();
  if (!force && now - staticCheckedAt < 1500) return false;
  staticCheckedAt = now;
  let changed = false;
  for (const name of STATIC_NAMES) {
    const key = `/${name}`;
    const cached = staticFiles.get(key);
    try {
      const stat = await fs.stat(path.join(PUBLIC_DIR, name));
      if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) continue;
      staticFiles.set(key, await loadAsset(name));
      changed = true;
      console.log(`[console] aset dimuat ulang: ${name}`);
    } catch { /* berkas hilang: pertahankan cache lama */ }
  }
  return changed;
}

// Aset diberi cap versi di HTML agar peramban dan edge cache tidak menyajikan
// CSS/JS lama setelah deploy (Cloudflare memberi TTL peramban sendiri).
let versionedIndex = { signature: '', asset: null };
function withAssetVersions(asset) {
  const css = staticFiles.get('/styles.css');
  const js = staticFiles.get('/app.js');
  const signature = `${asset.etag}|${css?.etag || ''}|${js?.etag || ''}`;
  if (versionedIndex.signature === signature) return versionedIndex.asset;
  const tag = (entry) => (entry ? entry.etag.replace(/"/g, '').slice(0, 10) : 'dev');
  const body = Buffer.from(asset.body.toString('utf8')
    .replace('/styles.css"', `/styles.css?v=${tag(css)}"`)
    .replace('/app.js"', `/app.js?v=${tag(js)}"`), 'utf8');
  versionedIndex = { signature, asset: buildAsset('index.html', body, { mtimeMs: asset.mtimeMs }) };
  return versionedIndex.asset;
}

function serveStatic(req, res, pathname) {
  const key = pathname === '/' ? '/index.html' : pathname;
  let asset = staticFiles.get(key);
  if (!asset) return false;
  if (key === '/index.html') asset = withAssetVersions(asset);
  const isFont = key.startsWith('/fonts/');
  res.setHeader('Content-Type', asset.type);
  res.setHeader('Cache-Control', isFont ? 'public, max-age=31536000, immutable' : 'no-cache');
  res.setHeader('ETag', asset.etag);
  if (req.headers['if-none-match'] === asset.etag) { res.statusCode = 304; res.end(); return true; }
  const gzip = !!asset.gzip && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
  if (gzip) {
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Content-Length', String(asset.gzip.length));
    res.end(asset.gzip);
  } else {
    res.setHeader('Content-Length', String(asset.body.length));
    res.end(asset.body);
  }
  return true;
}

function decorate(overview) {
  return {
    ...overview,
    trend: store.historyFor(2).slice(-60),
    meta: {
      version: VERSION,
      node: process.version,
      refreshMs: REFRESH_MS,
      uptime: Math.round(process.uptime()),
      startedAt: new Date(STARTED_AT).toISOString(),
      fileRoot: FILE_ROOT
    }
  };
}

function broadcast(overview) {
  if (!clients.size) return;
  const payload = `data: ${JSON.stringify(decorate(overview))}\n\n`;
  for (const client of clients) {
    try {
      if (client.writableEnded) { clients.delete(client); continue; }
      client.write(payload);
    } catch { clients.delete(client); }
  }
}

async function stream(req, res) {
  if (clients.size >= MAX_CLIENTS) return fail(res, 503, 'terlalu banyak koneksi langsung');
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.write('retry: 3000\n\n');
  clients.add(res);
  try {
    const overview = await getOverview(false);
    res.write(`data: ${JSON.stringify(decorate(overview))}\n\n`);
  } catch (error) {
    res.write(`data: ${JSON.stringify({ error: errorMessage(error) })}\n\n`);
  }
  req.on('close', () => clients.delete(res));
  res.on('close', () => clients.delete(res));
}

async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const overview = await getOverview(true);
    store.observeComponents(overview.components);
    store.addSample({
      cpu: overview.cpu.percent, mem: overview.memory.percent, disk: overview.disk.percent,
      rx: overview.net.rxBps, tx: overview.net.txBps,
      services: overview.servicesOk, down: overview.services.filter((service) => service.state !== 'ok').length
    });
    broadcast(overview);
  } catch (error) {
    console.error('[monitor]', errorMessage(error));
  } finally {
    ticking = false;
  }
}

async function handleApi(req, res, url, ip) {
  const method = req.method || 'GET';
  const parts = url.pathname.split('/').filter(Boolean);
  const token = sessionToken(req);

  if (url.pathname === '/api/health') return json(res, 200, { ok: true, console: true, version: VERSION, time: new Date().toISOString() });
  if (url.pathname === '/api/auth/login' && method === 'POST') {
    if (!sameOrigin(req)) return fail(res, 403, 'origin tidak diizinkan');
    if (!password) return fail(res, 503, 'CONSOLE_PASSWORD belum diatur');
    const limit = rateLimit(ip);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retrySec));
      return fail(res, 429, `terlalu banyak percobaan, coba lagi ${Math.ceil(limit.retrySec / 60)} menit`);
    }
    const body = await readJsonBody(req, 16 * 1024);
    if (!safeEqual(body.password || '', password)) {
      store.auditEvent('auth.login.gagal', `sisa ${limit.remaining}`, ip);
      return fail(res, 401, 'sandi konsol tidak cocok');
    }
    const session = await store.createSession(ip, req.headers['user-agent']);
    setSessionCookie(req, res, session.raw, 7 * 24 * 60 * 60);
    store.auditEvent('auth.login', `sesi ${session.session.id.slice(0, 10)}`, ip);
    return json(res, 200, { ok: true, expiresAt: session.session.exp, version: VERSION });
  }
  if (url.pathname === '/api/auth/me' && method === 'GET') {
    const session = store.getSession(token);
    if (!session) return json(res, 200, { ok: false, authenticated: false, version: VERSION });
    return json(res, 200, { ok: true, authenticated: true, expiresAt: session.exp, version: VERSION });
  }
  if (url.pathname === '/api/auth/logout' && method === 'POST') {
    store.revokeSession(token);
    store.auditEvent('auth.logout', 'sesi diakhiri', ip);
    setSessionCookie(req, res, '', 0);
    return json(res, 200, { ok: true });
  }

  const session = store.getSession(token);
  if (!session) return fail(res, 401, 'sesi konsol tidak valid');
  if (!['GET', 'HEAD'].includes(method) && !sameOrigin(req)) return fail(res, 403, 'origin tidak diizinkan');

  if (url.pathname === '/api/auth/password' && method === 'POST') {
    const body = await readJsonBody(req, 16 * 1024);
    if (!body.current || !safeEqual(body.current, password)) return fail(res, 401, 'sandi saat ini salah');
    const next = String(body.next || '');
    if (next.length < 10 || next.length > 128) return fail(res, 400, 'sandi baru harus 10–128 karakter');
    await changePassword(next);
    password = next;
    store.auditEvent('auth.password', 'sandi konsol diperbarui', ip);
    return json(res, 200, { ok: true, message: 'sandi diperbarui' });
  }

  if (url.pathname === '/api/overview' && method === 'GET') {
    const overview = await getOverview(false);
    store.observeComponents(overview.components);
    return json(res, 200, decorate(overview));
  }
  if (url.pathname === '/api/stream' && method === 'GET') return stream(req, res);

  if (url.pathname === '/api/meta' && method === 'GET') {
    return json(res, 200, {
      version: VERSION, node: process.version, startedAt: new Date(STARTED_AT).toISOString(),
      uptime: Math.round(process.uptime()), refreshMs: REFRESH_MS, host: os.hostname(),
      fileRoot: FILE_ROOT,
      canonicalOrigin: CANONICAL_ORIGIN || null,
      publicOrigin: process.env.CONSOLE_ORIGIN || null,
      allowedOrigins: ALLOWED_ORIGINS,
      features: ['sse', 'services', 'containers', 'deploy', 'files', 'whatsapp', 'backups', 'security']
    });
  }

  if (url.pathname === '/api/services' && method === 'GET') {
    const overview = await getOverview(url.searchParams.get('force') === '1');
    return json(res, 200, { services: overview.services, serverTime: new Date().toISOString() });
  }
  if (parts[0] === 'api' && parts[1] === 'services' && parts[2] && method === 'GET' && parts[3] === 'logs') {
    const unit = decodeURIComponent(parts[2]);
    return json(res, 200, await getServiceLogs(unit, Number(url.searchParams.get('lines') || 120)));
  }
  if (parts[0] === 'api' && parts[1] === 'services' && parts[2] && method === 'POST' && parts[3] === 'action') {
    const unit = decodeURIComponent(parts[2]);
    const body = await readJsonBody(req, 16 * 1024);
    const result = await serviceAction(unit, String(body.action || ''));
    store.auditEvent(`service.${body.action}`, unit, ip);
    setTimeout(() => tick(), 700).unref();
    return json(res, 200, result);
  }

  if (url.pathname === '/api/containers' && method === 'GET') return json(res, 200, await getContainers(url.searchParams.get('force') === '1'));
  if (url.pathname === '/api/containers/stats' && method === 'GET') return json(res, 200, await getContainerStats(url.searchParams.get('force') === '1'));
  if (parts[0] === 'api' && parts[1] === 'containers' && parts[2] && method === 'GET' && parts[3] === 'logs') {
    return json(res, 200, await getContainerLogs(decodeURIComponent(parts[2]), Number(url.searchParams.get('tail') || 120)));
  }

  if (url.pathname === '/api/deploy' && method === 'GET') return json(res, 200, await getDeploy(url.searchParams.get('force') === '1'));
  if (parts[0] === 'api' && parts[1] === 'deploy' && parts[2] && method === 'POST' && parts[3] === 'deploy') {
    const id = decodeURIComponent(parts[2]);
    const result = await triggerDeploy(id);
    store.auditEvent('deploy.trigger', id, ip);
    setTimeout(() => tick(), 1000).unref();
    return json(res, 200, result);
  }
  if (parts[0] === 'api' && parts[1] === 'deploy' && parts[2] && method === 'GET' && parts[3] === 'logs') {
    return json(res, 200, await getDeployLogs(decodeURIComponent(parts[2])));
  }

  if (url.pathname === '/api/wa/status' && method === 'GET') return json(res, 200, await getWa(url.searchParams.get('force') === '1'));
  if (url.pathname === '/api/wa/qr' && method === 'GET') return json(res, 200, await getWaQr());
  if (url.pathname === '/api/wa/restart' && method === 'POST') {
    const result = await restartWa();
    store.auditEvent('wa.restart', 'gateway WhatsApp direstart', ip);
    setTimeout(() => tick(), 800).unref();
    return json(res, 200, result);
  }
  if (url.pathname === '/api/wa/send' && method === 'POST') {
    const body = await readJsonBody(req, 32 * 1024);
    const result = await sendWaText(String(body.chatId || ''), String(body.text || ''));
    store.auditEvent('wa.send', `pesan uji ke ${String(body.chatId || '').slice(0, 30)}`, ip);
    return json(res, 200, result);
  }

  if (url.pathname === '/api/backups' && method === 'GET') return json(res, 200, await getBackups(url.searchParams.get('force') === '1'));
  if (url.pathname === '/api/backups/download' && method === 'GET') {
    const name = path.basename(String(url.searchParams.get('name') || ''));
    if (!/^[A-Za-z0-9._-]+\.sql\.gz$/.test(name)) return fail(res, 400, 'nama backup tidak valid');
    const dir = path.resolve(process.env.BACKUP_DIR || '/opt/stack/backups');
    const full = path.join(dir, name);
    const stat = await fs.stat(full).catch(() => null);
    if (!stat || !stat.isFile()) return fail(res, 404, 'backup tidak ditemukan');
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/gzip');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);
    res.setHeader('Cache-Control', 'no-store');
    createReadStream(full).pipe(res);
    return;
  }
  if (url.pathname === '/api/backups/run' && method === 'POST') {
    const result = await runBackup();
    store.auditEvent('backup.run', 'pg-backup dipicu', ip);
    setTimeout(() => tick(), 1500).unref();
    return json(res, 200, result);
  }

  if (url.pathname === '/api/security' && method === 'GET') {
    const [security, overview] = await Promise.all([getSecurity(url.searchParams.get('force') === '1'), getOverview(false)]);
    return json(res, 200, {
      ...security,
      sessions: store.listSessions(token),
      audit: store.recentAudit(40),
      passwordConfigured: !!password,
      host: { hostname: overview.host.hostname, release: overview.host.release, bootTime: overview.host.bootTime }
    });
  }
  if (url.pathname === '/api/security/sessions/revoke-others' && method === 'POST') {
    const removed = store.revokeOtherSessions(token);
    store.auditEvent('auth.revoke', `${removed} sesi lain dicabut`, ip);
    return json(res, 200, { ok: true, removed });
  }

  if (url.pathname === '/api/history' && method === 'GET') {
    const hours = Math.max(1, Math.min(48, Number(url.searchParams.get('hours') || 24)));
    return json(res, 200, { hours, samples: store.historyFor(hours), generatedAt: new Date().toISOString() });
  }
  if (url.pathname === '/api/incidents' && method === 'GET') {
    const overview = await getOverview(false);
    return json(res, 200, {
      incidents: store.recentIncidents(60),
      active: overview.components.filter((component) => component.state !== 'ok'),
      generatedAt: new Date().toISOString()
    });
  }
  if (url.pathname === '/api/audit' && method === 'GET') return json(res, 200, { audit: store.recentAudit(120) });

  if (url.pathname === '/api/files' && method === 'GET') return json(res, 200, await listFiles(url.searchParams.get('path') || ''));
  if (url.pathname === '/api/files/read' && method === 'GET') return json(res, 200, await readText(url.searchParams.get('path') || ''));
  if (url.pathname === '/api/files/download' && method === 'GET') {
    const file = await statFile(url.searchParams.get('path') || '');
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', String(file.size));
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`);
    res.setHeader('Cache-Control', 'no-store');
    downloadStream(file.path).pipe(res);
    return;
  }
  if (url.pathname === '/api/files/mkdir' && method === 'POST') {
    const body = await readJsonBody(req, 16 * 1024);
    const result = await makeDir(String(body.dir || ''), String(body.name || ''));
    store.auditEvent('file.mkdir', result.path, ip);
    return json(res, 200, { ok: true, ...result });
  }
  if (url.pathname === '/api/files/rename' && method === 'POST') {
    const body = await readJsonBody(req, 16 * 1024);
    const result = await renameEntry(String(body.path || ''), String(body.name || ''));
    store.auditEvent('file.rename', result.path, ip);
    return json(res, 200, { ok: true, ...result });
  }
  if (url.pathname === '/api/files/delete' && method === 'POST') {
    const body = await readJsonBody(req, 16 * 1024);
    const result = await trashEntry(String(body.path || ''));
    store.auditEvent('file.trash', result.name, ip);
    return json(res, 200, { ok: true, ...result });
  }
  if (url.pathname === '/api/files/write' && method === 'POST') {
    const body = await readJsonBody(req, 600 * 1024);
    const result = await writeText(String(body.path || ''), String(body.text ?? ''));
    store.auditEvent('file.write', result.path, ip);
    return json(res, 200, { ok: true, ...result });
  }
  if (url.pathname === '/api/files/upload' && method === 'POST') {
    const dir = url.searchParams.get('dir') || '';
    const name = url.searchParams.get('name') || '';
    const overwrite = url.searchParams.get('overwrite') === '1';
    const maxMb = Number(process.env.FILE_MANAGER_MAX_UPLOAD_MB) || 25;
    const max = maxMb * 1024 * 1024;
    if (Number(req.headers['content-length'] || 0) > max) throw new Error(`berkas melebihi ${maxMb} MB`);
    const target = await uploadTarget(dir, name, overwrite);
    const tmp = `${target}.upload-${process.pid}-${Date.now()}`;
    let bytes = 0;
    try {
      const limiter = new Transform({
        transform(chunk, encoding, callback) {
          bytes += chunk.length;
          if (bytes > max) return callback(new Error(`berkas melebihi ${maxMb} MB`));
          callback(null, chunk);
        }
      });
      await pipeline(req, limiter, createWriteStream(tmp, { mode: 0o640 }));
      await fs.rename(tmp, target);
    } catch (error) {
      await fs.rm(tmp, { force: true }).catch(() => {});
      throw error;
    }
    store.auditEvent('file.upload', `${dir}/${name}`.replace(/^\//, ''), ip);
    return json(res, 200, { ok: true, name, size: bytes });
  }

  return fail(res, 404, 'rute tidak dikenal');
}

async function handle(req, res) {
  headersBase(res);
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const ip = clientIp(req);
  try {
    const canonical = canonicalHost();
    const host = requestHost(req);
    const isHealth = url.pathname === '/healthz' || url.pathname === '/api/health';
    if (canonical && host && host !== canonical && !isHealth) {
      const safe = (req.method || 'GET') === 'GET' || (req.method || 'GET') === 'HEAD';
      res.statusCode = safe ? 301 : 308;
      res.setHeader('Location', `${CANONICAL_ORIGIN}${url.pathname}${url.search}`);
      res.setHeader('Cache-Control', 'no-store');
      res.end();
      return;
    }
    if (url.pathname === '/healthz') return json(res, 200, { ok: true, uptime: Math.round(process.uptime()), version: VERSION });
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url, ip);
    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 405, 'metode tidak diizinkan');
    await refreshStatic();
    if (serveStatic(req, res, url.pathname)) return;
    if (url.pathname === '/' || url.pathname === '/index.html') return serveStatic(req, res, '/');
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('tidak ditemukan');
  } catch (error) {
    console.error(`[${req.method}] ${url.pathname}`, errorMessage(error));
    if (!res.headersSent) {
      const message = errorMessage(error);
      if (/tidak valid|terlalu besar|tidak diizinkan|tidak ditemukan|bukan|keluar|sudah|melebihi|wajib|kosong|gagal|HTTP|ENOENT/i.test(message) && !/^Error:/.test(message)) {
        fail(res, 400, message);
      } else {
        fail(res, 500, message);
      }
    } else {
      res.destroy();
    }
  }
}

async function main() {
  await store.init();
  await cleanupTrash(Number(process.env.FILE_MANAGER_TRASH_RETENTION_DAYS) || 14);
  await loadStatic();
  const server = http.createServer((req, res) => { void handle(req, res); });
  server.requestTimeout = 30000;
  server.headersTimeout = 35000;
  server.keepAliveTimeout = 5000;
  server.listen(PORT, HOST, () => {
    console.log(`[console] v${VERSION} listening http://${HOST}:${PORT} · root=${FILE_ROOT} · data=${DATA_DIR}`);
  });
  tickTimer = setInterval(() => { void tick(); }, REFRESH_MS);
  tickTimer.unref();
  heartbeat = setInterval(() => {
    for (const client of clients) {
      try { client.write(': keepalive\n\n'); } catch { clients.delete(client); }
    }
  }, 15000);
  heartbeat.unref();
  void tick();

  const shutdown = async (signal) => {
    console.log(`[console] ${signal}, menutup...`);
    clearInterval(tickTimer);
    clearInterval(heartbeat);
    for (const client of clients) { try { client.end(); } catch {} }
    server.close();
    await store.flush();
    process.exit(0);
  };
  process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
  process.on('SIGINT', () => { void shutdown('SIGINT'); });
}

main().catch((error) => {
  console.error('[console] gagal start:', error);
  process.exit(1);
});
