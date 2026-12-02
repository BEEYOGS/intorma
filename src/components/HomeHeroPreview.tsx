"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { ProductIllustration } from "@/components/ProductIllustration";

export type HeroPreviewService = {
  id: string;
  name: string;
  blurb: string;
  days: number;
  price: string;
};

const SHORT_LABEL: Record<string, string> = {
  logo: "Logo",
  "spanduk-flexi": "Spanduk",
  "kaos-dtf": "Kaos DTF",
};

/**
 * Panel pratinjau layanan di hero, mengikuti UI baru: tab monospace di atas,
 * ilustrasi besar di tengah, lalu nama/harga di bawah.
 */
export function HomeHeroPreview({ services }: { services: HeroPreviewService[] }) {
  const [active, setActive] = useState(0);

  if (services.length === 0) return null;
  const service = services[Math.min(active, services.length - 1)];

  return (
    <div className="intorma-card flex h-full w-full flex-col justify-between overflow-hidden border border-[var(--border)] bg-[var(--panel)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg-2)] px-4 py-2">
        <span className="font-mono text-2xs text-[var(--text-3)]">Pratinjau Layanan</span>
        <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Pilih pratinjau layanan">
          {services.map((item, index) => {
            const label = SHORT_LABEL[item.id] ?? item.name.split(" ")[0];
            const selected = index === active;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActive(index)}
                className={`intorma-pill shrink-0 whitespace-nowrap px-2.5 py-1 font-mono text-2xs transition-colors ${
                  selected
                    ? "bg-[var(--text)] font-medium text-[var(--bg)]"
                    : "text-[var(--text-3)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative flex min-h-[205px] flex-1 flex-col justify-between overflow-hidden bg-[var(--bg-2)] px-5 py-4">
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.16]"
          style={{
            backgroundImage: "radial-gradient(currentColor 0.6px, transparent 0.6px)",
            backgroundSize: "11px 11px",
          }}
        />
        <ProductIllustration service={service} className="relative mx-auto h-32 w-full max-w-[260px] text-[var(--text-2)]" />
        <p className="relative font-mono text-2xs uppercase tracking-[0.12em] text-[var(--text-3)]">
          {service.days} hari kerja · file final via Drive
        </p>
      </div>

      <div className="border-t border-[var(--border)] bg-[var(--panel)] px-4 py-3.5">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold text-[var(--text)]">{service.name}</h2>
          <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-2)]">{service.blurb}</p>
        </div>
        <Link
          href={`/order?layanan=${service.id}`}
          className="intorma-pill mt-3 inline-flex w-full shrink-0 items-center justify-center gap-1.5 whitespace-nowrap border border-accent/35 bg-accent/10 px-3.5 py-2 font-mono text-xs font-semibold text-[var(--accent-2)] transition-colors hover:bg-accent hover:text-white sm:w-fit"
        >
          <span>{service.price}</span>
          <ArrowUpRight aria-hidden className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}
