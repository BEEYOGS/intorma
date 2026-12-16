import React from 'react';
import { ArrowUpRight, Moon, Sun, Type } from 'lucide-react';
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
  const { theme, toggleTheme, comfort, toggleComfort, bootstrap } = useApp();
  const { settings } = bootstrap;

  return (
    <footer className="no-print relative overflow-hidden border-t border-[var(--border)] bg-[var(--bg-subtle)]">
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{ backgroundImage: 'var(--gradient-brand)' }}
      />
      <div className="shell relative pb-28 pt-14 md:pb-16 md:pt-20">
        <div className="grid grid-cols-2 gap-10 lg:grid-cols-12 lg:gap-8">
          <div className="col-span-2 lg:col-span-5">
            <AppLink href="/" aria-label="in.torma beranda" className="relative inline-flex items-center before:absolute before:-inset-y-3 before:inset-x-0 before:content-['']">
              <BrandLogo className="h-6 w-auto" />
            </AppLink>
            <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
              {['var(--brand-1)', 'var(--brand-2)', 'var(--brand-3)', 'var(--brand-4)', 'var(--brand-5)'].map(
                (ink) => (
                  <span key={ink} className="size-2 rounded-full" style={{ background: ink }} />
                ),
              )}
              <span className="ml-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                CMYK studio
              </span>
            </div>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-[var(--text-secondary)]">
              Studio desain grafis dan produksi cetak di Indonesia. Spesifikasi jelas, kalkulasi
              harga terbuka sebelum memesan, dan pelacakan progres dalam satu alur.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Ubah ke tema terang' : 'Ubah ke tema gelap'}
                className="chip"
              >
                {theme === 'dark' ? (
                  <Sun aria-hidden="true" className="size-3.5" />
                ) : (
                  <Moon aria-hidden="true" className="size-3.5" />
                )}
                <span>{theme === 'dark' ? 'Tema terang' : 'Tema gelap'}</span>
              </button>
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
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-secondary)]">
              {SERVICE_LINKS.map((link) => (
                <li key={link.href}>
                  <AppLink
                    href={link.href}
                    className="footer-link transition-colors hover:text-[var(--accent)]"
                  >
                    {link.label}
                  </AppLink>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="eyebrow">Akses &amp; info</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-secondary)]">
              {INFO_LINKS.map((link) => (
                <li key={link.href}>
                  <AppLink
                    href={link.href}
                    className="footer-link transition-colors hover:text-[var(--accent)]"
                  >
                    {link.label}
                  </AppLink>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-span-2 lg:col-span-3">
            <h3 className="eyebrow">Studio &amp; pembayaran</h3>
            <div className="mt-4 space-y-3 text-sm text-[var(--text-secondary)]">
              <p className="leading-relaxed">
                {settings.bankName}{' '}
                <span className="font-mono tabular-nums text-[var(--text-primary)]">
                  {settings.bankAccount}
                </span>
                <br />
                <span className="text-xs text-[var(--text-muted)]">a.n. {settings.bankHolder}</span>
              </p>
              <a
                href={waHref(
                  settings.waNumber,
                  'Halo in.torma, saya ingin berkonsultasi mengenai layanan desain dan cetak.',
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="footer-link inline-flex items-center gap-1.5 text-[var(--text-primary)] transition-colors hover:text-[var(--accent)]"
              >
                <span>WhatsApp {settings.waDisplay}</span>
                <ArrowUpRight aria-hidden="true" className="size-3.5" />
              </a>
              <p>
                <a
                  href="mailto:lucky77ag@gmail.com"
                  className="footer-link transition-colors hover:text-[var(--accent)]"
                >
                  lucky77ag@gmail.com
                </a>
              </p>
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-3 border-t border-[var(--border)] pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
            © {new Date().getFullYear()} in.torma Studio
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-[var(--text-muted)]">
            <span className="font-mono uppercase tracking-[0.12em]">Desain &amp; cetak · Indonesia</span>
            <AppLink
              href="/admin"
              className={cx(
                'footer-link inline-flex items-center gap-1 transition-colors hover:text-[var(--text-primary)]',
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
