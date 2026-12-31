import React from 'react';
import { ArrowUpRight, Type } from '../ui/d2-icons';
import { AppLink, useApp } from '../../lib/router';
import { waHref } from '../../lib/format';
import { BrandLogo } from '../ui/BrandLogo';

function cx(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(' ');
}

const SERVICE_LINKS = [
  { href: '/katalog', label: 'Katalog lengkap' },
  { href: '/kalkulator', label: 'Kalkulator cetak' },
  { href: '/order', label: 'Buat pesanan' },
  { href: '/lacak', label: 'Lacak pesanan' },
] as const;

const INFO_LINKS = [
  { href: '/masuk', label: 'Portal klien' },
  { href: '/download', label: 'Unduh aplikasi' },
  { href: '/ulasan', label: 'Ulasan klien' },
  { href: '/favorit', label: 'Favorit saya' },
  { href: '/faq', label: 'Pertanyaan umum' },
  { href: '/admin', label: 'Konsol admin' },
] as const;

export function Footer() {
  const { comfort, toggleComfort, bootstrap, location } = useApp();
  const { settings } = bootstrap;
  const path = location.pathname || '/';
  const hasStickyBar =
    path === '/order' ||
    path.startsWith('/order/') ||
    path === '/kalkulator';

  return (
    <footer className="no-print relative overflow-hidden border-t border-[var(--v2-border-muted)] bg-[#080808]">
      <div
        className={`shell relative pt-14 md:pb-16 md:pt-20 ${
          hasStickyBar
            ? 'pb-[calc(11.5rem+env(safe-area-inset-bottom,0px))]'
            : 'pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))]'
        }`}
      >
        <div className="grid grid-cols-2 gap-10 lg:grid-cols-12 lg:gap-8">
          <div className="col-span-2 lg:col-span-5">
            <AppLink href="/" aria-label="in.torma beranda" className="relative inline-flex items-center before:absolute before:-inset-y-3 before:inset-x-0 before:content-['']">
              <BrandLogo className="h-6 w-auto" />
            </AppLink>
            {/*
             * Deretan titik tinta CMYK + label "CMYK studio" DIHAPUS atas
             * permintaan pemilik ("itu hapus aja"). Deretan titik dekoratif itu
             * tidak menyampaikan informasi apa pun kepada pelanggan dan hanya
             * menambah kebisingan di kaki halaman.
             */}
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[var(--v2-text-muted)]">
              Studio desain grafis dan produksi cetak di Indonesia. Spesifikasi jelas, kalkulasi
              harga terbuka sebelum memesan, dan pelacakan progres dalam satu alur.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={toggleComfort}
                aria-pressed={comfort}
                className="chip"
                data-active={comfort}
              >
                <Type aria-hidden="true" className="size-3.5" />
                <span>{comfort ? 'Teks besar aktif' : 'Teks besar'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-2">
            <h3 className="eyebrow">Layanan</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--v2-text-muted)]">
              {SERVICE_LINKS.map((link) => (
                <li key={link.href}>
                  <AppLink
                    href={link.href}
                    className="footer-link transition-colors hover:text-[var(--v2-text-accent)]"
                  >
                    {link.label}
                  </AppLink>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="eyebrow">Akses &amp; info</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--v2-text-muted)]">
              {INFO_LINKS.map((link) => (
                <li key={link.href}>
                  <AppLink
                    href={link.href}
                    className="footer-link transition-colors hover:text-[var(--v2-text-accent)]"
                  >
                    {link.label}
                  </AppLink>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-span-2 lg:col-span-3">
            <h3 className="eyebrow">Studio &amp; pembayaran</h3>
            <div className="mt-4 space-y-3 text-sm text-[var(--v2-text-muted)]">
              <p className="leading-relaxed">
                {settings.bankName}{' '}
                <span className="font-mono tabular-nums text-[var(--v2-text-base)]">
                  {settings.bankAccount}
                </span>
                <br />
                <span className="text-xs text-[var(--v2-text-faint)]">a.n. {settings.bankHolder}</span>
              </p>
              <a
                href={waHref(
                  settings.waNumber,
                  'Halo in.torma, saya ingin berkonsultasi mengenai layanan desain dan cetak.',
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="footer-link inline-flex items-center gap-1.5 text-[var(--v2-text-base)] transition-colors hover:text-[var(--v2-text-accent)]"
              >
                <span>WhatsApp {settings.waDisplay}</span>
                <ArrowUpRight aria-hidden="true" className="size-3.5" />
              </a>
              <p>
                <a
                  href="mailto:lucky77ag@gmail.com"
                  className="footer-link transition-colors hover:text-[var(--v2-text-accent)]"
                >
                  lucky77ag@gmail.com
                </a>
              </p>
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-3 border-t border-[var(--v2-border-muted)] pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
            © {new Date().getFullYear()} in.torma Studio
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-[var(--v2-text-faint)]">
            <span className="font-mono uppercase tracking-[0.12em]">Desain &amp; cetak · Indonesia</span>
            <AppLink
              href="/admin"
              className={cx(
                'footer-link inline-flex items-center gap-1 transition-colors hover:text-[var(--v2-text-base)]',
              )}
            >
              Admin
              <ArrowUpRight aria-hidden="true" className="size-3" />
            </AppLink>
          </div>
        </div>
      </div>
    </footer>
  );
}
