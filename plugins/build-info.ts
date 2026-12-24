import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

export interface BuildInfo {
  name: string;
  version: string;
  commit: string;
  branch: string;
  builtAt: string;
  mode: string;
  node: string;
}

function runGit(args: string[]): string {
  try {
    return execFileSync('git', args, {
      cwd: path.resolve(import.meta.dirname, '..'),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 1500,
    }).trim();
  } catch {
    return '';
  }
}

/** Kumpulkan metadata build sekali saat config dimuat. */
export function collectBuildInfo(
  mode: string = process.env.NODE_ENV ?? 'development',
): BuildInfo {
  let pkg: { name?: string; version?: string } = {};
  try {
    pkg = JSON.parse(
      fs.readFileSync(path.resolve(import.meta.dirname, '..', 'package.json'), 'utf8'),
    ) as { name?: string; version?: string };
  } catch {
    // Nama paket hanya informasi tambahan; build tetap jalan tanpa itu.
  }
  const commit =
    (process.env.VERCEL_GIT_COMMIT_SHA || runGit(['rev-parse', '--short=8', 'HEAD']) || 'lokal')
      .slice(0, 8);
  const branch =
    process.env.VERCEL_GIT_COMMIT_REF || runGit(['rev-parse', '--abbrev-ref', 'HEAD']) || 'lokal';
  return {
    name: pkg.name ?? 'intorma',
    version: pkg.version ?? '0.0.0',
    commit,
    branch,
    builtAt: new Date().toISOString(),
    mode,
    node: process.version,
  };
}

interface BuildInfoOptions {
  /** Tulis build-info.json ke folder output (hanya untuk build web). */
  emitFile?: boolean;
  mode?: string;
}

/**
 * Plugin Vite: menyediakan `virtual:build-info`, mengganti konstanta
 * `__BUILD_*` saat build, dan (opsional) menulis build-info.json.
 * Dipakai oleh build web maupun build API supaya versi yang tampil di
 * konsol admin selalu sama dengan artefak yang benar-benar dideploy.
 */
export function buildInfoPlugin(options: BuildInfoOptions = {}): Plugin {
  const info = collectBuildInfo(options.mode);
  return {
    name: 'intorma:build-info',
    config() {
      return {
        define: {
          __BUILD_TIME__: JSON.stringify(info.builtAt),
          __BUILD_COMMIT__: JSON.stringify(info.commit),
          __BUILD_VERSION__: JSON.stringify(info.version),
          __BUILD_NAME__: JSON.stringify(info.name),
        },
      };
    },
    resolveId(id) {
      if (id === 'virtual:build-info') return '\0virtual:build-info';
      return null;
    },
    load(id) {
      if (id === '\0virtual:build-info') {
        return `export default ${JSON.stringify(info)};`;
      }
      return null;
    },
    generateBundle() {
      if (!options.emitFile) return;
      this.emitFile({
        type: 'asset',
        fileName: 'build-info.json',
        source: `${JSON.stringify(info, null, 2)}\n`,
      });
    },
  };
}
