import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function run(file, args = [], opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(file, args, {
      timeout: opts.timeout ?? 6000,
      maxBuffer: opts.maxBuffer ?? 2 * 1024 * 1024,
      windowsHide: true,
      env: opts.env ?? process.env
    }, (error, stdout, stderr) => {
      if (error) {
        error.stdout = String(stdout || '');
        error.stderr = String(stderr || '');
        reject(error);
        return;
      }
      resolve(String(stdout || '').trim());
    });
  });
}

export async function tryRun(file, args = [], opts = {}) {
  try {
    return { ok: true, out: await run(file, args, opts), err: '' };
  } catch (error) {
    return { ok: false, out: String(error.stdout || '').trim(), err: String(error.stderr || error.message || error).trim() };
  }
}

export function sudo(args, opts = {}) {
  return run('/usr/bin/sudo', ['-n', ...args], opts);
}

export function trySudo(args, opts = {}) {
  return tryRun('/usr/bin/sudo', ['-n', ...args], opts);
}

export async function fetchJson(url, opts = {}) {
  const started = Date.now();
  const res = await fetch(url, {
    headers: opts.headers || {},
    signal: AbortSignal.timeout(opts.timeout ?? 4000),
    cache: 'no-store'
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  return { ok: res.ok, status: res.status, data, text, latencyMs: Date.now() - started };
}

export async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return fallback; }
}

export async function writeJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 2));
  await fs.rename(tmp, file);
}

export async function appendNdjson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.appendFile(file, `${JSON.stringify(value)}\n`);
}

export async function tailText(file, bytes = 256 * 1024) {
  let handle;
  try {
    handle = await fs.open(file, 'r');
    const stat = await handle.stat();
    const length = Math.min(bytes, stat.size);
    const buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, Math.max(0, stat.size - length));
    return buffer.toString('utf8');
  } catch {
    return '';
  } finally {
    await handle?.close().catch(() => {});
  }
}

export async function readNdjson(file, limit = 500) {
  const text = await tailText(file, 512 * 1024);
  const rows = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try { rows.push(JSON.parse(line)); } catch { /* baris rusak dilewati */ }
  }
  return rows.slice(-limit);
}

export function parseSystemctlShow(text) {
  const rows = [];
  let current = {};
  for (const line of String(text || '').split('\n')) {
    if (!line.trim()) {
      if (Object.keys(current).length) rows.push(current);
      current = {};
      continue;
    }
    const at = line.indexOf('=');
    if (at < 0) continue;
    current[line.slice(0, at)] = line.slice(at + 1);
  }
  if (Object.keys(current).length) rows.push(current);
  return rows;
}

export function parseCpuLine(line) {
  const parts = String(line || '').trim().split(/\s+/).slice(1).map(Number);
  const total = parts.slice(0, 8).reduce((sum, n) => sum + (Number.isFinite(n) ? n : 0), 0);
  const idle = (parts[3] || 0) + (parts[4] || 0);
  return { total, idle };
}

export function cpuPercent(previous, current) {
  if (!previous || !current) return 0;
  const total = current.total - previous.total;
  const idle = current.idle - previous.idle;
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, 100 * (1 - idle / total)));
}

export function parseNetDev(text) {
  let rx = 0;
  let tx = 0;
  for (const line of String(text || '').split('\n')) {
    const at = line.indexOf(':');
    if (at < 0) continue;
    const name = line.slice(0, at).trim();
    if (!name || name === 'lo') continue;
    const cols = line.slice(at + 1).trim().split(/\s+/).map(Number);
    rx += cols[0] || 0;
    tx += cols[8] || 0;
  }
  return { rx, tx };
}

export function sha256(text) {
  return crypto.createHash('sha256').update(String(text)).digest('hex');
}

export function token(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function ageSeconds(value) {
  const time = typeof value === 'number' ? value : Date.parse(String(value || ''));
  if (!Number.isFinite(time)) return null;
  return Math.max(0, Math.round((Date.now() - time) / 1000));
}

export function errorMessage(error) {
  return String(error?.message || error || 'kesalahan tidak diketahui');
}
