'use client';

import Link from 'next/link';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg)] px-6 text-center text-[var(--text-primary)]">
      <p className="font-mono text-xs uppercase tracking-[0.16em] text-[var(--accent)]">
        Gangguan Sementara
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
        Terjadi kendala saat memuat halaman
      </h1>
      <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
        Silakan coba muat ulang halaman ini. Jika kendala berlanjut, kembali ke beranda atau hubungi studio.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-md bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--on-accent)]"
        >
          Coba Lagi
        </button>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-md border border-[var(--border-strong)] px-5 text-sm font-medium hover:bg-[var(--surface-hover)]"
        >
          Ke Beranda
        </Link>
      </div>
    </div>
  );
}
