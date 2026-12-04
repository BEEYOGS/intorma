import React from 'react';
import { Moon, Sun, Type } from 'lucide-react';
import { AppLink, useApp } from '../../lib/router';
import { waHref } from '../../lib/format';
import { BrandLogo } from '../ui/BrandLogo';

export function Footer() {
  const { theme, toggleTheme, comfort, toggleComfort, bootstrap } = useApp();
  const { settings } = bootstrap;

  return (
    <footer className="no-print border-t border-[var(--border)] bg-[var(--bg-subtle)]">
      <div className="mx-auto max-w-[1200px] border-x border-[var(--border)] px-4 pt-12 pb-24 md:py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5 space-y-3">
            <AppLink href="/" aria-label="in.torma beranda" className="inline-flex items-center">
              <BrandLogo className="h-5 w-auto" />
            </AppLink>
            <p className="max-w-sm text-sm leading-relaxed text-[var(--text-secondary)]">
              Studio desain grafis dan produksi cetak di Indonesia. Spesifikasi jelas, kalkulasi
              harga terbuka sebelum memesan, dan pelacakan progres dalam satu alur.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Ubah ke tema terang' : 'Ubah ke tema gelap'}
                className="comfort-target inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun aria-hidden="true" className="size-3.5" />
                    <span>Tema Terang</span>
                  </>
                ) : (
                  <>
                    <Moon aria-hidden="true" className="size-3.5" />
                    <span>Tema Gelap</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={toggleComfort}
                aria-pressed={comfort}
                className={`comfort-target inline-flex items-center gap-2 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  comfort
                    ? 'border-[#0070f3] bg-[#0070f3]/10 text-[#0070f3] dark:text-[#3291ff]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Type aria-hidden="true" className="size-3.5" />
                <span>{comfort ? 'Teks Besar Aktif' : 'Teks Besar'}</span>
              </button>
            </div>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">Layanan</h3>
            <ul className="space-y-2 text-sm text-[var(--text-secondary)]">
              <li>
                <AppLink href="/katalog" className="hover:text-[var(--text-primary)] transition-colors">
                  Katalog Lengkap
                </AppLink>
              </li>
              <li>
                <AppLink href="/kalkulator" className="hover:text-[var(--text-primary)] transition-colors">
                  Kalkulator Cetak
                </AppLink>
              </li>
              <li>
                <AppLink href="/order" className="hover:text-[var(--text-primary)] transition-colors">
                  Buat Pesanan
                </AppLink>
              </li>
              <li>
                <AppLink href="/lacak" className="hover:text-[var(--text-primary)] transition-colors">
                  Lacak Pesanan
                </AppLink>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">Akses &amp; Info</h3>
            <ul className="space-y-2 text-sm text-[var(--text-secondary)]">
              <li>
                <AppLink href="/masuk" className="hover:text-[var(--text-primary)] transition-colors">
                  Portal Klien
                </AppLink>
              </li>
              <li>
                <AppLink href="/download" className="hover:text-[var(--text-primary)] transition-colors">
                  Unduh Aplikasi
                </AppLink>
              </li>
              <li>
                <AppLink href="/ulasan" className="hover:text-[var(--text-primary)] transition-colors">
                  Ulasan Klien
                </AppLink>
              </li>
              <li>
                <AppLink href="/favorit" className="hover:text-[var(--text-primary)] transition-colors">
                  Favorit Saya
                </AppLink>
              </li>
              <li>
                <AppLink href="/faq" className="hover:text-[var(--text-primary)] transition-colors">
                  Pertanyaan Umum
                </AppLink>
              </li>
              <li>
                <AppLink href="/admin" className="hover:text-[var(--text-primary)] transition-colors">
                  Konsol Admin
                </AppLink>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">Studio &amp; Pembayaran</h3>
            <div className="space-y-2 text-sm text-[var(--text-secondary)]">
              <p>
                {settings.bankName}{' '}
                <span className="font-mono tabular-nums text-[var(--text-primary)]">
                  {settings.bankAccount}
                </span>{' '}
                a.n. {settings.bankHolder}
              </p>
              <p>
                <a
                  href={waHref(
                    settings.waNumber,
                    'Halo in.torma, saya ingin berkonsultasi mengenai layanan desain dan cetak.',
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[var(--text-primary)] underline underline-offset-4 decoration-[var(--border-strong)]"
                >
                  WhatsApp {settings.waDisplay}
                </a>
              </p>
              <p>
                <a
                  href="mailto:lucky77ag@gmail.com"
                  className="hover:text-[var(--text-primary)] transition-colors"
                >
                  lucky77ag@gmail.com
                </a>
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-[var(--border)] pt-6 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} in.torma Studio. Seluruh hak cipta dilindungi.</p>
          <p className="font-mono">Studio Desain &amp; Cetak · Indonesia</p>
        </div>
      </div>
    </footer>
  );
}
