import { promises as fs, createReadStream } from 'node:fs';
import path from 'node:path';
import { ageSeconds } from './util.mjs';

const ROOT = path.resolve(process.env.FILE_ROOT || '/opt');
const TRASH_DIR = path.resolve(process.env.TRASH_DIR || path.join(process.env.DATA_DIR || '/opt/console/data', 'trash'));
const MAX_READ = 512 * 1024;

function inside(root, target) {
  return target === root || target.startsWith(`${root}${path.sep}`);
}

function safeName(name) {
  const value = String(name || '').trim();
  if (!value || value === '.' || value === '..') throw new Error('nama tidak valid');
  if (value.length > 180 || /[\\/\0\r\n]/.test(value)) throw new Error('nama mengandung karakter terlarang');
  return value;
}

function relativeOf(absolute) {
  const rel = path.relative(ROOT, absolute).split(path.sep).join('/');
  return rel === '.' ? '' : rel;
}

async function rootReal() {
  return fs.realpath(ROOT);
}

export async function resolveSafe(rel = '', opts = {}) {
  const root = await rootReal();
  const target = path.resolve(root, `.${path.sep}${String(rel || '')}`);
  if (!inside(root, target)) throw new Error('path keluar dari area konsol');
  try {
    const real = await fs.realpath(target);
    if (!inside(root, real)) throw new Error('symlink keluar dari area konsol');
    if (opts.dir) {
      const stat = await fs.stat(real);
      if (!stat.isDirectory()) throw new Error('bukan folder');
    }
    return real;
  } catch (error) {
    if (error.code === 'ENOENT' && !opts.mustExist) {
      const parent = await fs.realpath(path.dirname(target));
      if (!inside(root, parent)) throw new Error('folder induk keluar dari area konsol');
      return target;
    }
    throw error;
  }
}

async function entryInfo(dir, name, entry) {
  const full = path.join(dir, name);
  try {
    const stat = await fs.lstat(full);
    const type = entry.isSymbolicLink() ? 'symlink' : stat.isDirectory() ? 'dir' : stat.isFile() ? 'file' : 'other';
    return {
      name,
      type,
      size: type === 'file' ? stat.size : null,
      mtime: stat.mtimeMs,
      ageSec: ageSeconds(stat.mtimeMs),
      mode: (stat.mode & 0o777).toString(8).padStart(3, '0'),
      target: type === 'symlink' ? await fs.readlink(full).catch(() => '') : null
    };
  } catch {
    return null;
  }
}

export async function listFiles(rel = '') {
  const dir = await resolveSafe(rel, { dir: true, mustExist: true });
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const rows = [];
  for (const entry of entries.slice(0, 600)) {
    const info = await entryInfo(dir, entry.name, entry);
    if (info) rows.push(info);
  }
  rows.sort((a, b) => (a.type === 'dir' ? 0 : 1) - (b.type === 'dir' ? 0 : 1) || a.name.localeCompare(b.name, 'id'));
  const currentRel = relativeOf(dir);
  const parent = currentRel ? path.posix.dirname(currentRel) === '.' ? '' : path.posix.dirname(currentRel) : null;
  return { root: ROOT, path: currentRel, parent, entries: rows, truncated: entries.length > 600, maxUploadMb: Number(process.env.FILE_MANAGER_MAX_UPLOAD_MB) || 25 };
}

export async function statFile(rel) {
  const target = await resolveSafe(rel, { mustExist: true });
  const stat = await fs.stat(target);
  if (!stat.isFile()) throw new Error('bukan berkas');
  return { path: target, size: stat.size, name: path.basename(target), mtime: stat.mtimeMs };
}

export function downloadStream(target) {
  return createReadStream(target);
}

export async function readText(rel) {
  const target = await resolveSafe(rel, { mustExist: true });
  const stat = await fs.stat(target);
  if (!stat.isFile()) throw new Error('bukan berkas');
  if (stat.size > MAX_READ) throw new Error('berkas terlalu besar untuk pratinjau (maks 512 KB)');
  const buffer = await fs.readFile(target);
  if (buffer.includes(0)) throw new Error('berkas biner tidak dapat diedit');
  return { path: relativeOf(target), name: path.basename(target), size: stat.size, text: buffer.toString('utf8'), maxBytes: MAX_READ };
}

export async function writeText(rel, text) {
  const target = await resolveSafe(rel, { mustExist: true });
  const stat = await fs.stat(target);
  if (!stat.isFile()) throw new Error('bukan berkas');
  const buffer = Buffer.from(String(text ?? ''), 'utf8');
  if (buffer.length > MAX_READ) throw new Error('isi berkas melebihi 512 KB');
  const tmp = `${target}.tmp-console-${process.pid}-${Date.now()}`;
  await fs.writeFile(tmp, buffer, { mode: stat.mode });
  await fs.rename(tmp, target);
  return { path: relativeOf(target), size: buffer.length };
}

export async function makeDir(rel, name) {
  const parent = await resolveSafe(rel, { dir: true, mustExist: true });
  const target = path.join(parent, safeName(name));
  await fs.mkdir(target);
  return { path: relativeOf(target), name: path.basename(target) };
}

export async function renameEntry(rel, name) {
  const target = await resolveSafe(rel, { mustExist: true });
  if (target === await rootReal()) throw new Error('root tidak bisa diubah');
  const next = path.join(path.dirname(target), safeName(name));
  if (next !== target) await fs.access(next).then(() => { throw new Error('nama sudah dipakai'); }, () => {});
  await fs.rename(target, next);
  return { path: relativeOf(next), name: path.basename(next) };
}

export async function trashEntry(rel) {
  const target = await resolveSafe(rel, { mustExist: true });
  if (target === await rootReal()) throw new Error('root tidak bisa dihapus');
  await fs.mkdir(TRASH_DIR, { recursive: true, mode: 0o700 });
  const stamped = `${Date.now()}-${path.basename(target)}`;
  const destination = path.join(TRASH_DIR, stamped);
  await fs.rename(target, destination);
  return { name: path.basename(target), trash: stamped };
}

export async function uploadTarget(rel, name, overwrite = false) {
  const parent = await resolveSafe(rel, { dir: true, mustExist: true });
  const target = path.join(parent, safeName(name));
  const existing = await fs.lstat(target).catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (existing) {
    if (existing.isSymbolicLink()) throw new Error('tidak menimpa symlink');
    if (!existing.isFile()) throw new Error('target bukan berkas biasa');
    if (!overwrite) throw new Error('berkas sudah ada');
  }
  return target;
}

export async function cleanupTrash(days = 14) {
  try {
    const entries = await fs.readdir(TRASH_DIR, { withFileTypes: true });
    const cutoff = Date.now() - Math.max(1, days) * 86400000;
    for (const entry of entries) {
      const full = path.join(TRASH_DIR, entry.name);
      const stat = await fs.lstat(full).catch(() => null);
      if (stat && stat.mtimeMs < cutoff) await fs.rm(full, { recursive: true, force: true });
    }
  } catch { /* belum ada sampah */ }
}

export { ROOT as FILE_ROOT, TRASH_DIR };
