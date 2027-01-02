import React from 'react';
import type { StickerShape } from '../../../lib/sticker/tipe';

/** Kartu bagian dengan judul, keterangan singkat, dan ikon opsional. */
export function KartuBagian({
  judul,
  keterangan,
  ikon: Ikon,
  aksi,
  children,
}: {
  judul: string;
  keterangan?: string;
  ikon?: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
  aksi?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-3.5 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          {Ikon && (
            <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] text-[var(--v2-text-muted)]">
              <Ikon aria-hidden="true" className="size-3.5" />
            </span>
          )}
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight text-[var(--v2-text-base)]">
              {judul}
            </h2>
            {keterangan && (
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--v2-text-muted)]">
                {keterangan}
              </p>
            )}
          </div>
        </div>
        {aksi && <div className="shrink-0">{aksi}</div>}
      </div>
      <div className="mt-3.5 space-y-3">{children}</div>
    </section>
  );
}

/** Baris ringkas label-nilai untuk ringkasan hasil hitung. */
export function BarisRingkas({
  label,
  nilai,
}: {
  label: string;
  nilai: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[var(--v2-border-base)] py-2 last:border-b-0">
      <dt className="min-w-0 text-xs text-[var(--v2-text-muted)]">{label}</dt>
      <dd className="text-right text-xs font-medium text-[var(--v2-text-base)]">
        {nilai}
      </dd>
    </div>
  );
}

const LABEL_BENTUK: Record<StickerShape, string> = {
  rounded: 'Lengkung',
  rectangle: 'Kotak',
  pill: 'Kapsul',
  circle: 'Lingkaran',
  chamfer: 'Chamfer',
};

/** Label singkat strategi auto-fit untuk kartu & modal edit. */
export const LABEL_STRATEGI: Record<import('../../../lib/sticker/tipe').FitStrategy, string> = {
  'single-base': '1 baris · ukuran dasar',
  'single-scaled': '1 baris · diperkecil agar muat',
  'two-line-partner': '2 baris · keterangan pasangan',
  'two-line-name': '2 baris · pecah nama/gelar',
  'two-line-fallback': '2 baris · ukuran minimum',
};

export const OPSI_BENTUK: ReadonlyArray<{ id: StickerShape; label: string }> = (
  Object.keys(LABEL_BENTUK) as StickerShape[]
).map((id) => ({ id, label: LABEL_BENTUK[id] }));

/** Ikon bentuk stiker yang sama untuk selector dan label. */
export function ShapeGlyph({ shape }: { shape: StickerShape }) {
  switch (shape) {
    case 'rectangle':
      return (
        <svg viewBox="0 0 36 22" aria-hidden="true" className="h-5 w-8">
          <rect
            x="2"
            y="2"
            width="32"
            height="18"
            fill="currentColor"
            fillOpacity="0.12"
            stroke="currentColor"
            strokeWidth="2"
          />
        </svg>
      );
    case 'pill':
      return (
        <svg viewBox="0 0 36 22" aria-hidden="true" className="h-5 w-8">
          <rect
            x="2"
            y="2"
            width="32"
            height="18"
            rx="9"
            fill="currentColor"
            fillOpacity="0.12"
            stroke="currentColor"
            strokeWidth="2"
          />
        </svg>
      );
    case 'circle':
      return (
        <svg viewBox="0 0 36 22" aria-hidden="true" className="h-5 w-8">
          <ellipse
            cx="18"
            cy="11"
            rx="15"
            ry="9"
            fill="currentColor"
            fillOpacity="0.12"
            stroke="currentColor"
            strokeWidth="2"
          />
        </svg>
      );
    case 'chamfer':
      return (
        <svg viewBox="0 0 36 22" aria-hidden="true" className="h-5 w-8">
          <polygon
            points="7,2 29,2 34,7 34,15 29,20 7,20 2,15 2,7"
            fill="currentColor"
            fillOpacity="0.12"
            stroke="currentColor"
            strokeWidth="2"
          />
        </svg>
      );
    case 'rounded':
    default:
      return (
        <svg viewBox="0 0 36 22" aria-hidden="true" className="h-5 w-8">
          <rect
            x="2"
            y="2"
            width="32"
            height="18"
            rx="4"
            fill="currentColor"
            fillOpacity="0.12"
            stroke="currentColor"
            strokeWidth="2"
          />
        </svg>
      );
  }
}

/** Kelas dasar untuk tombol kecil yang tetap memenuhi target sentuh 44px. */
export const KELAS_TOMBOL_SEGMEN =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer';

export function kelasAktif(aktif: boolean): string {
  return aktif
    ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
    : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)]';
}
