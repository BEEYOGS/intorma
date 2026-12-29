'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Menu, X } from '../../src/components/ui/d2-icons';

export function NextMobileNav({
  links,
}: {
  links: readonly { href: string; label: string }[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-label={open ? 'Tutup menu' : 'Buka menu'}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex size-11 cursor-pointer items-center justify-center rounded-md border border-[var(--v2-border-base)] text-[var(--text-secondary)] hover:bg-[var(--v2-sidebar-hover)]"
      >
        {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
      </button>

      {open && (
        <nav
          aria-label="Menu seluler"
          className="absolute inset-x-0 top-12 z-40 border-b border-[var(--v2-border-muted)] bg-[#080808] p-4 shadow-[var(--v2-elevation-floating)]"
        >
          <ul className="grid gap-1">
            {links.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
