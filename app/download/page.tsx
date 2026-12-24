import Link from 'next/link';
import { FileCheck2, Printer, Smartphone } from '../../src/components/ui/d2-icons-client';
import { NextShell } from '../_components/NextShell';

export default function DownloadPage() {
  const guides = [
    {
      title: 'Format File Siap Cetak',
      desc: 'Gunakan PDF/X-4, TIFF, CDR (Convert to Curves), atau PSD CMYK 300 PPI (cetak dekat) / 72–150 PPI (banner besar).',
      Icon: FileCheck2,
    },
    {
      title: 'Area Bleed & Safe Zone',
      desc: 'Tambahkan bleed 3 mm untuk brosur/stiker/kartu nama, atau bangsi 3–5 cm untuk spanduk flexi dan finishing mata ayam.',
      Icon: Printer,
    },
    {
      title: 'Pasang Aplikasi in.torma (PWA)',
      desc: 'Di Chrome/Safari ponsel, pilih Tambah ke Layar Utama untuk melacak pesanan dan menerima notifikasi lebih cepat.',
      Icon: Smartphone,
    },
  ];

  return (
    <NextShell>
      <section className="shell max-w-4xl space-y-8 py-10 md:py-14">
        <div className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Pusat panduan &amp; unduhan
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Panduan File &amp; Aplikasi in.torma</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Pastikan file desain siap produksi tanpa revisi ulang sebelum dikirim ke studio Singkawang.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {guides.map(({ title, desc, Icon }) => (
            <article key={title} className="card space-y-3 p-5">
              <span className="inline-flex size-10 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-on-soft)]">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <h2 className="text-base font-semibold">{title}</h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{desc}</p>
            </article>
          ))}
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/order"
            className="inline-flex min-h-11 items-center rounded-md bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--on-accent)]"
          >
            Mulai Pesan Sekarang
          </Link>
          <Link
            href="/kalkulator"
            className="inline-flex min-h-11 items-center rounded-md border border-[var(--border-strong)] px-5 text-sm font-medium hover:bg-[var(--surface-hover)]"
          >
            Kalkulator Cetak
          </Link>
        </div>
      </section>
    </NextShell>
  );
}
