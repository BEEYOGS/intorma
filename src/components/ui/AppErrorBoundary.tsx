import React from 'react';
import { CHUNK_RELOAD_KEY, isChunkLoadError, shouldAutoReloadForChunk } from '../../lib/chunk-error';

interface AppErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
}

// Mencegah seluruh aplikasi kosong (blank) bila satu halaman melempar error saat render.
export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { hasError: false, isChunkError: false };

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    return { hasError: true, isChunkError: isChunkLoadError(error) };
  }

  componentDidCatch(error: unknown) {
    console.error('Render error:', error);
    if (!isChunkLoadError(error)) return;
    try {
      const raw = window.sessionStorage.getItem(CHUNK_RELOAD_KEY);
      const last = raw ? Number(raw) : null;
      if (shouldAutoReloadForChunk(last)) {
        window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
        void this.unregisterWorkers().finally(() => window.location.reload());
      }
    } catch {
      // Abaikan bila storage tidak tersedia.
    }
  }

  private unregisterWorkers = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // Abaikan error unregister SW.
    }
  };

  private reloadClean = () => {
    void this.unregisterWorkers().finally(() => window.location.reload());
  };

  private resetLocalData = () => {
    try {
      Object.keys(window.localStorage)
        .filter((key) => key.startsWith('intorma-'))
        .forEach((key) => window.localStorage.removeItem(key));
      Object.keys(window.sessionStorage)
        .filter((key) => key.startsWith('intorma-'))
        .forEach((key) => window.sessionStorage.removeItem(key));
    } catch {}
    void this.unregisterWorkers().finally(() => window.location.replace('/'));
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="min-h-dvh bg-[var(--bg)] text-[var(--text-primary)] flex flex-col items-center justify-center px-6 text-center">
        <h1 className="font-display text-2xl font-semibold tracking-tight">
          {this.state.isChunkError ? 'Versi baru tersedia' : 'Halaman gagal dimuat'}
        </h1>
        <p className="mt-2 max-w-sm text-sm text-[var(--text-secondary)]">
          {this.state.isChunkError
            ? 'Aplikasi baru saja diperbarui. Muat ulang untuk mengambil versi terbaru.'
            : 'Terjadi kendala saat menampilkan halaman. Coba muat ulang. Jika masih gagal, hapus data lokal situs ini.'}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={this.reloadClean}
            className="inline-flex h-10 cursor-pointer items-center rounded-md bg-[image:var(--gradient-brand)] px-4 text-sm font-medium text-[var(--on-accent)] transition-colors hover:opacity-90"
          >
            Muat ulang
          </button>
          <button
            type="button"
            onClick={this.resetLocalData}
            className="inline-flex h-10 cursor-pointer items-center rounded-md border border-[var(--border)] px-4 text-sm font-medium hover:bg-[var(--surface-hover)] transition-colors"
          >
            Hapus data lokal &amp; buka beranda
          </button>
        </div>
      </div>
    );
  }
}
