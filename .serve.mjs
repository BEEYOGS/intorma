import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
const TIPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };
createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  let p = join('dist', url);
  if (!existsSync(p) || statSync(p).isDirectory()) p = join('dist', 'index.html');
  try {
    const isi = readFileSync(p);
    res.writeHead(200, { 'Content-Type': TIPE[extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(isi);
  } catch { res.writeHead(404); res.end('404'); }
}).listen(3555, () => console.log('siap di 3555'));
