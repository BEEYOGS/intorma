import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/app';

async function startServer() {
  const app = createApiApp();

  const distDir = path.resolve(process.cwd(), 'dist');
  const hasDist = fs.existsSync(path.join(distDir, 'index.html'));
  if (process.env.NODE_ENV !== 'production' || !hasDist) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    // Express 5 (path-to-regexp v8) tidak menerima wildcard '*'; gunakan splat bernama.
    // Pakai { root: distDir } agar direktori induk berawalan titik (mis. .gemini/.cache)
    // tidak ditolak 404 oleh aturan dotfiles default pada send().
    app.get('/*splat', (req, res) => {
      if (req.path.startsWith('/assets/')) {
        res.status(404).end();
        return;
      }
      res.sendFile('index.html', { root: distDir });
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`in.torma server listening on http://localhost:${PORT}`);
  });
}

startServer();
