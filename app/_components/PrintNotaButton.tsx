'use client';

import { Printer } from '../../src/components/ui/d2-icons';

export function PrintNotaButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)] print:hidden"
    >
      <Printer className="size-4" aria-hidden="true" />
      Cetak / Simpan PDF
    </button>
  );
}
