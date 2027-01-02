import React, { useId, useState } from 'react';
import { ChevronDown } from './d2-icons';

interface CollapsibleSectionProps {
  title: string;
  hint?: string;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

/**
 * Bagian yang bisa dilipat di panel detail pesanan.
 *
 * Tujuannya menyederhanakan tampilan: panel "Kelola" punya banyak alat
 * (proof, SPK, checklist, QC, serah terima, percakapan) yang jarang dipakai
 * bersamaan. Isi tetap ter-mount saat tertutup supaya data yang dimuat
 * (pesan belum dibaca, proof terbaru) tidak hilang atau dimuat ulang saat
 * dibuka; hanya tampilannya yang disembunyikan (`hidden`).
 */
export function CollapsibleSection({
  title,
  hint,
  badge,
  defaultOpen = false,
  children,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();

  return (
    <section className="border-t border-[var(--v2-border-base)] pt-4">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="comfort-target flex w-full items-start justify-between gap-3 text-left"
      >
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--v2-text-base)]">
            {title}
            {badge}
          </span>
          {hint && (
            <span className="mt-0.5 block text-xs leading-relaxed text-[var(--v2-text-muted)]">
              {hint}
            </span>
          )}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`mt-0.5 size-4 shrink-0 text-[var(--v2-text-muted)] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>
      <div id={panelId} hidden={!open} className="mt-3 space-y-4">
        {children}
      </div>
    </section>
  );
}
