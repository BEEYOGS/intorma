import type { Metadata, Viewport } from "next";
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import "./globals.css";

// Font di-self-host oleh Next (diunduh saat build), jadi CSP tidak perlu
// membuka domain Google Fonts di runtime.
const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

const fontSerifItalic = localFont({
  src: "./fonts/instrument-serif-italic-latin.woff2",
  weight: "400",
  variable: "--font-signature",
  display: "swap",
  fallback: ["Georgia", "serif"],
});

import { ToastHost } from "@/components/Toast";
import { PageFade } from "@/components/PageFade";
import { ScrollProgress } from "@/components/ScrollProgress";
import { MotionEffects } from "@/components/MotionEffects";
import { StorefrontBottomNav } from "@/components/StorefrontBottomNav";
import { ServiceWorkerRegister } from "@/components/PWA";
import { InstallButtonLazy } from "@/components/InstallButtonLazy";
import { AppBackHandler } from "@/components/AppBackHandler";
import { QuickTools } from "@/components/QuickTools";
import { JsonLd } from "@/components/JsonLd";
import { AgeGate } from "@/components/AgeGate";
import { HydrationSignal } from "@/components/HydrationSignal";
import { AGE_CHOICE_COOKIE, comfortAttribute, isAgeChoice } from "@/lib/comfort";
import { organizationJsonLd, websiteJsonLd } from "@/lib/structured-data";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "in.torma — Studio desain & cetak", template: "%s — in.torma" },
  applicationName: "in.torma",
  manifest: "/manifest.webmanifest?v=6",
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: "in.torma",
    title: "in.torma — Studio desain & cetak",
    description: "Logo, poster, konten sosial, kemasan, sampai spanduk dan kartu nama. Brief singkat, harga jelas, progres bisa dipantau.",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png?v=5", sizes: "192x192", type: "image/png" },
      { url: "/icon.svg?v=5", type: "image/svg+xml" },
    ],
    shortcut: "/icons/icon-192.png?v=5",
    apple: [{ url: "/icons/apple-touch-icon.png?v=5", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "in.torma",
  },
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const storedChoice = (await cookies()).get(AGE_CHOICE_COOKIE)?.value;
  const ageChoice = isAgeChoice(storedChoice) ? storedChoice : undefined;

  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${fontSerifItalic.variable} ${dmSans.variable} ${jakarta.variable} ${jetbrains.variable}`}
      data-comfort={comfortAttribute(ageChoice)}
      data-age-gate={ageChoice ? "done" : "pending"}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{if(localStorage.getItem('intorma-theme')==='light'){document.documentElement.classList.add('light')}}catch(e){}})()",
          }}
        />
        <meta
          name="description"
          content="Logo, poster, konten sosial, kemasan, sampai spanduk dan kartu nama. Brief singkat, harga jelas, progres bisa dipantau."
        />
        <JsonLd data={organizationJsonLd()} />
        <JsonLd data={websiteJsonLd()} />
      </head>
      <body className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
        <a href="#konten" className="skip-link">Lewati ke konten</a>
        {ageChoice ? null : <AgeGate />}
        <ScrollProgress />
        <MotionEffects />
        <span data-motion="page-end" aria-hidden className="sr-only" />
        <PageFade>
          {/* Satu main landmark untuk semua halaman; target skip link. */}
          <main id="konten" tabIndex={-1} className="main-content">{children}</main>
        </PageFade>
        <HydrationSignal />
        <StorefrontBottomNav />
        <ServiceWorkerRegister />
        <InstallButtonLazy />
        <AppBackHandler />
        <QuickTools />
        <ToastHost />
      </body>
    </html>
  );
}