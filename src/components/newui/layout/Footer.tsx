import React from 'react';
import { Moon, Sun, Type } from 'lucide-react';
import { AppLink, useApp } from '../../../lib/newui/router';
import { waHref } from '../../../lib/newui/format';
import { BrandLogo } from '../ui/BrandLogo';

export function Footer() {
  const { theme, toggleTheme, comfort, toggleComfort, bootstrap } = useApp();
  const { settings } = bootstrap;

  return (
    <footer className="no-print border-t border-zinc-200 dark:border-zinc-800/80 bg-[#fafafa] dark:bg-[#09090b]">
      <div className="mx-auto max-w-[1200px] px-4 pt-12 pb-24 md:py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5 space-y-3">
            <AppLink href="/" aria-label="in.torma beranda" className="inline-flex items-center">
              <BrandLogo className="h-6 w-auto" />
            </AppLink>
            <p className="max-w-sm text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Studio desain grafis dan produksi cetak di Indonesia. Spesifikasi jelas, kalkulasi
              harga terbuka sebelum memesan, dan pelacakan progres dalam satu alur.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Ubah ke tema terang' : 'Ubah ke tema gelap'}
                className="comfort-target inline-flex items-center gap-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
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
                className={`comfort-target inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  comfort
                    ? 'border-[#0070f3] bg-[#0070f3]/10 text-[#0070f3]'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <Type aria-hidden="true" className="size-3.5" />
                <span>{comfort ? 'Teks Besar Aktif' : 'Teks Besar'}</span>
              </button>
            </div>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Layanan</h3>
            <ul className="space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
              <li>
                <AppLink href="/katalog" className="hover:text-zinc-950 dark:hover:text-zinc-100">
                  Katalog Lengkap
                </AppLink>
              </li>
              <li>
                <AppLink href="/kalkulator" className="hover:text-zinc-950 dark:hover:text-zinc-100">
                  Kalkulator Cetak
                </AppLink>
              </li>
              <li>
                <AppLink href="/order" className="hover:text-zinc-950 dark:hover:text-zinc-100">
                  Buat Pesanan
                </AppLink>
              </li>
              <li>
                <AppLink href="/lacak" className="hover:text-zinc-950 dark:hover:text-zinc-100">
                  Lacak Pesanan
                </AppLink>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Akses &amp; Info</h3>
            <ul className="space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
              <li>
                <AppLink href="/masuk" className="hover:text-zinc-950 dark:hover:text-zinc-100">
                  Portal Klien
                </AppLink>
              </li>
              <li>
                <AppLink href="/download" className="hover:text-zinc-950 dark:hover:text-zinc-100">
                  Unduh Aplikasi
                </AppLink>
              </li>
              <li>
                <AppLink href="/faq" className="hover:text-zinc-950 dark:hover:text-zinc-100">
                  Pertanyaan Umum
                </AppLink>
              </li>
              <li>
                <AppLink href="/admin" className="hover:text-zinc-950 dark:hover:text-zinc-100">
                  Konsol Admin
                </AppLink>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Studio &amp; Pembayaran</h3>
            <div className="space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
              <p>
                {settings.bankName}{' '}
                <span className="font-mono text-zinc-900 dark:text-zinc-200">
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
                  className="hover:text-zinc-950 dark:hover:text-zinc-100 underline underline-offset-4 decoration-zinc-300 dark:decoration-zinc-700"
                >
                  WhatsApp {settings.waDisplay}
                </a>
              </p>
              <p>
                <a
                  href="mailto:lucky77ag@gmail.com"
                  className="hover:text-zinc-950 dark:hover:text-zinc-100"
                >
                  lucky77ag@gmail.com
                </a>
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-zinc-200 dark:border-zinc-800/80 pt-6 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between">
          <p>Â© {new Date().getFullYear()} in.torma Studio. Seluruh hak cipta dilindungi.</p>
          <p className="font-mono">Studio Desain &amp; Cetak Â· Indonesia</p>
        </div>
      </div>
    </footer>
  );
}

