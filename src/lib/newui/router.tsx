"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { api, type BootstrapResponse } from "./api";
import { INITIAL_PAYMENT_SETTINGS, INITIAL_REVIEWS, INITIAL_SERVICES } from "./catalog-data";

interface LocationState { pathname: string; search: string; hash: string; }

interface AppContextValue {
  location: LocationState;
  navigate: (to: string) => void;
  theme: "dark" | "light";
  toggleTheme: () => void;
  comfort: boolean;
  toggleComfort: () => void;
  bootstrap: BootstrapResponse;
  loadingBootstrap: boolean;
  refreshBootstrap: () => Promise<void>;
  favorites: string[];
  toggleFavorite: (serviceId: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children, initialBootstrap }: { children: React.ReactNode; initialBootstrap?: BootstrapResponse }) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const searchParams = useSearchParams();
  const search = searchParams?.toString() ? `?${searchParams.toString()}` : "";
  const [hash, setHash] = useState("");

  useEffect(() => {
    const update = () => setHash(window.location.hash || "");
    update();
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, [pathname, search]);

  const location: LocationState = { pathname, search, hash };

  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [comfort, setComfort] = useState<boolean>(false);
  const [favorites, setFavorites] = useState<string[]>([]);

  useEffect(() => {
    setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
    setComfort(document.documentElement.getAttribute("data-comfort") === "1");
    try {
      const raw = window.localStorage.getItem("intorma-favorites");
      setFavorites(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {}
  }, []);

  const [bootstrap, setBootstrap] = useState<BootstrapResponse>(
    initialBootstrap ?? {
      services: INITIAL_SERVICES,
      settings: INITIAL_PAYMENT_SETTINGS,
      reviews: INITIAL_REVIEWS,
      activity: [],
    },
  );
  const [loadingBootstrap, setLoadingBootstrap] = useState(!initialBootstrap);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      setBootstrap(data);
    } catch {
      // keep fallback
    } finally {
      setLoadingBootstrap(false);
    }
  }, []);

  useEffect(() => {
    if (!initialBootstrap) refreshBootstrap();
  }, [initialBootstrap, refreshBootstrap]);

  const navigate = useCallback((to: string) => {
    if (to.startsWith("http://") || to.startsWith("https://") || to.startsWith("mailto:")) {
      window.location.href = to;
      return;
    }
    router.push(to);
  }, [router]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      if (next === "dark") document.documentElement.classList.add("dark");
      else document.documentElement.classList.remove("dark");
      try { window.localStorage.setItem("intorma-theme", next); } catch {}
      return next;
    });
  }, []);

  const toggleComfort = useCallback(() => {
    setComfort((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.setAttribute("data-comfort", "1");
        try { window.localStorage.setItem("intorma-comfort", "1"); } catch {}
      } else {
        document.documentElement.removeAttribute("data-comfort");
        try { window.localStorage.setItem("intorma-comfort", "0"); } catch {}
      }
      return next;
    });
  }, []);

  const toggleFavorite = useCallback((serviceId: string) => {
    setFavorites((prev) => {
      const next = prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId];
      try { window.localStorage.setItem("intorma-favorites", JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  return (
    <AppContext.Provider value={{ location, navigate, theme, toggleTheme, comfort, toggleComfort, bootstrap, loadingBootstrap, refreshBootstrap, favorites, toggleFavorite }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

export function AppLink({ href, children, className = "", onClick, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const isExternal = href.startsWith("http") || href.startsWith("mailto:");
  if (isExternal) {
    return <a href={href} className={className} onClick={onClick} {...rest}>{children}</a>;
  }
  return (
    <Link href={href} className={className} onClick={onClick as any} {...(rest as any)}>
      {children}
    </Link>
  );
}
