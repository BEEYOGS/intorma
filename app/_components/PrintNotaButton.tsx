'use client';

import { Printer } from '../../src/components/ui/d2-icons';

export function PrintNotaButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="oc-btn-contrast inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[4px] px-4 text-sm font-semibold print:hidden"
    >
      <Printer className="size-4" aria-hidden="true" />
      Cetak / Simpan PDF
    </button>
  );
}
