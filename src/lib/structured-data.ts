import { SITE_NAME, WA_NUMBER, waLink } from "./site";

export function publicUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://intorma-psi.vercel.app").replace(/\/$/, "");
}

/** Amankan JSON-LD dari tag penutup yang berasal dari teks database. */
export function jsonLdHtml(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: publicUrl(),
    email: "lucky77ag@gmail.com",
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer service",
      telephone: `+${WA_NUMBER}`,
      url: waLink(),
      availableLanguage: ["id"],
    },
  };
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: publicUrl(),
    inLanguage: "id",
  };
}

export function breadcrumbJsonLd(items: ReadonlyArray<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.path.startsWith("http") ? item.path : `${publicUrl()}${item.path}`,
    })),
  };
}

export type StructuredService = {
  id: string;
  name: string;
  blurb: string;
  price_from: number;
  active: boolean;
};

/** Hanya data nyata dari katalog; tidak ada rating/testimoni buatan. */
export function servicesJsonLd(services: readonly StructuredService[]) {
  return services
    .filter((service) => service.active && service.name && service.blurb)
    .map((service) => ({
      "@context": "https://schema.org",
      "@type": "Service",
      name: service.name,
      description: service.blurb,
      provider: { "@type": "Organization", name: SITE_NAME, url: publicUrl() },
      url: `${publicUrl()}/order?layanan=${encodeURIComponent(service.id)}`,
      ...(service.price_from > 0
        ? {
            offers: {
              "@type": "Offer",
              priceCurrency: "IDR",
              lowPrice: service.price_from,
              availability: "https://schema.org/InStock",
            },
          }
        : {}),
    }));
}

export function faqJsonLd(entries: ReadonlyArray<{ q: string; a: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: entries.map((entry) => ({
      "@type": "Question",
      name: entry.q,
      acceptedAnswer: { "@type": "Answer", text: entry.a },
    })),
  };
}
