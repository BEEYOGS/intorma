/**
 * Deteksi error kegagalan memuat chunk dinamis (umum terjadi saat deploy baru
 * mengganti hash file Vite sementara tab lama masih terbuka).
 */
export const CHUNK_RELOAD_KEY = 'intorma-chunk-reload-at';
export const CHUNK_RELOAD_COOLDOWN_MS = 30_000;

export function isChunkLoadError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : '';
  if (!message) return false;
  return /ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk \d+ failed|Unable to preload CSS/i.test(
    message,
  );
}

export function shouldAutoReloadForChunk(
  lastReloadAt: number | null,
  now = Date.now(),
  cooldownMs = CHUNK_RELOAD_COOLDOWN_MS,
): boolean {
  if (lastReloadAt === null || !Number.isFinite(lastReloadAt)) return true;
  return now - lastReloadAt >= cooldownMs;
}
