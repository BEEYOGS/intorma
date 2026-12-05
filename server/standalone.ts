/**
 * Entry server mandiri untuk self-host (systemd/Docker).
 * Berbeda dari api/index.js yang dipakai Vercel, proses ini melayani
 * API dan aset statis dari dist/ di satu port.
 */
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createApiApp } from './app';

const app = createApiApp();
const distDir = path.resolve(process.cwd(), 'dist');
const indexFile = path.join(distDir, 'index.html');

if (!fs.existsSync(indexFile)) {
  console.error(`dist/index.html tidak ditemukan di ${distDir}. Jalankan npm run build:web.`);
  process.exit(1);
}

app.use(express.static(distDir));
// Express 5 (path-to-regexp v8) memakai splat bernama, bukan wildcard '*'.
app.get('/*splat', (_req, res) => {
  res.sendFile(indexFile);
});

const port = Number(process.env.PORT || 3000);
app.listen(port, '0.0.0.0', () => {
  console.log(`in.torma server listening on http://localhost:${port}`);
});
