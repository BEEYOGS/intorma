import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/geist';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#080808',
  colorScheme: 'dark',
};

export const metadata: Metadata = {
  metadataBase: new URL('https://in-torma.vercel.app'),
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
  icons: {
    icon: '/icon.svg',
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'in.torma — Studio Desain & Cetak Singkawang',
    description:
      'Hitung spesifikasi cetak otomatis, pesan online, cek pre-press, dan pantau progres produksi secara transparan.',
    type: 'website',
    locale: 'id_ID',
    siteName: 'in.torma',
    url: 'https://in-torma.vercel.app/',
    images: [{ url: '/pwa-512x512.png', width: 512, height: 512, alt: 'in.torma' }],
  },
  twitter: {
    card: 'summary',
    title: 'in.torma — Studio Desain & Cetak Singkawang',
    description:
      'Hitung spesifikasi cetak otomatis, pesan online, cek pre-press, dan pantau progres produksi secara transparan.',
    images: ['/pwa-512x512.png'],
  },
};

const LOCAL_BUSINESS_LD = {
  '@context': 'https://schema.org',
  '@type': 'LocalBusiness',
  name: 'in.torma',
  description: 'Studio desain dan percetakan digital presisi di Singkawang.',
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Singkawang',
    addressRegion: 'Kalimantan Barat',
    addressCountry: 'ID',
  },
  url: 'https://in-torma.vercel.app',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="dark">
      <body className="min-h-dvh bg-[var(--v2-bg-base)] text-[var(--v2-text-base)] antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(LOCAL_BUSINESS_LD) }}
        />
        {children}
      </body>
    </html>
  );
}
