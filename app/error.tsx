'use client';

import Link from 'next/link';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--v2-bg-deep)] px-6 text-center text-[var(--v2-text-base)]">
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--v2-danger-fg)]">
        Gangguan Sementara
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-[-0.025em] sm:text-3xl">
        Terjadi kendala saat memuat halaman
      </h1>
      <p className="mt-2 max-w-md text-sm text-[var(--v2-text-muted)]">
        Silakan coba muat ulang halaman ini. Jika kendala berlanjut, kembali ke beranda atau hubungi studio.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={() => reset()}
          className="oc-btn oc-btn-contrast min-h-10 rounded-[4px] px-5 text-sm font-semibold"
        >
          Coba Lagi
        </button>
        <Link
          href="/"
          className="oc-btn oc-btn-neutral inline-flex min-h-10 items-center rounded-[4px] px-5 text-sm font-medium"
        >
          Ke Beranda
        </Link>
      </div>
    </div>
  );
}
