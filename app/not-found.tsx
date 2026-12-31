import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--v2-bg-deep)] px-6 text-center text-[var(--v2-text-base)]">
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--v2-text-accent)]">
        404 · Tidak Ditemukan
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
        Halaman yang Anda cari tidak ada
      </h1>
      <p className="mt-2 max-w-md text-sm text-[var(--v2-text-muted)]">
        Tautan mungkin sudah berubah atau salah ketik. Gunakan pintasan di bawah untuk kembali ke in.torma.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
        <Link
          href="/"
          className="oc-btn oc-btn-contrast inline-flex min-h-10 items-center rounded-[4px] px-5 text-sm font-semibold"
        >
          Beranda
        </Link>
        <Link
          href="/katalog"
          className="oc-btn oc-btn-neutral inline-flex min-h-10 items-center rounded-[4px] px-4 text-sm font-medium"
        >
          Katalog
        </Link>
        <Link
          href="/lacak"
          className="oc-btn oc-btn-neutral inline-flex min-h-10 items-center rounded-[4px] px-4 text-sm font-medium"
        >
          Lacak Pesanan
        </Link>
        <Link
          href="/order"
          className="oc-btn oc-btn-neutral inline-flex min-h-10 items-center rounded-[4px] px-4 text-sm font-medium"
        >
          Mulai Pesan
        </Link>
      </div>
    </div>
  );
}
