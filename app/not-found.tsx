import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg)] px-6 text-center text-[var(--text-primary)]">
      <p className="font-mono text-xs uppercase tracking-[0.18em] text-[var(--accent)]">
        404 · Tidak Ditemukan
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
        Halaman yang Anda cari tidak ada
      </h1>
      <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
        Tautan mungkin sudah berubah atau salah ketik. Gunakan pintasan di bawah untuk kembali ke in.torma.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-md bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--on-accent)]"
        >
          Beranda
        </Link>
        <Link
          href="/katalog"
          className="inline-flex min-h-11 items-center rounded-md border border-[var(--border-strong)] px-4 text-sm font-medium hover:bg-[var(--surface-hover)]"
        >
          Katalog
        </Link>
        <Link
          href="/lacak"
          className="inline-flex min-h-11 items-center rounded-md border border-[var(--border-strong)] px-4 text-sm font-medium hover:bg-[var(--surface-hover)]"
        >
          Lacak Pesanan
        </Link>
        <Link
          href="/order"
          className="inline-flex min-h-11 items-center rounded-md border border-[var(--border-strong)] px-4 text-sm font-medium hover:bg-[var(--surface-hover)]"
        >
          Mulai Pesan
        </Link>
      </div>
    </div>
  );
}
