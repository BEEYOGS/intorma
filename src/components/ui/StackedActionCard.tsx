import React from 'react';
import { ChevronRight } from './d2-icons';
import { AppLink } from '../../lib/router';

export interface StackedActionCardItem {
  href: string;
  label: string;
  meta?: string;
}

/**
 * Kartu aksi bertumpuk Royal Blue (Obsidian Geist Nyx v2).
 *
 * Royal Blue `#3b5cf6` adalah satu-satunya aksen kromatik kuat di sistem dan
 * hanya dipakai untuk fokus/seleksi serta kartu ajakan utama — maksimal satu
 * per halaman. Bentuk dan bayangan mengikuti spesifikasi skill v2 apa adanya.
 */
export function StackedActionCard({
  title,
  subtitle,
  actions,
  className = '',
}: {
  title: string;
  subtitle: string;
  actions: ReadonlyArray<StackedActionCardItem>;
  className?: string;
}) {
  return (
    <div className={`relative pt-2 ${className}`}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-3 top-0 h-5 rounded-t-[8px] bg-[#283c82]/90"
      />
      <section className="relative rounded-[8px] bg-[#3b5cf6] p-5 text-white shadow-[0_12px_32px_-10px_rgba(59,92,246,0.45),inset_0_1px_0_rgba(255,255,255,0.22)]">
        <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-white">{title}</h2>
        <p className="on-color-ink-soft mt-1 text-[13px] leading-5">{subtitle}</p>
        <ul className="mt-4 space-y-0.5">
          {actions.map((action) => (
            <li key={action.href + action.label}>
              <AppLink
                href={action.href}
                className="group -mx-2 flex min-h-11 items-center gap-2 rounded-[6px] px-2 py-1.5 text-[13px] font-medium text-white hover:bg-white/10"
              >
                <ChevronRight className="on-color-ink-soft size-3.5 transition-transform group-hover:translate-x-0.5" />
                <span>{action.label}</span>
                {action.meta ? (
                  <span className="on-color-ink-soft ml-auto font-mono text-[10px] uppercase tracking-wider">
                    {action.meta}
                  </span>
                ) : null}
              </AppLink>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
