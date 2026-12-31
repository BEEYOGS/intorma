import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from './d2-icons';

type ToastTone = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, tone === 'error' ? 7000 : 3600);
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="no-print fixed inset-x-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:inset-x-auto md:bottom-5 md:right-5 z-[120] flex md:w-full md:max-w-sm flex-col gap-2 pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex items-start justify-between gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-4 py-3 text-sm text-[var(--v2-text-base)] shadow-[var(--v2-elevation-floating)]"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {toast.tone === 'success' && (
                <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--v2-success-fg)]" />
              )}
              {toast.tone === 'error' && (
                <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--v2-danger-fg)]" />
              )}
              {toast.tone === 'info' && (
                <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--v2-text-accent)]" />
              )}
              <span className="min-w-0 break-words leading-snug">{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Tutup notifikasi"
              className="comfort-target relative inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-[4px] text-[var(--v2-text-faint)] before:absolute before:-inset-1.5 before:content-[''] hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)]"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
