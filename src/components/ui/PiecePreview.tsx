import { rupiah } from '../../lib/format';

/** Batas kotak yang digambar; jumlah di atasnya ditulis sebagai angka saja. */
const MAX_CELLS = 120;

interface PiecePreviewProps {
  qty: number;
  unit: string;
  presets: ReadonlyArray<{ qty: number; price: number | null }>;
  onPick: (qty: number) => void;
}

/** Simulasi jumlah satuan (per_unit): kotak-kotak menggambarkan jumlah cetakan, dengan pilihan cepat. */
export function PiecePreview({ qty, unit, presets, onPick }: PiecePreviewProps) {
  const whole = Math.max(0, Math.floor(qty));
  const shown = Math.min(whole, MAX_CELLS);
  const rest = whole - shown;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-stretch gap-1.5">
        <span className="mr-1 self-center font-mono text-[11px] text-[var(--v2-text-faint)]">Jumlah umum:</span>
        {presets.map(({ qty: n, price }) => {
          const active = n === whole;
          return (
            <button
              key={n}
              type="button"
              aria-pressed={active}
              onClick={() => onPick(n)}
              className={`comfort-target cursor-pointer rounded-[4px] border-[0.5px] px-2.5 py-1 text-left transition-colors duration-150 ease-[var(--ease-out-console)] ${
                active
                  ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)]/60 text-[var(--v2-text-base)]'
                  : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)]'
              }`}
            >
              <span className="block font-mono text-[11px] font-medium tabular-nums">
                {n} {unit}
              </span>
              <span className={`block font-mono text-[10px] tabular-nums ${active ? 'text-[var(--v2-text-accent)]' : 'text-[var(--v2-text-faint)]'}`}>
                {price === null ? '—' : rupiah(price)}
              </span>
            </button>
          );
        })}
      </div>

      <div
        aria-hidden="true"
        className="flex min-h-20 flex-wrap content-start gap-1.5 rounded-[6px] border-[0.5px] border-dashed border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] p-3"
      >
        {Array.from({ length: shown }, (_, i) => (
          <span
            key={i}
            className="size-3 rounded-[2px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] transition-transform duration-300"
          />
        ))}
        {rest > 0 && (
          <span className="self-center font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
            +{rest} lainnya
          </span>
        )}
      </div>
    </div>
  );
}
