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
      className="flex h-44 items-center justify-center rounded-[6px] border-[0.5px] border-dashed border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)]"
    >
      <div className="relative">
        <span className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
          {widthCm} cm
        </span>
        <span className="absolute top-1/2 -right-6 -translate-y-1/2 whitespace-nowrap rounded-[2px] bg-[var(--v2-bg-base)] px-1 font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
          {heightCm} cm
        </span>
        <div
          className="flex items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)]/70 transition-[width,height] duration-300 ease-out"
          style={{
            width: boxW,
            height: boxH,
          }}
        >
          <span className="font-mono text-xs font-semibold tabular-nums text-[var(--v2-text-accent)]">
            {formatQty(areaM2)} m²
          </span>
        </div>
      </div>
    </div>
  );
}
