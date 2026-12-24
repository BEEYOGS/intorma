import type { Metadata } from 'next';
import '@fontsource-variable/geist';
import './globals.css';

export const metadata: Metadata = {
  title: 'in.torma — Studio Desain & Cetak Singkawang',
  description:
    'in.torma adalah studio desain dan percetakan digital presisi di Singkawang. Hitung spesifikasi otomatis, pesan online, cek pre-press, dan pantau progres produksi secara real-time.',
  keywords: [
    'in.torma',
    'percetakan Singkawang',
    'desain grafis Singkawang',
    'cetak spanduk',
    'cetak stiker',
    'jersey custom',
  ],
  openGraph: {
    title: 'in.torma — Studio Desain & Cetak Singkawang',
    description:
      'Hitung spesifikasi cetak otomatis, pesan online, cek pre-press, dan pantau progres produksi secara transparan.',
    type: 'website',
    locale: 'id_ID',
    siteName: 'in.torma',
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
