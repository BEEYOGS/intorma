import React from 'react';

interface AppErrorBoundaryState {
  hasError: boolean;
}

// Mencegah seluruh aplikasi kosong (blank) bila satu halaman melempar error saat render.
export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Render error:', error);
  }

  private resetLocalData = () => {
    try {
      Object.keys(window.localStorage)
        .filter((key) => key.startsWith('intorma-'))
        .forEach((key) => window.localStorage.removeItem(key));
      Object.keys(window.sessionStorage)
        .filter((key) => key.startsWith('intorma-'))
        .forEach((key) => window.sessionStorage.removeItem(key));
    } catch {}
    window.location.replace('/');
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="min-h-dvh bg-[var(--bg)] text-[var(--text-primary)] flex flex-col items-center justify-center px-6 text-center">
        <h1 className="font-display text-2xl font-semibold tracking-tight">
          Halaman gagal dimuat
        </h1>
        <p className="mt-2 max-w-sm text-sm text-[var(--text-secondary)]">
          Terjadi kendala saat menampilkan halaman. Coba muat ulang. Jika masih gagal, hapus data lokal situs ini.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-9 items-center rounded-md bg-neutral-950 dark:bg-white px-4 text-sm font-medium text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors"
          >
            Muat ulang
          </button>
          <button
            type="button"
            onClick={this.resetLocalData}
            className="inline-flex h-9 items-center rounded-md border border-[var(--border)] px-4 text-sm font-medium hover:bg-[var(--surface-hover)] transition-colors"
          >
            Hapus data lokal & buka beranda
          </button>
        </div>
      </div>
    );
  }
}
