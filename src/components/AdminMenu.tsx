"use client";

import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { useOverlayRegistration } from "@/hooks/useOverlayRegistration";
import { AdminNavGroups } from "@/components/AdminNavGroups";
import type { AdminTab, AdminTabDefinition } from "@/lib/admin-tabs";

const PANEL_ID = "admin-menu-panel";

/** Menu grup untuk layar sedang/besar. Sumber datanya sama dengan sheet mobile. */
export function AdminMenu({ tabs, active }: { tabs: readonly AdminTabDefinition[]; active: AdminTab }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  function close(restoreFocus = false) {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }

  useOverlayRegistration("admin-menu", open, () => close(true));

  useEffect(() => {
    if (!open) return;
    const focusable = () =>
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => el.offsetParent !== null);

    const frame = requestAnimationFrame(() => focusable()[0]?.focus());
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative hidden md:block">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? "Tutup menu admin" : "Buka menu admin"}
        aria-expanded={open}
        aria-controls={PANEL_ID}
        className={`inline-flex min-h-12 items-center gap-2 rounded-[var(--radius-sharp)] border px-3 text-[13px] font-medium transition-colors ${
          open
            ? "border-[var(--border-2)] bg-[var(--panel-2)] text-[var(--text)]"
            : "border-[var(--border)] text-[var(--text-2)] hover:bg-[var(--panel)] hover:text-[var(--text)]"
        }`}
      >
        {open ? <X aria-hidden className="size-4" /> : <Menu aria-hidden className="size-4" />}
        Menu
      </button>
      {open ? (
        <div
          ref={panelRef}
          id={PANEL_ID}
          aria-label="Semua halaman admin"
          className="absolute right-0 top-14 z-50 max-h-[70dvh] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-[var(--radius-sharp)] border border-[var(--border-2)] bg-[var(--panel)] p-4 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.9)]"
        >
          <div className="mb-4 border-b border-[var(--border)] pb-3">
            <p className="eyebrow">Navigasi admin</p>
            <p className="mt-1 text-xs leading-5 text-mute">
              Halaman dikelompokkan sesuai pekerjaan. Tampilan mengikuti izin akun kamu.
            </p>
          </div>
          <AdminNavGroups tabs={tabs} active={active} idPrefix="admin-desktop" onNavigate={() => close()} />
        </div>
      ) : null}
    </div>
  );
}
