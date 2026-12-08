"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ArrowUpRight, Minus, Plus, X } from "lucide-react";
import { ProductIllustration } from "@/components/ProductIllustration";
import { SpotlightCard } from "@/components/SpotlightCard";
import { rupiah } from "@/lib/format";

export type StorefrontService = {
  id: string;
  name: string;
  blurb: string;
  days: number;
  priceText: string;
  /** Harga per unit untuk perkiraan total; null bila harus dihitung sesuai brief. */
  unitPrice: number | null;
};

type CartLine = { id: string; qty: number };

const CART_KEY = "intorma-keranjang";
const MAX_QTY = 20;

export function StorefrontServices({
  services,
  featuredCount,
  waNumber,
}: {
  services: StorefrontService[];
  featuredCount: number;
  waNumber: string;
}) {
  const featured = services.slice(0, featuredCount);
  const byId = useMemo(() => new Map(services.map((svc) => [svc.id, svc])), [services]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const parsed = JSON.parse(window.localStorage.getItem(CART_KEY) || "[]") as unknown;
      if (Array.isArray(parsed)) {
        const restored: CartLine[] = [];
        for (const item of parsed) {
          const id = typeof item?.id === "string" ? item.id : "";
          const qty = Math.floor(Number(item?.qty));
          if (byId.has(id) && qty >= 1 && !restored.some((line) => line.id === id)) {
            restored.push({ id, qty: Math.min(qty, MAX_QTY) });
          }
        }
        setCart(restored);
      }
    } catch {
      // Data lokal rusak: mulai dengan keranjang kosong.
    }
    setReady(true);
  }, [byId]);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      // Penyimpanan penuh atau diblokir: keranjang tetap berfungsi untuk sesi ini.
    }
  }, [cart, ready]);

  function setQty(id: string, qty: number) {
    setCart((current) => {
      const next = qty <= 0 ? current.filter((line) => line.id !== id) : [
        ...current.filter((line) => line.id !== id),
        { id, qty: Math.min(qty, MAX_QTY) },
      ];
      return next.sort((a, b) => (byId.get(a.id)?.name ?? "").localeCompare(byId.get(b.id)?.name ?? "", "id"));
    });
  }

  const lines = cart
    .map((line) => ({ ...line, svc: byId.get(line.id) }))
    .filter((line): line is CartLine & { svc: StorefrontService } => Boolean(line.svc));
  const itemCount = lines.reduce((sum, line) => sum + line.qty, 0);
  const estimate = lines.reduce((sum, line) => sum + (line.svc.unitPrice ?? 0) * line.qty, 0);
  const hasUncounted = lines.some((line) => line.svc.unitPrice === null);
  const qtyOf = (id: string) => cart.find((line) => line.id === id)?.qty ?? 0;

  const waText = [
    "Halo in.torma, saya ingin memesan:",
    ...lines.map((line) => `- ${line.svc.name} x${line.qty} (${line.svc.priceText})`),
    `Perkiraan total: ${rupiah(estimate)}${hasUncounted ? " (belum termasuk layanan sesuai brief)" : ""}`,
  ].join("\n");
  const waHref = `https://wa.me/${waNumber}?text=${encodeURIComponent(waText)}`;
  const orderHref = lines.length === 1 ? `/order?layanan=${lines[0].id}` : "/order";

  return (
    <>
      <div data-motion="stagger" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-[var(--border)] border border-[var(--border)] rounded-[var(--radius-sharp)] overflow-hidden">
        {featured.map((svc) => {
          const qty = qtyOf(svc.id);
          return (
            <SpotlightCard
              key={svc.id}
              motion="reveal"
              className="card-lift group flex flex-col bg-[var(--panel)] p-5 sm:p-6 hover:bg-[var(--panel-2)]"
            >
              <Link href={`/order?layanan=${svc.id}`} className="flex flex-1 flex-col">
                <div className="relative mb-4 grid h-32 place-items-center overflow-hidden rounded-tag-sm border border-line bg-white/[0.015] px-4 text-[var(--text-2)] transition-colors group-hover:text-[var(--text)]">
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 opacity-[0.16]"
                    style={{
                      backgroundImage: "radial-gradient(currentColor 0.6px, transparent 0.6px)",
                      backgroundSize: "11px 11px",
                    }}
                  />
                  <ProductIllustration service={{ id: svc.id }} className="relative h-24 w-full max-w-[220px]" />
                  <ArrowUpRight aria-hidden className="absolute right-3 top-3 size-4 text-[var(--text-3)] transition-colors group-hover:text-[var(--accent-2)]" />
                </div>
                <h3 className="text-base font-medium text-[var(--text)] mb-1">{svc.name}</h3>
                <p className="text-xs text-[var(--text-3)] leading-relaxed min-h-[2.5rem]">{svc.blurb}</p>
                <div className="flex items-center justify-between mt-4">
                  <span className="mono text-sm text-[var(--accent-2)]">{svc.priceText}</span>
                  <span className="text-xs text-[var(--text-3)]">± {svc.days} hari</span>
                </div>
              </Link>
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3">
                <span className="text-xs text-[var(--text-3)]" aria-live="polite">
                  {qty > 0 ? `Di pesanan ×${qty}` : "Belum di pesanan"}
                </span>
                <button
                  type="button"
                  onClick={() => setQty(svc.id, qty + 1)}
                  aria-label={`Tambah ${svc.name} ke pesanan`}
                  className="btn btn-ghost min-h-10 px-3 text-xs"
                >
                  <Plus aria-hidden className="size-3.5" /> Tambah
                </button>
              </div>
            </SpotlightCard>
          );
        })}
      </div>

      {itemCount > 0 && (
        <section
          aria-label="Keranjang pesanan"
          className="card fixed inset-x-3 bottom-[var(--bottom-overlay-offset)] z-30 mx-auto max-w-md p-4 shadow-2xl sm:inset-x-auto sm:bottom-4 sm:right-4 sm:mx-0 sm:w-[380px]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[var(--text)]">{itemCount} item di pesanan</p>
              <p className="mono mt-0.5 text-sm text-[var(--accent-2)]">Perkiraan {rupiah(estimate)}</p>
              {hasUncounted && (
                <p className="mt-1 text-xs text-[var(--text-3)]">Belum termasuk layanan per m², per unit, atau sesuai brief.</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCart([])}
              className="inline-flex min-h-10 items-center gap-1 text-xs text-[var(--text-3)] underline underline-offset-4 hover:text-[var(--text)]"
            >
              <X aria-hidden className="size-3.5" /> Kosongkan
            </button>
          </div>

          <ul className="mt-3 max-h-40 space-y-2 overflow-y-auto">
            {lines.map((line) => (
              <li key={line.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate text-[var(--text-2)]">{line.svc.name}</span>
                <span className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setQty(line.id, line.qty - 1)}
                    aria-label={`Kurangi ${line.svc.name}`}
                    className="grid size-9 place-items-center rounded-tag-sm border border-line text-[var(--text)] hover:border-[var(--accent)]"
                  >
                    <Minus aria-hidden className="size-3.5" />
                  </button>
                  <span className="w-7 text-center tabular-nums">{line.qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty(line.id, line.qty + 1)}
                    disabled={line.qty >= MAX_QTY}
                    aria-label={`Tambah ${line.svc.name}`}
                    className="grid size-9 place-items-center rounded-tag-sm border border-line text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
                  >
                    <Plus aria-hidden className="size-3.5" />
                  </button>
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex flex-wrap gap-2">
            <a href={waHref} target="_blank" rel="noreferrer" className="btn btn-wa min-h-11 flex-1 justify-center text-sm">
              Kirim ke WhatsApp
            </a>
            <Link href={orderHref} className="btn btn-ghost min-h-11 flex-1 justify-center text-sm">
              Buat pesanan <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
