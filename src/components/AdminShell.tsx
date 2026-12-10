import Link from "next/link";
import type { ReactNode } from "react";
import { ExternalLink, LogOut } from "lucide-react";
import { adminLogout } from "@/app/actions";
import { SITE_NAME } from "@/lib/site";
import { currentAdmin } from "@/lib/auth";
import {
  adminTabs,
  primaryAdminTabKeys,
  visibleAdminTabs,
  type AdminTab,
  type AdminTabDefinition,
} from "@/lib/admin-tabs";
import { AdminBottomNav } from "@/components/AdminBottomNav";
import { AdminMenu } from "@/components/AdminMenu";
import { CommandPaletteLazy } from "@/components/CommandPaletteLazy";
import { AdminShortcuts } from "@/components/AdminShortcuts";
import { PushNotificationControl } from "@/components/PushNotificationControl";
import { NotificationBell } from "@/components/NotificationBell";
import { unreadNotificationCount } from "@/lib/notification-store";

const primaryKeys = new Set<string>(primaryAdminTabKeys);

export type { AdminTab } from "@/lib/admin-tabs";

export async function AdminShell({ active, children }: { active: AdminTab; children: ReactNode }) {
  const actor = await currentAdmin();
  const tabs = visibleAdminTabs(actor?.role);
  // Gagal membaca unread tidak boleh menjatuhkan seluruh panel admin.
  const unreadNotifications = actor?.id
    ? await unreadNotificationCount("admin", Number(actor.id)).catch(() => 0)
    : 0;
  const current = tabs.find((tab) => tab.key === active) ?? tabs[0] ?? adminTabs[0];

  return (
    <div className="min-h-dvh">
      <header data-mobile-chrome className="topbar sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur-sm">
        <div className="wrap flex h-14 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-4 sm:gap-6">
            <Link href="/" aria-label={`${SITE_NAME} — beranda`} className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/int.svg" alt={SITE_NAME} className="h-6 w-auto" />
            </Link>
            <nav aria-label="Navigasi admin utama" className="hidden items-center gap-1 md:flex">
              {tabs
                .filter((tab: AdminTabDefinition) => primaryKeys.has(tab.key))
                .map((tab) => {
                  const on = active === tab.key;
                  return (
                    <Link
                      key={tab.key}
                      href={tab.href}
                      aria-current={on ? "page" : undefined}
                      className={`inline-flex min-h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-[var(--radius-sharp)] px-2.5 text-sm font-medium transition-colors lg:px-3 ${
                        on
                          ? "bg-[var(--panel-2)] text-[var(--text)]"
                          : "text-[var(--text-3)] hover:bg-[var(--panel)] hover:text-[var(--text)]"
                      }`}
                    >
                      <span className="lg:hidden">{tab.short}</span>
                      <span className="hidden lg:inline">{tab.label}</span>
                    </Link>
                  );
                })}
            </nav>
            <div className="min-w-0 md:hidden">
              <p className="eyebrow leading-none">Admin</p>
              <p className="mt-1 truncate text-sm font-semibold leading-none">{current.label}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <NotificationBell initialUnread={unreadNotifications} />
            <PushNotificationControl publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? ""} />
            <Link
              href="/"
              aria-label="Lihat situs"
              className="hidden px-3 py-1.5 text-sm text-[var(--text-3)] transition-colors hover:text-[var(--text)] lg:inline-flex"
            >
              Lihat situs <ExternalLink aria-hidden className="ml-1.5 size-3.5" />
            </Link>
            <AdminMenu tabs={tabs} active={active} />
            <form action={adminLogout}>
              <button type="submit" className="btn btn-ghost !h-10 !px-3 text-xs" aria-label="Keluar dari admin">
                <LogOut aria-hidden className="size-4 sm:hidden" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className="wrap pb-[calc(var(--bottom-bar-safe)+1.5rem)] pt-10 sm:pb-12 sm:pt-12">
        {children}
      </div>

      <CommandPaletteLazy />
      <AdminShortcuts />

      <AdminBottomNav active={active} visibleTabs={tabs} />
    </div>
  );
}
