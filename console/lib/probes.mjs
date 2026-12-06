import os from 'node:os';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  run, tryRun, sudo, trySudo, fetchJson, parseCpuLine, cpuPercent, parseNetDev,
  parseSystemctlShow, ageSeconds, errorMessage
} from './util.mjs';

const SERVICE_DEFS = [
  { unit: 'intorma', label: 'Aplikasi in.torma', desc: 'Express + PostgreSQL · :3002', critical: true, actions: true },
  { unit: 'deployer', label: 'Deployer', desc: 'mini-PaaS GitHub · :4000', critical: true, actions: true },
  { unit: 'wa-gateway', label: 'WhatsApp Gateway', desc: 'Baileys · :4010', critical: true, actions: true },
  { unit: 'dashboard', label: 'Konsol', desc: 'mission control · :3000', critical: false, actions: true, allow: ['restart'] },
  { unit: 'nginx', label: 'Nginx', desc: 'reverse proxy · :80', critical: true, actions: true },
  { unit: 'docker', label: 'Docker', desc: 'Coolify + PostgreSQL', critical: true, actions: false },
  { unit: 'smbd', label: 'Samba', desc: 'berbagi folder · :445', critical: false, actions: true },
  { unit: 'ssh', label: 'SSH', desc: 'akses remote · :22', critical: true, actions: false },
  { unit: 'cloudflared-named', label: 'Cloudflare Tunnel', desc: 'domain publik', critical: true, actions: false }
];

const ACTIONABLE = new Set(SERVICE_DEFS.filter((service) => service.actions).map((service) => service.unit));
const ACTIONS = new Set(['start', 'stop', 'restart']);
const containerCache = { at: 0, data: null, inflight: null };
const statsCache = { at: 0, data: null, inflight: null };
const deployCache = { at: 0, data: null, inflight: null };
const waCache = { at: 0, data: null, inflight: null };
const backupCache = { at: 0, data: null, inflight: null };
const appCache = { at: 0, data: null, inflight: null };
const publicCache = { at: 0, data: null, inflight: null };
const securityCache = { at: 0, data: null, inflight: null };

let previousCpu = null;
let previousNet = null;
let previousNetAt = 0;
let overviewCache = null;
let overviewAt = 0;
let overviewInflight = null;

function env(name, fallback = '') {
  return String(process.env[name] || fallback).replace(/\s+$/, '');
}

function componentState(state) {
  return state === 'ok' ? 'ok' : state === 'down' ? 'down' : 'warn';
}

function safeNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

async function collectCpu() {
  try {
    const text = await fs.readFile('/proc/stat', 'utf8');
    const current = parseCpuLine(text.split('\n')[0]);
    const percent = previousCpu ? cpuPercent(previousCpu, current) : Math.min(100, (os.loadavg()[0] / Math.max(1, os.cpus().length)) * 100);
    previousCpu = current;
    return Math.round(percent * 10) / 10;
  } catch {
    const load = os.loadavg()[0] / Math.max(1, os.cpus().length);
    return Math.round(Math.min(100, load * 100) * 10) / 10;
  }
}

async function collectNet() {
  try {
    const text = await fs.readFile('/proc/net/dev', 'utf8');
    const current = parseNetDev(text);
    const now = Date.now();
    let rxBps = 0;
    let txBps = 0;
    if (previousNet && previousNetAt && now > previousNetAt) {
      const seconds = (now - previousNetAt) / 1000;
      rxBps = Math.max(0, (current.rx - previousNet.rx) / seconds);
      txBps = Math.max(0, (current.tx - previousNet.tx) / seconds);
    }
    previousNet = current;
    previousNetAt = now;
    return { rxBps: Math.round(rxBps), txBps: Math.round(txBps), rxTotal: current.rx, txTotal: current.tx };
  } catch {
    return { rxBps: 0, txBps: 0, rxTotal: 0, txTotal: 0 };
  }
}

async function collectDisk() {
  try {
    const stat = await fs.statfs('/');
    const total = Number(stat.blocks) * Number(stat.bsize);
    const free = Number(stat.bavail) * Number(stat.bsize);
    return { total, free, used: Math.max(0, total - free), percent: total ? (total - free) / total * 100 : 0, source: 'statfs /' };
  } catch {
    return { total: 0, free: 0, used: 0, percent: 0, source: 'tidak tersedia' };
  }
}

export async function collectServices() {
  const units = SERVICE_DEFS.map((service) => service.unit);
  const result = await tryRun('systemctl', [
    'show', ...units, '--property=Id,Description,ActiveState,SubState,MainPID,MemoryCurrent,ActiveEnterTimestamp,NRestarts', '--no-pager'
  ], { timeout: 5000 });
  const shown = new Map();
  for (const row of parseSystemctlShow(result.ok ? result.out : '')) {
    const unit = String(row.Id || '').replace(/\.service$/, '');
    if (unit) shown.set(unit, row);
  }
  return SERVICE_DEFS.map((definition) => {
    const row = shown.get(definition.unit) || {};
    const activeState = String(row.ActiveState || 'unknown');
    const state = activeState === 'active' ? 'ok' : activeState === 'activating' || activeState === 'reloading' ? 'warn' : activeState === 'unknown' ? 'warn' : 'down';
    const memory = safeNumber(row.MemoryCurrent);
    return {
      unit: definition.unit,
      label: definition.label,
      desc: definition.desc,
      critical: definition.critical,
      actions: ACTIONABLE.has(definition.unit),
      allowedActions: ACTIONABLE.has(definition.unit) ? (definition.allow || [...ACTIONS]) : [],
      state,
      activeState,
      subState: String(row.SubState || ''),
      description: String(row.Description || definition.label),
      pid: Number(row.MainPID) || null,
      memoryBytes: memory && memory < 1e15 ? memory : null,
      activeSince: String(row.ActiveEnterTimestamp || ''),
      restarts: Number(row.NRestarts) || 0
    };
  });
}

export async function getContainers(force = false) {
  const now = Date.now();
  if (!force && containerCache.data && now - containerCache.at < 20000) return containerCache.data;
  if (containerCache.inflight) return containerCache.inflight;
  containerCache.inflight = (async () => {
    const result = await trySudo(['/usr/bin/docker', 'ps', '-a', '--format', '{{json .}}'], { timeout: 5000 });
    if (!result.ok) {
      const data = { available: false, error: result.err || 'docker tidak dapat dibaca', containers: [] };
      containerCache.at = Date.now();
      containerCache.data = data;
      return data;
    }
    const containers = [];
    for (const line of result.out.split('\n')) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line);
        containers.push({
          id: String(row.ID || ''),
          name: String(row.Names || ''),
          image: String(row.Image || ''),
          state: String(row.State || '').toLowerCase(),
          status: String(row.Status || ''),
          ports: String(row.Ports || ''),
          runningFor: String(row.RunningFor || ''),
          created: String(row.CreatedAt || '')
        });
      } catch { /* abaikan baris tak valid */ }
    }
    const data = {
      available: true,
      containers,
      summary: {
        total: containers.length,
        running: containers.filter((row) => row.state === 'running').length,
        stopped: containers.filter((row) => row.state !== 'running').length
      }
    };
    containerCache.at = Date.now();
    containerCache.data = data;
    return data;
  })().finally(() => { containerCache.inflight = null; });
  return containerCache.inflight;
}

export async function getContainerStats(force = false) {
  const now = Date.now();
  if (!force && statsCache.data && now - statsCache.at < 12000) return statsCache.data;
  if (statsCache.inflight) return statsCache.inflight;
  statsCache.inflight = (async () => {
    const result = await trySudo(['/usr/bin/docker', 'stats', '--no-stream', '--format', '{{json .}}'], { timeout: 8000 });
    if (!result.ok) {
      const data = { available: false, error: result.err || 'statistik docker tidak tersedia', stats: [] };
      statsCache.at = Date.now();
      statsCache.data = data;
      return data;
    }
    const stats = [];
    for (const line of result.out.split('\n')) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line);
        stats.push({
          id: String(row.ID || ''),
          name: String(row.Name || ''),
          cpu: String(row.CPUPerc || ''),
          memory: String(row.MemUsage || ''),
          memoryPercent: String(row.MemPerc || ''),
          network: String(row.NetIO || ''),
          block: String(row.BlockIO || ''),
          pids: String(row.PIDs || '')
        });
      } catch { /* abaikan */ }
    }
    const data = { available: true, stats };
    statsCache.at = Date.now();
    statsCache.data = data;
    return data;
  })().finally(() => { statsCache.inflight = null; });
  return statsCache.inflight;
}

export async function getContainerLogs(identifier, tail = 120) {
  const containers = await getContainers();
  const match = containers.containers.find((row) => row.id === identifier || row.name === identifier);
  if (!match) throw new Error('kontainer tidak ditemukan');
  const result = await trySudo(['/usr/bin/docker', 'logs', '--tail', String(Math.max(20, Math.min(400, tail))), match.id], { timeout: 5000 });
  if (!result.ok) throw new Error(result.err || 'log kontainer tidak tersedia');
  return { id: match.id, name: match.name, text: `${result.out}${result.err ? `\n${result.err}` : ''}`.trim() };
}

async function collectDeploy() {
  const url = env('DEPLOYER_URL', 'http://127.0.0.1:4000');
  const token = env('DEPLOYER_TOKEN');
  if (!token) return { configured: false, apps: [], error: 'DEPLOYER_TOKEN belum diatur' };
  try {
    const response = await fetchJson(`${url}/api/apps`, { headers: { authorization: `Bearer ${token}` }, timeout: 3500 });
    if (!response.ok) throw new Error(response.data?.error || `HTTP ${response.status}`);
    return { configured: true, apps: Array.isArray(response.data?.apps) ? response.data.apps : [], latencyMs: response.latencyMs, error: null };
  } catch (error) {
    return { configured: true, apps: [], error: errorMessage(error) };
  }
}

export async function getDeploy(force = false) {
  const now = Date.now();
  if (!force && deployCache.data && now - deployCache.at < 10000) return deployCache.data;
  if (deployCache.inflight) return deployCache.inflight;
  deployCache.inflight = collectDeploy().then((data) => { deployCache.at = Date.now(); deployCache.data = data; return data; }).finally(() => { deployCache.inflight = null; });
  return deployCache.inflight;
}

export async function triggerDeploy(id) {
  if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(id)) throw new Error('id aplikasi tidak valid');
  const url = env('DEPLOYER_URL', 'http://127.0.0.1:4000');
  const token = env('DEPLOYER_TOKEN');
  if (!token) throw new Error('DEPLOYER_TOKEN belum diatur');
  const response = await fetchJson(`${url}/api/apps/${id}/deploy`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, timeout: 6000 });
  if (!response.ok) throw new Error(response.data?.error || `deployer HTTP ${response.status}`);
  deployCache.at = 0;
  return response.data;
}

export async function getDeployLogs(id) {
  if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(id)) throw new Error('id aplikasi tidak valid');
  const url = env('DEPLOYER_URL', 'http://127.0.0.1:4000');
  const token = env('DEPLOYER_TOKEN');
  if (!token) throw new Error('DEPLOYER_TOKEN belum diatur');
  const response = await fetchJson(`${url}/api/apps/${id}/logs`, { headers: { authorization: `Bearer ${token}` }, timeout: 6000 });
  if (!response.ok) throw new Error(response.data?.error || `deployer HTTP ${response.status}`);
  return response.data;
}

async function collectWa() {
  const url = env('WA_URL', 'http://127.0.0.1:4010');
  const key = env('WA_API_KEY');
  if (!key) return { configured: false, status: 'unknown', error: 'WA_API_KEY belum diatur' };
  try {
    const response = await fetchJson(`${url}/api/status`, { headers: { 'x-api-key': key }, timeout: 3000 });
    if (!response.ok) throw new Error(response.data?.error || `HTTP ${response.status}`);
    const status = String(response.data?.status || 'unknown');
    return {
      configured: true, status, me: String(response.data?.me || ''), since: response.data?.since || null,
      lastError: String(response.data?.lastError || ''), session: String(response.data?.session || 'intorma'), latencyMs: response.latencyMs, error: null
    };
  } catch (error) {
    return { configured: true, status: 'error', me: '', since: null, lastError: errorMessage(error), session: 'intorma', error: errorMessage(error) };
  }
}

export async function getWa(force = false) {
  const now = Date.now();
  if (!force && waCache.data && now - waCache.at < 10000) return waCache.data;
  if (waCache.inflight) return waCache.inflight;
  waCache.inflight = collectWa().then((data) => { waCache.at = Date.now(); waCache.data = data; return data; }).finally(() => { waCache.inflight = null; });
  return waCache.inflight;
}

export async function getWaQr() {
  const url = env('WA_URL', 'http://127.0.0.1:4010');
  const key = env('WA_API_KEY');
  if (!key) throw new Error('WA_API_KEY belum diatur');
  const response = await fetchJson(`${url}/api/qr`, { headers: { 'x-api-key': key }, timeout: 3000 });
  if (!response.ok) throw new Error(response.data?.error || `HTTP ${response.status}`);
  return response.data;
}

export async function restartWa() {
  const url = env('WA_URL', 'http://127.0.0.1:4010');
  const key = env('WA_API_KEY');
  if (!key) throw new Error('WA_API_KEY belum diatur');
  const response = await fetchJson(`${url}/api/restart`, { method: 'POST', headers: { 'x-api-key': key }, timeout: 6000 });
  if (!response.ok) throw new Error(response.data?.error || `HTTP ${response.status}`);
  waCache.at = 0;
  return response.data;
}

export async function sendWaText(chatId, text) {
  const url = env('WA_URL', 'http://127.0.0.1:4010');
  const key = env('WA_API_KEY');
  const session = env('WA_SESSION', 'intorma');
  if (!key) throw new Error('WA_API_KEY belum diatur');
  if (!chatId || !text) throw new Error('nomor dan pesan wajib diisi');
  const response = await fetchJson(`${url}/api/sessions/${encodeURIComponent(session)}/messages/send-text`, {
    method: 'POST',
    headers: { 'x-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({ chatId, text }),
    timeout: 8000
  });
  if (!response.ok) throw new Error(response.data?.error || `HTTP ${response.status}`);
  return response.data;
}

async function collectBackups() {
  const dir = env('BACKUP_DIR', '/opt/stack/backups');
  try {
    const files = await fs.readdir(dir, { withFileTypes: true });
    const backups = [];
    for (const entry of files) {
      if (!entry.isFile() || !/\.sql\.gz$/.test(entry.name)) continue;
      const full = path.join(dir, entry.name);
      const stat = await fs.stat(full);
      backups.push({ name: entry.name, size: stat.size, mtime: stat.mtimeMs, ageSec: ageSeconds(stat.mtimeMs) });
    }
    backups.sort((a, b) => b.mtime - a.mtime);
    return { configured: true, dir, backups, latest: backups[0] || null };
  } catch (error) {
    return { configured: false, dir, backups: [], latest: null, error: errorMessage(error) };
  }
}

export async function getBackups(force = false) {
  const now = Date.now();
  if (!force && backupCache.data && now - backupCache.at < 15000) return backupCache.data;
  if (backupCache.inflight) return backupCache.inflight;
  backupCache.inflight = collectBackups().then((data) => { backupCache.at = Date.now(); backupCache.data = data; return data; }).finally(() => { backupCache.inflight = null; });
  return backupCache.inflight;
}

export async function runBackup() {
  await sudo(['/usr/bin/systemctl', 'start', 'pg-backup'], { timeout: 10000 });
  backupCache.at = 0;
  return { ok: true };
}

async function collectAppHealth() {
  const url = env('APP_HEALTH_URL', 'http://127.0.0.1:3002/api/health');
  try {
    const response = await fetchJson(url, { timeout: 3500 });
    const ok = response.ok && response.data?.ok === true;
    return { state: ok ? 'ok' : 'warn', latencyMs: response.latencyMs, data: response.data || null, error: ok ? null : `HTTP ${response.status}` };
  } catch (error) {
    return { state: 'down', latencyMs: null, data: null, error: errorMessage(error) };
  }
}

export async function getAppHealth(force = false) {
  const now = Date.now();
  if (!force && appCache.data && now - appCache.at < 10000) return appCache.data;
  if (appCache.inflight) return appCache.inflight;
  appCache.inflight = collectAppHealth().then((data) => { appCache.at = Date.now(); appCache.data = data; return data; }).finally(() => { appCache.inflight = null; });
  return appCache.inflight;
}

async function collectPublicHealth() {
  const url = env('PUBLIC_HEALTH_URL', 'https://app.intorma.dpdns.org/api/health');
  try {
    const response = await fetchJson(url, { timeout: 4500 });
    return { state: response.ok && response.data?.ok ? 'ok' : 'warn', latencyMs: response.latencyMs, commit: response.data?.build?.commit || null, error: null };
  } catch (error) {
    return { state: 'down', latencyMs: null, commit: null, error: errorMessage(error) };
  }
}

export async function getPublicHealth(force = false) {
  const now = Date.now();
  if (!force && publicCache.data && now - publicCache.at < 20000) return publicCache.data;
  if (publicCache.inflight) return publicCache.inflight;
  publicCache.inflight = collectPublicHealth().then((data) => { publicCache.at = Date.now(); publicCache.data = data; return data; }).finally(() => { publicCache.inflight = null; });
  return publicCache.inflight;
}

function ageLabel(seconds) {
  if (!Number.isFinite(seconds)) return '—';
  if (seconds < 90) return `${Math.round(seconds)} dtk`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} mnt`;
  if (seconds < 172800) return `${Math.round(seconds / 3600)} jam`;
  return `${Math.round(seconds / 86400)} hari`;
}

function buildComponents({ services, containers, deploy, wa, backups, app, publicHealth }) {
  const serviceByUnit = new Map(services.map((service) => [service.unit, service]));
  const tunnel = serviceByUnit.get('cloudflared-named');
  const waState = wa.status === 'ready' ? 'ok' : wa.status === 'qr' || wa.status === 'starting' ? 'warn' : 'down';
  const latestBackup = backups.latest;
  const backupState = !latestBackup ? 'warn' : latestBackup.ageSec > 48 * 3600 ? 'warn' : 'ok';
  return [
    { id: 'console', label: 'Konsol', state: 'ok', detail: `pid ${process.pid} · ${Math.round(process.memoryUsage().rss / 1024 / 1024)} MB`, latencyMs: null },
    { id: 'app', label: 'Aplikasi', state: app.state, detail: app.data?.db ? `Postgres · ${app.data.db}` : app.error || 'healthcheck', latencyMs: app.latencyMs },
    { id: 'db', label: 'PostgreSQL', state: app.data?.db === 'postgres' ? 'ok' : app.data ? 'warn' : 'down', detail: app.data?.latencyMs != null ? `query ${app.data.latencyMs} ms` : 'belum terhubung', latencyMs: app.data?.latencyMs ?? null },
    { id: 'wa', label: 'WhatsApp', state: waState, detail: wa.status === 'ready' ? `${String(wa.me).split(':')[0] || 'tertaut'} · ready` : wa.status, latencyMs: wa.latencyMs ?? null },
    { id: 'deployer', label: 'Deployer', state: deploy.configured && !deploy.error ? 'ok' : 'warn', detail: deploy.error || `${deploy.apps.length} aplikasi terdaftar`, latencyMs: deploy.latencyMs ?? null },
    { id: 'tunnel', label: 'Tunnel publik', state: publicHealth.state === 'ok' ? 'ok' : tunnel?.state === 'ok' ? 'warn' : 'down', detail: publicHealth.commit ? `commit ${publicHealth.commit}` : publicHealth.error || 'healthcheck publik', latencyMs: publicHealth.latencyMs },
    { id: 'docker', label: 'Docker', state: containers.available ? (serviceByUnit.get('docker')?.state === 'ok' ? 'ok' : 'down') : 'warn', detail: containers.available ? `${containers.summary.running}/${containers.summary.total} berjalan` : containers.error, latencyMs: null },
    { id: 'backup', label: 'Backup', state: backupState, detail: latestBackup ? `${latestBackup.name} · ${ageLabel(latestBackup.ageSec)} lalu` : backups.error || 'belum ada backup', latencyMs: null }
  ].map((component) => ({ ...component, state: componentState(component.state) }));
}

async function collectOverview() {
  const started = Date.now();
  const [cpu, net, disk, services, containers, deploy, wa, backups, app] = await Promise.all([
    collectCpu(), collectNet(), collectDisk(), collectServices(), getContainers(), getDeploy(), getWa(), getBackups(), getAppHealth()
  ]);
  const publicHealth = await getPublicHealth();
  const memoryTotal = os.totalmem();
  const memoryFree = os.freemem();
  const components = buildComponents({ services, containers, deploy, wa, backups, app, publicHealth });
  const servicesOk = services.filter((service) => service.state === 'ok').length;
  return {
    time: new Date().toISOString(),
    tookMs: Date.now() - started,
    host: {
      hostname: os.hostname(),
      platform: os.platform(),
      release: os.release(),
      arch: os.arch(),
      uptime: os.uptime(),
      bootTime: new Date(Date.now() - os.uptime() * 1000).toISOString(),
      cpuModel: os.cpus()[0]?.model?.trim() || 'CPU tidak diketahui',
      cores: os.cpus().length,
      wsl: /microsoft/i.test(os.release())
    },
    cpu: { percent: cpu, load: os.loadavg().map((value) => Math.round(value * 100) / 100) },
    memory: {
      total: memoryTotal, free: memoryFree, used: Math.max(0, memoryTotal - memoryFree),
      percent: memoryTotal ? (memoryTotal - memoryFree) / memoryTotal * 100 : 0
    },
    disk,
    net,
    services,
    servicesOk,
    containers,
    deploy,
    wa,
    backups,
    app,
    publicHealth,
    components
  };
}

export async function getOverview(force = false) {
  const now = Date.now();
  if (!force && overviewCache && now - overviewAt < 5500) return overviewCache;
  if (overviewInflight) return overviewInflight;
  overviewInflight = collectOverview()
    .then((data) => { overviewCache = data; overviewAt = Date.now(); return data; })
    .finally(() => { overviewInflight = null; });
  return overviewInflight;
}

export async function getServiceLogs(unit, lines = 120) {
  if (!SERVICE_DEFS.some((service) => service.unit === unit)) throw new Error('unit tidak diizinkan');
  const result = await tryRun('journalctl', ['-u', unit, '-n', String(Math.max(20, Math.min(300, lines))), '--no-pager', '-o', 'short-iso'], { timeout: 5000 });
  if (!result.ok && !result.out) throw new Error(result.err || 'log tidak tersedia');
  return { unit, text: result.out || result.err || '(log kosong)' };
}

export async function serviceAction(unit, action) {
  const definition = SERVICE_DEFS.find((service) => service.unit === unit);
  if (!definition || !definition.actions) throw new Error('aksi unit tidak diizinkan');
  if (!ACTIONS.has(action)) throw new Error('aksi tidak dikenal');
  const allowed = definition.allow || [...ACTIONS];
  if (!allowed.includes(action)) throw new Error(`unit ${unit} hanya boleh ${allowed.join(', ')}`);
  if (unit === 'dashboard') return scheduleConsoleRestart(unit, action);
  await sudo(['/usr/bin/systemctl', action, unit], { timeout: 15000 });
  overviewCache = null;
  return { ok: true, unit, action, time: new Date().toISOString() };
}

// Restart konsol diantre lewat systemd-run supaya proses ini tidak memutus respons.
async function scheduleConsoleRestart(unit, action) {
  const transient = `intorma-console-${Date.now()}`;
  const deferred = await trySudo([
    '/usr/bin/systemd-run', '--quiet', `--unit=${transient}`, '--on-active=2',
    '/usr/bin/systemctl', action, unit
  ], { timeout: 8000 });
  if (deferred.ok) {
    return { ok: true, unit, action, deferred: true, mode: 'systemd-run', time: new Date().toISOString() };
  }
  setTimeout(() => { void sudo(['/usr/bin/systemctl', action, unit], { timeout: 15000 }).catch(() => {}); }, 400);
  overviewCache = null;
  return { ok: true, unit, action, deferred: true, mode: 'delayed', time: new Date().toISOString() };
}

async function collectSecurity() {
  const [portsResult, sshResult, ufwResult] = await Promise.all([
    (async () => {
      const primary = await tryRun('/usr/sbin/ss', ['-ltnp'], { timeout: 4000 });
      return primary.ok ? primary : tryRun('/usr/bin/ss', ['-ltnp'], { timeout: 4000 });
    })(),
    tryRun('journalctl', ['-u', 'ssh', '--since', '24 hours ago', '--no-pager', '-n', '300'], { timeout: 5000 }),
    tryRun('systemctl', ['is-active', 'ufw'], { timeout: 2500 })
  ]);
  const ports = [];
  if (portsResult.ok) {
    for (const line of portsResult.out.split('\n')) {
      if (!/LISTEN/.test(line)) continue;
      const address = line.trim().split(/\s+/)[3] || '';
      const port = Number((address.match(/:(\d+)$/) || [])[1]);
      if (!port) continue;
      const processMatch = line.match(/users:\(\("([^"]+)",pid=(\d+)/);
      ports.push({ address, port, process: processMatch?.[1] || '', pid: Number(processMatch?.[2]) || null });
    }
  }
  const failedLines = sshResult.ok ? sshResult.out.split('\n').filter((line) => /Failed password|Invalid user/i.test(line)) : [];
  return {
    ports: ports.sort((a, b) => a.port - b.port),
    ufw: ufwResult.ok && ufwResult.out === 'active',
    ssh: {
      failed24h: failedLines.length,
      available: sshResult.ok,
      recent: failedLines.slice(-5).reverse()
    },
    collectedAt: new Date().toISOString()
  };
}

export async function getSecurity(force = false) {
  const now = Date.now();
  if (!force && securityCache.data && now - securityCache.at < 60000) return securityCache.data;
  if (securityCache.inflight) return securityCache.inflight;
  securityCache.inflight = collectSecurity().then((data) => { securityCache.at = Date.now(); securityCache.data = data; return data; }).finally(() => { securityCache.inflight = null; });
  return securityCache.inflight;
}

export { SERVICE_DEFS };
