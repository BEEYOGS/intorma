import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, type BootstrapResponse } from './api';
import { INITIAL_PAYMENT_SETTINGS, INITIAL_REVIEWS, INITIAL_SERVICES } from './catalog-data';
import {
  addCartItem,
  cartTotalQty,
  loadCart,
  removeCartItem,
  saveCart,
  updateCartQty,
  type CartItem,
} from './cart';

interface LocationState {
  pathname: string;
  search: string;
  hash: string;
}

interface AppContextValue {
  location: LocationState;
  navigate: (to: string) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  comfort: boolean;
  toggleComfort: () => void;
  bootstrap: BootstrapResponse;
  loadingBootstrap: boolean;
  refreshBootstrap: () => Promise<void>;
  favorites: string[];
  toggleFavorite: (serviceId: string) => void;
  cart: CartItem[];
  cartQty: number;
  addToCart: (serviceId: string, qty?: number) => void;
  updateCartItemQty: (serviceId: string, qty: number) => void;
  removeFromCart: (serviceId: string) => void;
  clearCart: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function readLocation(): LocationState {
  return {
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
    hash: window.location.hash || '',
  };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useState<LocationState>(() => readLocation());
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    document.documentElement.classList.contains('dark') ? 'dark' : 'light',
  );
  const [comfort, setComfort] = useState<boolean>(
    () => document.documentElement.getAttribute('data-comfort') === '1',
  );
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const parsed: unknown = JSON.parse(window.localStorage.getItem('intorma-favorites') || '[]');
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  });
  const [cart, setCart] = useState<CartItem[]>(() => loadCart());

  const [bootstrap, setBootstrap] = useState<BootstrapResponse>({
    services: INITIAL_SERVICES,
    settings: INITIAL_PAYMENT_SETTINGS,
    reviews: INITIAL_REVIEWS,
    activity: [],
    gateways: {
      midtransEnabled: false,
      midtransEnvironment: 'sandbox',
      driveEnabled: false,
      waProvider: 'fonnte',
      waConfigured: false,
      siteUrl: 'https://in-torma.vercel.app',
      vapidPublicKey: '',
    },
  });
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      // Respons non-JSON (mis. HTML dari hosting) menjadi {} di requestJson.
      // Hanya pakai data yang bentuknya valid; sisanya tetap default.
      if (Array.isArray(data?.services) && Array.isArray(data?.reviews) && data?.settings) {
        setBootstrap((prev) => ({
          ...prev,
          ...data,
          activity: Array.isArray(data.activity) ? data.activity : prev.activity,
          gateways: data.gateways ?? prev.gateways,
        }));
      }
    } catch {
      // Fallback remains populated with catalog-data defaults
    } finally {
      setLoadingBootstrap(false);
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
  }, [refreshBootstrap]);

  useEffect(() => {
    const onPop = () => {
      setLocation(readLocation());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: string) => {
    if (to.startsWith('http://') || to.startsWith('https://') || to.startsWith('mailto:')) {
      window.location.href = to;
      return;
    }
    const url = new URL(to, window.location.origin);
    const nextPath = url.pathname + url.search + url.hash;
    // Navigasi selalu commit sinkron. View Transitions API sempat dicoba di
    // sini, tetapi callback-nya bisa tertunda pada tab non-aktif sehingga URL
    // tidak pernah berubah. Animasi antar-halaman ditangani CSS route-enter.
    window.history.pushState({}, '', nextPath);
    setLocation({
      pathname: url.pathname,
      search: url.search,
      hash: url.hash,
    });
    if (url.hash) {
      // Halaman tujuan bisa dimuat lazy, jadi elemen anchor belum tentu ada
      // pada frame pertama. Cari elemennya sampai ±1,2 detik sebelum menyerah.
      const id = decodeURIComponent(url.hash.slice(1));
      let attempts = 0;
      const reveal = () => {
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
        if (attempts++ < 24) setTimeout(reveal, 50);
      };
      setTimeout(reveal, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  // Klik notifikasi tembus: fokuskan tab dan buka halaman pesanan terkait.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: unknown; url?: unknown } | null;
      if (!data || data.type !== 'intorma:push-open' || typeof data.url !== 'string') return;
      try {
        const url = new URL(data.url, window.location.origin);
        if (url.origin !== window.location.origin) return;
        navigate(url.pathname + url.search + url.hash);
      } catch {}
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [navigate]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      if (next === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      const themeColor = document.querySelector('meta[name="theme-color"]');
      if (themeColor) {
        themeColor.setAttribute('content', next === 'dark' ? '#09090b' : '#fafafa');
      }
      try {
        window.localStorage.setItem('intorma-theme', next);
      } catch {}
      return next;
    });
  }, []);

  const toggleComfort = useCallback(() => {
    setComfort((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.setAttribute('data-comfort', '1');
        try {
          window.localStorage.setItem('intorma-comfort', '1');
        } catch {}
      } else {
        document.documentElement.removeAttribute('data-comfort');
        try {
          window.localStorage.setItem('intorma-comfort', '0');
        } catch {}
      }
      return next;
    });
  }, []);

  const addToCart = useCallback((serviceId: string, qty = 1) => {
    setCart((prev) => {
      const next = addCartItem(prev, serviceId, qty);
      saveCart(next);
      return next;
    });
  }, []);

  const updateCartItemQty = useCallback((serviceId: string, qty: number) => {
    setCart((prev) => {
      const next = updateCartQty(prev, serviceId, qty);
      saveCart(next);
      return next;
    });
  }, []);

  const removeFromCart = useCallback((serviceId: string) => {
    setCart((prev) => {
      const next = removeCartItem(prev, serviceId);
      saveCart(next);
      return next;
    });
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    saveCart([]);
  }, []);

  const toggleFavorite = useCallback((serviceId: string) => {
    setFavorites((prev) => {
      const next = prev.includes(serviceId)
        ? prev.filter((id) => id !== serviceId)
        : [...prev, serviceId];
      try {
        window.localStorage.setItem('intorma-favorites', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  return (
    <AppContext.Provider
      value={{
        location,
        navigate,
        theme,
        toggleTheme,
        comfort,
        toggleComfort,
        bootstrap,
        loadingBootstrap,
        refreshBootstrap,
        favorites,
        toggleFavorite,
        cart,
        cartQty: cartTotalQty(cart),
        addToCart,
        updateCartItemQty,
        removeFromCart,
        clearCart,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

export function AppLink({
  href,
  children,
  className = '',
  onClick,
  ...rest
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const { navigate } = useApp();
  return (
    <a
      href={href}
      className={className}
      onClick={(e) => {
        if (onClick) onClick(e);
        if (
          e.defaultPrevented ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.altKey ||
          href.startsWith('http') ||
          href.startsWith('mailto:')
        ) {
          return;
        }
        e.preventDefault();
        navigate(href);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
