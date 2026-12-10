import Link from "next/link";

/** Tampilan saat kode sudah terpasang tetapi migrasi chat belum diterapkan. */
export function ChatUnavailable({ backHref, backLabel }: { backHref: string; backLabel: string }) {
  return (
    <div className="wrap max-w-xl py-16 text-center">
      <p className="eyebrow">Pesan</p>
      <h1 className="display mt-3 text-2xl sm:text-3xl">Pesan belum tersedia</h1>
      <p className="mt-3 text-sm leading-6 text-mute">
        Fitur pesan sedang disiapkan. Sementara itu kamu tetap bisa memantau pesanan lewat portal;
        pertanyaan mendesak silakan lewat WhatsApp yang tertera di halaman kontak.
      </p>
      <Link href={backHref} className="btn btn-primary mt-6 inline-flex min-h-12 text-xs sm:min-h-10">
        {backLabel}
      </Link>
    </div>
  );
}
