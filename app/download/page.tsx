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
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-faint)]">
            Pusat panduan &amp; unduhan
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)]">Panduan File &amp; Aplikasi in.torma</h1>
          <p className="text-sm text-[var(--v2-text-muted)]">
            Pastikan file desain siap produksi tanpa revisi ulang sebelum dikirim ke studio Singkawang.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {guides.map(({ title, desc, Icon }) => (
            <article key={title} className="oc-card space-y-3 p-5">
              <span className="inline-flex size-10 items-center justify-center rounded-[6px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <h2 className="text-base font-semibold text-[var(--v2-text-base)]">{title}</h2>
              <p className="text-sm leading-relaxed text-[var(--v2-text-muted)]">{desc}</p>
            </article>
          ))}
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/order"
            className="oc-btn-contrast inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-semibold"
          >
            Mulai Pesan Sekarang
          </Link>
          <Link
            href="/kalkulator"
            className="oc-btn-neutral inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-medium"
          >
            Kalkulator Cetak
          </Link>
        </div>
      </section>
    </NextShell>
  );
}
