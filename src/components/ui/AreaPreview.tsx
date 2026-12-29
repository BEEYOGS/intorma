import { formatQty } from '../../lib/format';

const MAX_W = 200;
const MAX_H = 120;

/** Pratinjau proporsional ukuran cetak (cm) sebagai persegi panjang berskala. */
export function AreaPreview({ widthCm, heightCm }: { widthCm: number; heightCm: number }) {
  if (!(widthCm > 0) || !(heightCm > 0)) return null;

  const ratio = widthCm / heightCm;
  let boxW = MAX_W;
  let boxH = MAX_W / ratio;
  if (boxH > MAX_H) {
    boxH = MAX_H;
    boxW = MAX_H * ratio;
  }
  const areaM2 = (widthCm * heightCm) / 10_000;

  return (
    <div
      aria-hidden="true"
      className="flex h-44 items-center justify-center rounded-md border border-dashed border-[var(--border)] bg-[var(--bg-subtle)]"
    >
      <div className="relative">
        <span className="absolute -top-5 left-1/2 -translate-x-1/2 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
          {widthCm} cm
        </span>
        <span className="absolute top-1/2 -right-5 -translate-y-1/2 whitespace-nowrap rounded-sm bg-[var(--bg-subtle)] px-1 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
          {heightCm} cm
        </span>
        <div
          className="flex items-center justify-center rounded-sm shadow-[var(--v2-elevation-raised)] transition-[width,height] duration-500 ease-out"
          style={{
            width: boxW,
            height: boxH,
            background: 'linear-gradient(135deg, var(--text-primary), var(--text-secondary))',
            color: 'var(--bg)',
          }}
        >
          <span className="font-mono text-xs font-semibold tabular-nums">
            {formatQty(areaM2)} m²
          </span>
        </div>
      </div>
    </div>
  );
}
