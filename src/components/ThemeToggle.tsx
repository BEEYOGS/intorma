"use client";

import { useCallback, useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

const THEME_KEY = "intorma-theme";

/**
 * Toggle tema terang/gelap ala UI baru.
 * Default gelap; pilihan disimpan di localStorage dan diterapkan sebelum hidrasi
 * lewat skrip inline di layout agar tidak ada flash.
 */
export function ThemeToggle({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  const [light, setLight] = useState(false);

  useEffect(() => {
    setLight(document.documentElement.classList.contains("light"));
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_KEY) setLight(event.newValue === "light");
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggle = useCallback(() => {
    const next = !light;
    document.documentElement.classList.toggle("light", next);
    try {
      localStorage.setItem(THEME_KEY, next ? "light" : "dark");
    } catch {
      // localStorage bisa diblokir (mode privat); tema tetap berubah untuk sesi ini.
    }
    setLight(next);
  }, [light]);

  const label = light ? "Tema gelap" : "Tema terang";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={light}
      aria-label={light ? "Aktifkan tema gelap" : "Aktifkan tema terang"}
      title="Ganti tema terang atau gelap"
      className={`inline-flex min-h-12 items-center gap-1.5 transition-colors hover:text-[var(--text)] ${
        compact ? "px-2.5 py-1.5 text-sm" : ""
      } ${className}`}
    >
      {light ? (
        <Moon aria-hidden className="size-4 shrink-0 opacity-70" />
      ) : (
        <Sun aria-hidden className="size-4 shrink-0 opacity-70" />
      )}
      {compact ? null : label}
    </button>
  );
}
