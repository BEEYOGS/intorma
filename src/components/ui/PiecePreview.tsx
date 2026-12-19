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
      <div className="flex flex-wrap items-stretch gap-2">
        <span className="mr-1 self-center text-xs text-[var(--text-muted)]">Jumlah umum:</span>
        {presets.map(({ qty: n, price }) => {
          const active = n === whole;
          return (
            <button
              key={n}
              type="button"
              aria-pressed={active}
              onClick={() => onPick(n)}
              className={`comfort-target cursor-pointer rounded-md border px-2.5 py-1 text-left transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[image:var(--gradient-brand)]/10 text-[var(--text-primary)]'
                  : 'border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <span className="block font-mono text-xs tabular-nums">
                {n} {unit}
              </span>
              <span className="block font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                {price === null ? '—' : rupiah(price)}
              </span>
            </button>
          );
        })}
      </div>

      <div
        aria-hidden="true"
        className="flex min-h-20 flex-wrap content-start gap-1.5 rounded-md border border-dashed border-[var(--border)] bg-[var(--bg-subtle)] p-3"
      >
        {Array.from({ length: shown }, (_, i) => (
          <span
            key={i}
            className="size-3 rounded-[3px] bg-gradient-to-br from-[var(--text-primary)] to-[var(--text-secondary)] transition-transform duration-300"
          />
        ))}
        {rest > 0 && (
          <span className="self-center font-mono text-xs tabular-nums text-[var(--text-muted)]">
            +{rest} lainnya
          </span>
        )}
      </div>
    </div>
  );
}
