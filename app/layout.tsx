import type { Metadata } from 'next';
import '@fontsource-variable/geist';
import './globals.css';

export const metadata: Metadata = {
  title: 'in.torma — Studio Desain & Cetak',
  description:
    'Studio desain dan cetak presisi. Hitung spesifikasi otomatis, pesan online, dan pantau progres produksi secara transparan.',
  openGraph: {
    title: 'in.torma — Studio Desain & Cetak',
    description:
      'Hitung spesifikasi cetak otomatis, pesan online, dan pantau progres produksi secara transparan.',
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="dark">
      <body className="min-h-dvh bg-[var(--bg)] text-[var(--text-primary)] antialiased">
        {children}
      </body>
    </html>
  );
}
