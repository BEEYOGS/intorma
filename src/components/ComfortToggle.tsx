"use client";

import { useCallback, useEffect, useState } from "react";
import { Type } from "lucide-react";
import { COMFORT_EVENT, writeAgeChoiceCookie, type AgeChoice } from "@/lib/comfort";

/** Tombol tampilan nyaman; bisa dipasang di header, menu, dan footer. */
export function ComfortToggle({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  const [comfort, setComfort] = useState(false);

  useEffect(() => {
    const sync = (choice?: AgeChoice) => {
      setComfort(
        choice
          ? choice === "comfort"
          : document.documentElement.dataset.comfort === "1",
      );
    };
    const onComfort = (event: Event) => sync((event as CustomEvent<AgeChoice>).detail);
    sync();
    window.addEventListener(COMFORT_EVENT, onComfort);
    return () => window.removeEventListener(COMFORT_EVENT, onComfort);
  }, []);

  const toggle = useCallback(() => {
    const next: AgeChoice = comfort ? "standard" : "comfort";
    writeAgeChoiceCookie(next);
    setComfort(next === "comfort");
  }, [comfort]);

  const label = compact
    ? comfort
      ? "Teks standar"
      : "Teks besar"
    : comfort
      ? "Tampilan standar"
      : "Tampilan teks besar";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={comfort}
      title="Perbesar teks dan tombol, atau kembali ke tampilan standar"
      className={`inline-flex min-h-12 items-center gap-1.5 transition-colors hover:text-[var(--text)] ${
        compact ? "px-2.5 py-1.5 text-sm" : ""
      } ${className}`}
    >
      {compact ? <Type aria-hidden className="size-4 shrink-0 opacity-70" /> : null}
      {label}
    </button>
  );
}
