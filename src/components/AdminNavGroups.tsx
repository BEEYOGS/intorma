"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { DevLogo } from "@/components/DevLogo";
import { ADMIN_ICONS, groupedAdminTabs, type AdminGroup, type AdminTab, type AdminTabDefinition } from "@/lib/admin-tabs";

/**
 * Satu daftar navigasi untuk desktop dan mobile. Tidak ada query database:
 * tab sudah difilter berdasarkan izin di server sebelum dikirim ke komponen ini.
 */
export function AdminNavGroups({
  tabs,
  active,
  onNavigate,
  idPrefix,
}: {
  tabs: readonly AdminTabDefinition[];
  active: AdminTab;
  onNavigate?: () => void;
  idPrefix: string;
}) {
  const groups = groupedAdminTabs(tabs);

  return (
    <div className="space-y-5">
      {groups.map((group: { key: AdminGroup; label: string; hint: string; tabs: readonly AdminTabDefinition[] }) => (
        <section key={group.key} aria-labelledby={`${idPrefix}-group-${group.key}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-1">
            <h3 id={`${idPrefix}-group-${group.key}`} className="eyebrow">{group.label}</h3>
            <p className="text-2xs text-mute">{group.hint}</p>
          </div>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {group.tabs.map((tab) => {
              const on = active === tab.key;
              const Icon = ADMIN_ICONS[tab.key];
              const isDev = tab.key === "dev";
              return (
                <li key={tab.key}>
                  <Link
                    href={tab.href}
                    onClick={onNavigate}
                    aria-current={on ? "page" : undefined}
                    className={`flex min-h-14 items-center gap-3 rounded-[var(--radius-sharp)] border px-3 py-2 text-sm font-medium transition-colors ${
                      on
                        ? "border-[var(--border-2)] bg-[var(--panel-2)] text-[var(--text)]"
                        : "border-[var(--border)] text-[var(--text-2)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]"
                    }`}
                  >
                    {isDev ? (
                      <DevLogo />
                    ) : (
                      <>
                        <Icon aria-hidden className="size-[18px] shrink-0" strokeWidth={on ? 2 : 1.7} />
                        <span className="min-w-0 flex-1 truncate">{tab.label}</span>
                        {on ? <span className="mono shrink-0 text-2xs text-accent-strong"> Aktif</span> : null}
                        <ArrowUpRight aria-hidden className="size-3.5 shrink-0 text-mute" />
                      </>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
